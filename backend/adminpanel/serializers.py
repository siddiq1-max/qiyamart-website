# adminpanel/serializers.py
from rest_framework import serializers
import re

from django.core.files.uploadedfile import UploadedFile  # noqa: F401
from products.serializers import FlexibleImageField, _check_image_url
from products.models import Category, Product
from .models import StoreSetting, Banner, DeliverySlot

class StoreSettingSerializer(serializers.ModelSerializer):
    class Meta:
        model = StoreSetting
        fields = [
            'store_name', 
            'delivery_charge', 
            'min_order_amount', 
            'free_delivery_above', 
            'support_phone', 
            'support_email', 
            'store_timing',
            'gst_number',
            'store_address',
            'is_store_open',
            'shop_latitude',
            'shop_longitude',
            'free_delivery_radius_km',
            'distance_base_charge',
            'distance_per_km_charge',
            'is_distance_charge_enabled',
            'hero_banner_title',
            'hero_banner_subtitle',
            'hero_banner_image',
            'promo_banner_text',
            'promo_banner_active'
        ]


PAGE_PATH_RE = re.compile(r'^/[A-Za-z0-9/_\-.?=&%#]*$')


class BannerSerializer(serializers.ModelSerializer):
    # Image: upload a file (`image`) OR give a link (`image_url`, write-only)
    image = FlexibleImageField(required=False, allow_null=True)
    image_url = serializers.CharField(write_only=True, required=False, allow_blank=True, allow_null=True)
    category = serializers.PrimaryKeyRelatedField(queryset=Category.objects.all(), required=False, allow_null=True)
    product = serializers.PrimaryKeyRelatedField(queryset=Product.objects.all(), required=False, allow_null=True)
    category_name = serializers.SerializerMethodField()
    product_name = serializers.CharField(source='product.name', read_only=True, default=None)
    # Resolved destination used by the storefront button (None = no button)
    link = serializers.SerializerMethodField()
    link_external = serializers.SerializerMethodField()

    class Meta:
        model = Banner
        fields = [
            'id', 'badge_text', 'title', 'subtitle', 'image', 'image_url', 'theme',
            'button_text', 'link_type', 'category', 'category_name', 'product', 'product_name', 'link_value',
            'link', 'link_external', 'is_active', 'display_order', 'created_at', 'updated_at',
        ]
        read_only_fields = ['created_at', 'updated_at']

    # ---- read side ---------------------------------------------------------------------------
    def get_category_name(self, obj):
        if not obj.category_id:
            return None
        cat = obj.category
        return f'{cat.parent.name} › {cat.name}' if cat.parent_id else cat.name

    def get_link(self, obj):
        kind = obj.link_type
        if kind == Banner.LINK_CATEGORY and obj.category_id:
            cat = obj.category
            if not cat.is_active or (cat.parent_id and not cat.parent.is_active):
                return None
            if cat.parent_id:
                return f'/shop?category={cat.parent.slug}&subcategory={cat.slug}'
            return f'/shop?category={cat.slug}'
        if kind == Banner.LINK_PRODUCT and obj.product_id:
            return f'/product/{obj.product.slug}' if obj.product.is_active else None
        if kind in (Banner.LINK_PAGE, Banner.LINK_URL) and obj.link_value:
            return obj.link_value
        return None

    def get_link_external(self, obj):
        return obj.link_type == Banner.LINK_URL and bool(obj.link_value)

    # ---- write side --------------------------------------------------------------------------
    def validate_title(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError('Title is required.')
        return value

    def validate(self, attrs):
        instance = self.instance

        def current(name, default=None):
            if name in attrs:
                return attrs[name]
            return getattr(instance, name, default) if instance else default

        # image link replaces the stored image (an uploaded file in the same request wins)
        image_url = attrs.pop('image_url', None)
        if image_url and image_url.strip() and not attrs.get('image'):
            try:
                attrs['image'] = _check_image_url(image_url)
            except serializers.ValidationError as exc:
                raise serializers.ValidationError({'image_url': exc.detail.get('images', exc.detail)})

        link_type = current('link_type', Banner.LINK_NONE)
        errors = {}

        if link_type == Banner.LINK_CATEGORY:
            if not current('category'):
                errors['category'] = 'Choose the category or subcategory the button should open.'
        elif link_type == Banner.LINK_PRODUCT:
            if not current('product'):
                errors['product'] = 'Choose the product the button should open.'
        elif link_type == Banner.LINK_PAGE:
            value = (current('link_value', '') or '').strip()
            if not value or not PAGE_PATH_RE.match(value) or value.startswith('//'):
                errors['link_value'] = 'Enter an app page path that starts with / (for example /shop or /wallet).'
            else:
                attrs['link_value'] = value
        elif link_type == Banner.LINK_URL:
            value = (current('link_value', '') or '').strip()
            if not re.match(r'^https?://\S+$', value, re.IGNORECASE) or len(value) > 500:
                errors['link_value'] = 'Enter a full web address starting with http:// or https://.'
            else:
                attrs['link_value'] = value
        if errors:
            raise serializers.ValidationError(errors)

        # drop destinations that do not belong to the chosen type, and set sensible button text
        if link_type != Banner.LINK_CATEGORY:
            attrs['category'] = None
        if link_type != Banner.LINK_PRODUCT:
            attrs['product'] = None
        if link_type not in (Banner.LINK_PAGE, Banner.LINK_URL):
            attrs['link_value'] = ''
        if link_type == Banner.LINK_NONE:
            attrs['button_text'] = ''
        else:
            text = (current('button_text', '') or '').strip()
            attrs['button_text'] = text or 'Shop now'
        return attrs


class DeliverySlotSerializer(serializers.ModelSerializer):
    class Meta:
        model = DeliverySlot
        fields = [
            'id', 'name', 'time_window', 'extra_charge', 'is_active', 'display_order', 'created_at', 'updated_at'
        ]
        read_only_fields = ['created_at', 'updated_at']
