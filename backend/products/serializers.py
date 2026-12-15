from rest_framework import serializers
from .models import Product, Category, ProductImage, ProductDiscountUsage
import logging

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.utils.text import slugify
from django.db.models import Avg, Count
from reviews.models import Review


logger = logging.getLogger(__name__)


def _as_api_error(exc):
    """
    Turn an unexpected failure while saving a product (most often the image upload to the media
    storage) into a readable 400 response instead of a bare HTML "Server Error (500)" page.
    """
    if isinstance(exc, DjangoValidationError):
        return serializers.ValidationError(exc.message_dict if hasattr(exc, 'error_dict') else exc.messages)
    logger.exception('Product save failed')
    return serializers.ValidationError({
        'detail': f'Could not save the product ({exc.__class__.__name__}: {exc}). '
                  'If you uploaded images, check the media storage (Cloudinary) settings.'
    })


MAX_IMAGE_URL_LENGTH = 2000


def _check_image_url(value):
    """Validate an externally hosted image link; returns the cleaned URL or raises a readable error."""
    url = str(value or '').strip()
    if not url:
        return ''
    if not (url.lower().startswith('http://') or url.lower().startswith('https://')):
        raise serializers.ValidationError({'images': 'Image links must start with http:// or https://.'})
    if len(url) > MAX_IMAGE_URL_LENGTH:
        raise serializers.ValidationError({
            'images': f'This image link is too long ({len(url)} characters, max {MAX_IMAGE_URL_LENGTH}). '
                      'Use a shorter link (e.g. open the image in a new tab and copy that address) or upload the file instead.'
        })
    return url


class FlexibleImageField(serializers.ImageField):
    """ImageField that also represents an externally hosted URL (stored as the file name) as-is."""
    def to_representation(self, value):
        if not value:
            return None
        name = str(value)
        if name.lower().startswith(('http://', 'https://')):
            return name
        return super().to_representation(value)


def _getlist(data, key):
    """QueryDict.getlist() for multipart requests; a plain list for JSON requests."""
    if hasattr(data, 'getlist'):
        return data.getlist(key)
    value = data.get(key)
    if value is None:
        return []
    return list(value) if isinstance(value, (list, tuple)) else [value]


def _review_stats(obj):
    """
    Returns (average, count) of approved reviews.
    Uses queryset annotations (see querysets.with_review_stats) when present so list
    endpoints do not run 2 extra queries per product; falls back to queries otherwise.
    """
    if hasattr(obj, 'approved_review_count'):
        avg = obj.approved_avg_rating
        count = obj.approved_review_count or 0
    else:
        approved = Review.objects.filter(product=obj, is_approved=True, is_deleted=False)
        avg = approved.aggregate(Avg('rating'))['rating__avg']
        count = approved.count()
    return (float(round(avg, 1)) if avg else float(obj.rating or 5.0)), count


# 1. Category Serializers (main categories + subcategories share one model)
class CategorySerializer(serializers.ModelSerializer):
    parent = serializers.PrimaryKeyRelatedField(
        queryset=Category.objects.filter(parent__isnull=True),
        required=False,
        allow_null=True,
        error_messages={'does_not_exist': 'Parent must be an existing main category.'},
    )
    parent_name = serializers.CharField(source='parent.name', read_only=True, default=None)
    is_subcategory = serializers.BooleanField(read_only=True)
    # Image: upload a file (`icon`) OR give a link (`icon_url`, write-only).
    icon = FlexibleImageField(required=False, allow_null=True)
    icon_url = serializers.CharField(write_only=True, required=False, allow_blank=True, allow_null=True)
    product_count = serializers.SerializerMethodField()
    subcategory_count = serializers.SerializerMethodField()

    class Meta:
        model = Category
        fields = [
            'id', 'name', 'slug', 'is_active',
            'parent', 'parent_name', 'is_subcategory', 'description', 'display_order', 'icon', 'icon_url',
            'product_count', 'subcategory_count', 'created_at', 'updated_at',
        ]
        read_only_fields = ['created_at', 'updated_at']
        extra_kwargs = {
            'slug': {'required': False, 'allow_blank': True},
            'description': {'required': False, 'allow_blank': True},
        }

    def get_product_count(self, obj):
        if obj.parent_id:
            return getattr(obj, 'sub_product_count', None)
        return getattr(obj, 'main_product_count', None)

    def get_subcategory_count(self, obj):
        return getattr(obj, 'child_count', None)

    def validate_name(self, value):
        return value.strip()

    def validate(self, attrs):
        icon_url = attrs.pop('icon_url', None)
        if icon_url and icon_url.strip() and not attrs.get('icon'):
            try:
                attrs['icon'] = _check_image_url(icon_url)
            except serializers.ValidationError as exc:
                raise serializers.ValidationError({'icon_url': exc.detail.get('images', exc.detail)})

        if 'parent' in attrs:
            probe = Category(parent=attrs['parent'])
            if self.instance is not None:
                probe.pk = self.instance.pk
            try:
                probe.clean()
            except DjangoValidationError as exc:
                raise serializers.ValidationError(exc.message_dict if hasattr(exc, 'error_dict') else exc.messages)
        return attrs

    def create(self, validated_data):
        name = validated_data.get('name', '')
        base_slug = slugify(name) if name else 'category'
        slug = base_slug

        count = 1
        while Category.objects.filter(slug=slug).exists():
            slug = f"{base_slug}-{count}"
            count += 1

        validated_data['slug'] = slug
        try:
            return super().create(validated_data)
        except serializers.ValidationError:
            raise
        except Exception as exc:
            raise _as_api_error(exc)

    def update(self, instance, validated_data):
        try:
            return super().update(instance, validated_data)
        except serializers.ValidationError:
            raise
        except Exception as exc:
            raise _as_api_error(exc)


class CategoryBriefSerializer(serializers.ModelSerializer):
    """Small embedded representation used inside product payloads."""
    class Meta:
        model = Category
        fields = ['id', 'name', 'slug', 'is_active', 'parent']


class CategoryTreeSerializer(CategorySerializer):
    """Main category with its (active) subcategories nested - used for the home/shop navigation."""
    subcategories = serializers.SerializerMethodField()

    class Meta(CategorySerializer.Meta):
        fields = CategorySerializer.Meta.fields + ['subcategories']

    def get_subcategories(self, obj):
        children = getattr(obj, 'visible_children', None)
        if children is None:
            children = obj.children.all()
        return CategorySerializer(children, many=True, context=self.context).data


# 2. Product Image Serializer
class ProductImageSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(read_only=True)
    image = serializers.SerializerMethodField()

    class Meta:
        model = ProductImage
        fields = ['id', 'image', 'is_primary']

    def get_image(self, obj):
        if not obj.image:
            return None
        image_str = str(obj.image)
        if image_str.startswith('http://') or image_str.startswith('https://') or image_str.startswith('data:'):
            return image_str
        request = self.context.get('request')
        if request and hasattr(obj.image, 'url'):
            try:
                return request.build_absolute_uri(obj.image.url)
            except Exception:
                return obj.image.url
        if hasattr(obj.image, 'url'):
            return obj.image.url
        return image_str


# 3. Product List Serializer
class ProductListSerializer(serializers.ModelSerializer):
    images = ProductImageSerializer(many=True, read_only=True)
    category_detail = CategoryBriefSerializer(source='category', read_only=True)
    subcategory_detail = CategoryBriefSerializer(source='subcategory', read_only=True)
    discount_percentage = serializers.SerializerMethodField()
    is_favorite = serializers.SerializerMethodField()
    
    # Per-Customer Discount Fields
    discount_remaining = serializers.SerializerMethodField()
    discount_used = serializers.SerializerMethodField()
    effective_price = serializers.SerializerMethodField()
    discount_available = serializers.SerializerMethodField()

    # Dynamic Review Metrics
    average_rating = serializers.SerializerMethodField()
    total_reviews = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = [
            'id', 'name', 'slug', 'sku', 'barcode', 'price', 'description', 'discount_price',
            'discount_percentage', 'gst_rate', 'stock', 'stock_unit', 'weight', 'rating',
            'average_rating', 'total_reviews',
            'discount_limit', 'discount_used', 'discount_remaining',
            'effective_price', 'discount_available',
            'images', 'category_detail', 'subcategory_detail', 'is_favorite', 'is_active',
            'is_next_day_delivery', 'variants', 'variants_text'
        ]

    def _get_user(self):
        request = self.context.get('request')
        if request and hasattr(request, 'user') and request.user.is_authenticated:
            return request.user
        return None

    def get_discount_percentage(self, obj):
        if obj.discount_price and obj.price > 0:
            return int(((obj.price - obj.discount_price) / obj.price) * 100)
        return 0

    def get_is_favorite(self, obj):
        return False

    def get_discount_used(self, obj):
        user = self._get_user()
        return obj.get_user_discount_used(user)

    def get_discount_remaining(self, obj):
        user = self._get_user()
        return obj.get_user_discount_remaining(user)

    def get_discount_available(self, obj):
        user = self._get_user()
        return obj.is_discount_available_for_user(user)

    def get_effective_price(self, obj):
        user = self._get_user()
        if obj.is_discount_available_for_user(user):
            return str(obj.discount_price)
        return str(obj.price)

    def get_average_rating(self, obj):
        return _review_stats(obj)[0]

    def get_total_reviews(self, obj):
        return _review_stats(obj)[1]


# 4. Product Detail & Creation Serializer
class ProductDetailSerializer(serializers.ModelSerializer):
    images = ProductImageSerializer(many=True, read_only=True)
    category_detail = CategoryBriefSerializer(source='category', read_only=True)
    subcategory_detail = CategoryBriefSerializer(source='subcategory', read_only=True)
    discount_percentage = serializers.SerializerMethodField(read_only=True)
    
    # Per-Customer Discount Fields
    discount_remaining = serializers.SerializerMethodField(read_only=True)
    discount_used = serializers.SerializerMethodField(read_only=True)
    discount_available = serializers.SerializerMethodField(read_only=True)
    effective_price = serializers.SerializerMethodField(read_only=True)

    # Dynamic Review Summary Metrics
    average_rating = serializers.SerializerMethodField(read_only=True)
    total_reviews = serializers.SerializerMethodField(read_only=True)
    rating_breakdown = serializers.SerializerMethodField(read_only=True)

    is_active = serializers.BooleanField(default=True, required=False)
    is_next_day_delivery = serializers.BooleanField(default=False, required=False)
    stock = serializers.DecimalField(max_digits=10, decimal_places=2, required=False)
    stock_unit = serializers.CharField(required=False, allow_blank=True, default='pcs')
    variants_text = serializers.CharField(required=False, allow_blank=True, default='')
    variants = serializers.ListField(child=serializers.DictField(), required=False)

    category = serializers.PrimaryKeyRelatedField(
        queryset=Category.objects.all(), 
        required=True
    )
    subcategory = serializers.PrimaryKeyRelatedField(
        queryset=Category.objects.filter(parent__isnull=False),
        required=False,
        allow_null=True,
        error_messages={'does_not_exist': 'Select a valid subcategory.'},
    )
    sku = serializers.CharField(required=False, allow_blank=True, allow_null=True, max_length=64)
    slug = serializers.SlugField(required=False, allow_blank=True)
    image = serializers.ImageField(write_only=True, required=False, allow_null=True)
    image_url = serializers.CharField(write_only=True, required=False, allow_blank=True, allow_null=True)

    class Meta:
        model = Product
        fields = [
            'id', 'name', 'slug', 'sku', 'description', 'price', 'discount_price', 
            'discount_percentage', 'gst_rate', 'stock', 'stock_unit', 'weight', 'rating', 
            'average_rating', 'total_reviews', 'rating_breakdown',
            'delivery_time', 'category', 'category_detail', 'subcategory', 'subcategory_detail',
            'image', 'image_url', 'images',
            'discount_limit', 'discount_used', 'discount_remaining',
            'discount_available', 'effective_price',
            'is_active', 'is_next_day_delivery', 'variants', 'variants_text', 'created_at'
        ]

    def _get_user(self):
        request = self.context.get('request')
        if request and hasattr(request, 'user') and request.user.is_authenticated:
            return request.user
        return None

    def get_discount_percentage(self, obj):
        if obj.discount_price and obj.price > 0:
            return int(((obj.price - obj.discount_price) / obj.price) * 100)
        return 0

    def get_discount_used(self, obj):
        user = self._get_user()
        return obj.get_user_discount_used(user)

    def get_discount_remaining(self, obj):
        user = self._get_user()
        return obj.get_user_discount_remaining(user)

    def get_discount_available(self, obj):
        user = self._get_user()
        return obj.is_discount_available_for_user(user)

    def get_effective_price(self, obj):
        user = self._get_user()
        if obj.is_discount_available_for_user(user):
            return str(obj.discount_price)
        return str(obj.price)

    def get_average_rating(self, obj):
        return _review_stats(obj)[0]

    def get_total_reviews(self, obj):
        return _review_stats(obj)[1]

    def validate_sku(self, value):
        if value is None:
            return None
        value = value.strip()
        if not value:
            return None
        clash = Product.objects.filter(sku__iexact=value)
        if self.instance is not None:
            clash = clash.exclude(pk=self.instance.pk)
        if clash.exists():
            raise serializers.ValidationError('A product with this SKU already exists.')
        return value

    def validate(self, attrs):
        instance = self.instance
        category = attrs.get('category', instance.category if instance else None)
        subcategory_sent = 'subcategory' in attrs
        subcategory = attrs.get('subcategory') if subcategory_sent else (instance.subcategory if instance else None)

        errors = {}
        if category is not None and category.parent_id is not None:
            errors['category'] = 'Select a main category here; choose subcategories in the subcategory field.'

        if (instance is not None and 'category' in attrs and attrs['category'].pk != instance.category_id
                and not subcategory_sent):
            attrs['subcategory'] = None
            subcategory = None

        if subcategory is not None and category is not None and 'category' not in errors:
            if subcategory.parent_id != category.pk:
                errors['subcategory'] = 'This subcategory does not belong to the selected main category.'

        if errors:
            raise serializers.ValidationError(errors)
        return attrs

    def get_rating_breakdown(self, obj):
        counts = Review.objects.filter(product=obj, is_approved=True, is_deleted=False).values('rating').annotate(total=Count('rating'))
        breakdown = { "5": 0, "4": 0, "3": 0, "2": 0, "1": 0 }
        for entry in counts:
            rating_str = str(entry['rating'])
            if rating_str in breakdown:
                breakdown[rating_str] = entry['total']
        return breakdown

    def _save_images(self, product, validated_data, is_update=False):
        import json
        request = self.context.get('request')
        image_data = validated_data.pop('image', None)
        image_url = validated_data.pop('image_url', None)
        if image_url:
            image_url = _check_image_url(image_url)

        if 'image' in validated_data and not validated_data['image']:
            validated_data.pop('image')

        raw_order = request.data.get('image_order') if request else None
        image_order = []
        if raw_order:
            try:
                image_order = json.loads(raw_order)
            except Exception:
                image_order = []

        if image_order and isinstance(image_order, list):
            raw_keep_ids = _getlist(request.data, 'keep_image_ids')
            keep_ids = [int(i) for i in raw_keep_ids if str(i).isdigit()]

            if is_update:
                ProductImage.objects.filter(product=product).exclude(id__in=keep_ids).delete()

            files_list = list(request.FILES.getlist('images_files')) if request else []
            urls_list = [_check_image_url(u) for u in _getlist(request.data, 'images_urls') if str(u).strip()] if request else []

            file_idx = 0
            url_idx = 0

            for idx, item in enumerate(image_order):
                item_type = item.get('type')
                is_primary = (idx == 0)

                if item_type == 'existing' and 'id' in item:
                    try:
                        existing_img = ProductImage.objects.get(product=product, id=item['id'])
                        existing_img.is_primary = is_primary
                        existing_img.save()
                    except ProductImage.DoesNotExist:
                        pass
                elif item_type == 'file':
                    if file_idx < len(files_list):
                        ProductImage.objects.create(product=product, image=files_list[file_idx], is_primary=is_primary)
                        file_idx += 1
                elif item_type == 'url':
                    src_url = item.get('src') or (urls_list[url_idx] if url_idx < len(urls_list) else None)
                    if src_url:
                        src_url = _check_image_url(src_url)
                        ProductImage.objects.create(product=product, image=str(src_url).strip(), is_primary=is_primary)
                        url_idx += 1
        else:
            if request and is_update and (request.FILES.getlist('images_files') or _getlist(request.data, 'images_urls') or 'keep_image_ids' in request.data):
                raw_keep_ids = _getlist(request.data, 'keep_image_ids')
                keep_ids = [int(i) for i in raw_keep_ids if str(i).isdigit()]

                ProductImage.objects.filter(product=product).exclude(id__in=keep_ids).delete()
                ProductImage.objects.filter(product=product).update(is_primary=False)

                new_files = request.FILES.getlist('images_files')
                new_urls = [_check_image_url(u) for u in _getlist(request.data, 'images_urls') if str(u).strip()]

                created_images = []
                for f in new_files:
                    created_images.append(ProductImage.objects.create(product=product, image=f, is_primary=False))

                for u in new_urls:
                    u_str = str(u).strip()
                    if u_str:
                        created_images.append(ProductImage.objects.create(product=product, image=u_str, is_primary=False))

                primary_id = request.data.get('primary_image_id')
                if primary_id and ProductImage.objects.filter(product=product, id=primary_id).exists():
                    ProductImage.objects.filter(product=product, id=primary_id).update(is_primary=True)
                elif created_images and not keep_ids:
                    created_images[0].is_primary = True
                    created_images[0].save()
                elif ProductImage.objects.filter(product=product).exists():
                    first_img = ProductImage.objects.filter(product=product).first()
                    first_img.is_primary = True
                    first_img.save()
            else:
                if image_data:
                    if is_update:
                        ProductImage.objects.filter(product=product, is_primary=True).update(is_primary=False)
                    ProductImage.objects.create(product=product, image=image_data, is_primary=True)
                elif image_url:
                    u_str = str(image_url).strip()
                    if u_str:
                        if is_update:
                            ProductImage.objects.filter(product=product, is_primary=True).update(is_primary=False)
                        ProductImage.objects.create(product=product, image=u_str, is_primary=True)

    def update(self, instance, validated_data):
        try:
            with transaction.atomic():
                self._save_images(instance, validated_data, is_update=True)
                for attr, value in validated_data.items():
                    setattr(instance, attr, value)
                instance.save()
        except serializers.ValidationError:
            raise
        except Exception as exc:
            raise _as_api_error(exc)
        return instance

    def create(self, validated_data):
        name = validated_data.get('name', '')
        base_slug = slugify(name) if name else 'product'
        slug = base_slug

        count = 1
        while Product.objects.filter(slug=slug).exists():
            slug = f"{base_slug}-{count}"
            count += 1

        validated_data['slug'] = slug
        
        image_data = validated_data.get('image')
        image_url = validated_data.get('image_url')
        
        try:
            with transaction.atomic():
                product = Product.objects.create(**{k: v for k, v in validated_data.items() if k not in ['image', 'image_url']})
                temp_data = {'image': image_data, 'image_url': image_url}
                self._save_images(product, temp_data, is_update=False)
        except serializers.ValidationError:
            raise
        except Exception as exc:
            raise _as_api_error(exc)

        return product
