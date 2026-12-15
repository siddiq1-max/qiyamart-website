from rest_framework import serializers
from .models import DeliveryAgent, DeliveryAssignment
from accounts.serializers import UserSerializer, AddressSerializer

class DeliveryAgentSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)

    class Meta:
        model = DeliveryAgent
        fields = [
            'id', 
            'user', 
            'full_name', 
            'phone_number', 
            'emergency_contact', 
            'city', 
            'driving_license_number', 
            'vehicle_type', 
            'vehicle_number', 
            'is_available',
            'is_approved',
            'approved_at',
            'rejection_reason',
            'current_lat',
            'current_lng'
        ]

class DeliveryAssignmentSerializer(serializers.ModelSerializer):
    agent = DeliveryAgentSerializer(read_only=True)

    class Meta:
        model = DeliveryAssignment
        fields = ['id', 'agent', 'pickup_time', 'actual_delivery_time']

class DeliveryAssignmentDetailSerializer(serializers.ModelSerializer):
    agent = DeliveryAgentSerializer(read_only=True)
    order = serializers.SerializerMethodField()
    shipping_address_detail = serializers.SerializerMethodField()

    class Meta:
        model = DeliveryAssignment
        fields = '__all__'

    def get_order(self, obj):
        from orders.serializers import OrderSerializer
        return OrderSerializer(obj.order, context=self.context).data

    def get_shipping_address_detail(self, obj):
        if hasattr(obj.order, 'shipping_address') and obj.order.shipping_address:
            return AddressSerializer(obj.order.shipping_address).data
        return None