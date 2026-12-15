from rest_framework import serializers
from .models import Coupon

class CouponSerializer(serializers.ModelSerializer):
    class Meta:
        model = Coupon
        fields = [
            'id', 
            'code', 
            'discount_type', 
            'discount_percentage', 
            'discount_amount', 
            'is_active', 
            'show_in_cart',
            'created_at',
        ]

    def validate(self, data):
        discount_type = data.get('discount_type', 'PERCENTAGE')
        percentage = data.get('discount_percentage')
        amount = data.get('discount_amount')

        if discount_type == 'PERCENTAGE' and not percentage:
            raise serializers.ValidationError({
                "discount_percentage": "Percentage value is required for percentage coupons."
            })
        if discount_type == 'FLAT' and not amount:
            raise serializers.ValidationError({
                "discount_amount": "Cash discount amount is required for flat coupons."
            })

        return data