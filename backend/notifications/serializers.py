from rest_framework import serializers

from products.models import Category, Product
from .catalog import EVENTS_BY_KEY
from .links import LINK_CHOICES, validate_link
from .models import CustomNotification, DeviceToken, Notification, NotificationRule


class DeviceTokenSerializer(serializers.ModelSerializer):
    class Meta:
        model = DeviceToken
        fields = ('token', 'device_name', 'platform')
        # A browser reuses the same FCM token across page loads. The view uses
        # update_or_create(), so DRF must not reject that existing unique token
        # before the refresh can happen.
        extra_kwargs = {'token': {'validators': []}}


class NotificationSerializer(serializers.ModelSerializer):
    purpose = serializers.SerializerMethodField()

    class Meta:
        model = Notification
        fields = ('id', 'title', 'message', 'type', 'purpose', 'order_id', 'link', 'is_read', 'created_at')

    def get_purpose(self, notification):
        purpose_by_title = {
            'Order Placed': 'PLACED',
            'New Order': 'PLACED',
            'Order Confirmed': 'CONFIRMED',
            'Order Packed': 'PACKING',
            'New Order Assigned': 'ASSIGNED',
            'New Order Available': 'AVAILABLE',
            'Out for Delivery': 'OUT_FOR_DELIVERY',
            'Order Delivered': 'DELIVERED',
            'Delivered': 'DELIVERED',
            'Order Cancelled': 'CANCELLED',
            'Payment Successful': 'PAYMENT_SUCCESSFUL',
            'Payment Failed': 'PAYMENT_FAILED',
            'Refund Processed': 'REFUND_COMPLETED',
            'Refund Completed': 'REFUND_COMPLETED',
            'Low Stock Alert': 'LOW_STOCK',
            'New Customer Registration': 'NEW_CUSTOMER',
            'New Offer': 'NEW_OFFER',
            'Coupon Available': 'COUPON_AVAILABLE',
            'Delivery Delayed': 'DELIVERY_DELAYED',
            'Customer Updated Address': 'ADDRESS_UPDATED',
        }
        return purpose_by_title.get(notification.title, notification.type)


# --------------------------------------------------------------------------- admin: on/off switches
class NotificationRuleSerializer(serializers.ModelSerializer):
    whatsapp_available = serializers.SerializerMethodField()

    class Meta:
        model = NotificationRule
        fields = ('key', 'audience', 'label', 'description', 'in_app_enabled', 'push_enabled',
                  'whatsapp_enabled', 'whatsapp_available')
        read_only_fields = ('key', 'audience', 'label', 'description')

    def get_whatsapp_available(self, rule):
        return bool(EVENTS_BY_KEY.get(rule.key, {}).get('whatsapp'))

    def validate(self, attrs):
        if 'whatsapp_enabled' in attrs and not self.get_whatsapp_available(self.instance):
            raise serializers.ValidationError({'whatsapp_enabled': 'This message is not sent over WhatsApp.'})
        return attrs


# --------------------------------------------------------------------------- admin: custom notifications
class SendNotificationSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=160)
    message = serializers.CharField(max_length=500)
    audience = serializers.ChoiceField(choices=[a for a, _ in CustomNotification.AUDIENCE_CHOICES], default=CustomNotification.AUDIENCE_ALL)
    phones = serializers.CharField(required=False, allow_blank=True, default='')
    link_type = serializers.ChoiceField(choices=[c for c, _ in LINK_CHOICES], default='NONE')
    category = serializers.PrimaryKeyRelatedField(queryset=Category.objects.all(), required=False, allow_null=True, default=None)
    product = serializers.PrimaryKeyRelatedField(queryset=Product.objects.all(), required=False, allow_null=True, default=None)
    link_value = serializers.CharField(required=False, allow_blank=True, max_length=500, default='')
    send_push = serializers.BooleanField(default=True)

    def validate_title(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError('Title is required.')
        return value

    def validate_message(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError('Message is required.')
        return value

    def validate(self, attrs):
        errors = validate_link(attrs['link_type'], attrs.get('category'), attrs.get('product'), attrs.get('link_value'))
        if errors:
            raise serializers.ValidationError(errors)
        if attrs['audience'] == CustomNotification.AUDIENCE_SELECTED and not (attrs.get('phones') or '').strip():
            raise serializers.ValidationError({'phones': 'Enter at least one phone number.'})
        return attrs


class CustomNotificationSerializer(serializers.ModelSerializer):
    created_by_name = serializers.SerializerMethodField()

    class Meta:
        model = CustomNotification
        fields = ('id', 'title', 'message', 'audience', 'link_type', 'link', 'send_push', 'recipients_count',
                  'devices_count', 'push_sent', 'push_failed', 'created_by_name', 'created_at')

    def get_created_by_name(self, obj):
        user = obj.created_by
        if not user:
            return ''
        return getattr(user, 'full_name', '') or user.first_name or user.phone_number or user.username