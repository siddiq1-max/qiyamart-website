from rest_framework import serializers
from .models import Review, ReviewImage, ReviewLike


class ReviewImageSerializer(serializers.ModelSerializer):
    class Meta:
        model = ReviewImage
        fields = ['id', 'image', 'uploaded_at']


class ReviewSerializer(serializers.ModelSerializer):
    images = ReviewImageSerializer(many=True, read_only=True)
    customer_name = serializers.SerializerMethodField()
    helpful_count = serializers.IntegerField(source='likes.count', read_only=True)
    is_helpful_by_me = serializers.SerializerMethodField()
    product_name = serializers.CharField(source='product.name', read_only=True)
    product_image = serializers.SerializerMethodField()

    class Meta:
        model = Review
        fields = [
            'id', 'product', 'product_name', 'product_image', 'user', 'customer_name',
            'order', 'rating', 'title', 'comment', 'images',
            'is_verified_purchase', 'is_approved', 'is_deleted',
            'helpful_count', 'is_helpful_by_me', 'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'user', 'is_verified_purchase', 'is_approved', 'is_deleted', 'created_at', 'updated_at']

    def get_customer_name(self, obj):
        if obj.user:
            full_name = f"{obj.user.first_name} {obj.user.last_name}".strip()
            return full_name if full_name else obj.user.username
        return "Customer"

    def get_is_helpful_by_me(self, obj):
        request = self.context.get('request')
        if request and request.user.is_authenticated:
            return ReviewLike.objects.filter(review=obj, user=request.user).exists()
        return False

    def get_product_image(self, obj):
        if obj.product and getattr(obj.product, 'image', None):
            request = self.context.get('request')
            url = obj.product.image.url
            return request.build_absolute_uri(url) if request else url
        return None


class CreateReviewSerializer(serializers.ModelSerializer):
    uploaded_images = serializers.ListField(
        child=serializers.ImageField(max_length=1000000, allow_empty_file=False, use_url=False),
        write_only=True,
        required=False
    )

    class Meta:
        model = Review
        fields = ['product', 'rating', 'title', 'comment', 'uploaded_images']

    def create(self, validated_data):
        uploaded_images = validated_data.pop('uploaded_images', [])
        user = self.context['request'].user
        product = validated_data['product']

        # Locate corresponding delivered order
        from orders.models import OrderItem
        delivered_item = OrderItem.objects.filter(
            order__user=user,
            order__status='DELIVERED',
            product=product
        ).first()

        review = Review.objects.create(
            user=user,
            order=delivered_item.order if delivered_item else None,
            is_verified_purchase=True,
            is_approved=False,  # Needs admin approval
            **validated_data
        )

        for img in uploaded_images:
            ReviewImage.objects.create(review=review, image=img)

        return review