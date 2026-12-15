from decimal import Decimal
from rest_framework import serializers
from .models import User, Address
from .services import normalize_otp, normalize_phone

KOZHIKODE_BOUNDS = {
    'south': Decimal('10.95'),
    'north': Decimal('11.65'),
    'west': Decimal('75.45'),
    'east': Decimal('76.30')
}

class UserSerializer(serializers.ModelSerializer):
    orders_count = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ['id', 'phone_number', 'first_name', 'last_name', 'email', 'role', 'is_staff', 'is_superuser', 'is_verified', 'is_active', 'orders_count', 'date_joined']

    def get_orders_count(self, obj):
        from orders.models import Order
        return Order.objects.filter(user=obj).count()

def _clean_phone(value):
    phone = normalize_phone(value)
    if not 7 <= len(phone.lstrip('+')) <= 15:
        raise serializers.ValidationError('Enter a valid phone number.')
    return phone


class OTPSerializer(serializers.Serializer):
    phone_number = serializers.CharField(max_length=25)

    def validate_phone_number(self, value):
        return _clean_phone(value)

class OTPResponseSerializer(serializers.Serializer):
    message = serializers.CharField()
    retry_after = serializers.IntegerField(default=60)
    reused = serializers.BooleanField(default=False)

class OTPVerifySerializer(serializers.Serializer):
    phone_number = serializers.CharField(max_length=25)
    # Accepts a pasted "123 456" (the digits are extracted); the service checks that there are exactly 6.
    otp = serializers.CharField(max_length=32)

    def validate_phone_number(self, value):
        return _clean_phone(value)

    def validate_otp(self, value):
        return normalize_otp(value)
    
class AddressSerializer(serializers.ModelSerializer):
    class Meta:
        model = Address
        fields = [
            'id', 'label', 'house_name', 'road', 'area', 'village', 
            'panchayat', 'taluk', 'district', 'state', 'country', 
            'street_address', 'city', 'pincode', 'latitude', 'longitude', 
            'is_default', 'created_at'
        ]
        read_only_fields = ['id', 'created_at']

    def validate(self, attrs):
        lat = attrs.get('latitude')
        lng = attrs.get('longitude')

        if lat is None or lng is None:
            raise serializers.ValidationError({"location": "Latitude and longitude are required."})

        lat = Decimal(str(lat))
        lng = Decimal(str(lng))

        if not (KOZHIKODE_BOUNDS['south'] <= lat <= KOZHIKODE_BOUNDS['north'] and
                KOZHIKODE_BOUNDS['west'] <= lng <= KOZHIKODE_BOUNDS['east']):
            raise serializers.ValidationError({
                "location": "Delivery is available only inside Kozhikode district."
            })

        return attrs