from rest_framework import serializers
from .models import SupportTicket, TicketMessage, TicketAttachment
from .services import trigger_bot_greeting
from notifications.services import notify_admins
from orders.models import Order
from products.models import Product


class TicketAttachmentSerializer(serializers.ModelSerializer):
    image = serializers.SerializerMethodField()

    class Meta:
        model = TicketAttachment
        fields = ['id', 'image', 'uploaded_at']

    def get_image(self, obj):
        if not obj.image:
            return None
        try:
            url = obj.image.url
        except Exception:
            return None
        request = self.context.get('request')
        if request and url.startswith('/'):
            return request.build_absolute_uri(url)
        return url


class TicketMessageSerializer(serializers.ModelSerializer):
    sender_name = serializers.SerializerMethodField()
    attachments = TicketAttachmentSerializer(many=True, read_only=True)

    class Meta:
        model = TicketMessage
        fields = ['id', 'ticket', 'sender', 'sender_name', 'message', 'is_bot', 'is_internal_note', 'attachments', 'created_at']
        read_only_fields = ['id', 'sender', 'is_bot', 'created_at']

    def get_sender_name(self, obj):
        if obj.is_bot:
            return "Qiyam Support Bot 🤖"
        if obj.sender:
            name = f"{obj.sender.first_name} {obj.sender.last_name}".strip()
            return name if name else obj.sender.username
        return "Support System"


class SupportTicketSerializer(serializers.ModelSerializer):
    attachments = TicketAttachmentSerializer(many=True, read_only=True)
    messages = TicketMessageSerializer(many=True, read_only=True)
    customer_name = serializers.SerializerMethodField()
    customer_email = serializers.EmailField(source='customer.email', read_only=True)
    customer_phone = serializers.CharField(source='customer.phone_number', read_only=True)
    product_name = serializers.CharField(source='product.name', read_only=True)

    order = serializers.PrimaryKeyRelatedField(queryset=Order.objects.all(), required=False, allow_null=True)
    product = serializers.PrimaryKeyRelatedField(queryset=Product.objects.all(), required=False, allow_null=True)

    order_detail = serializers.SerializerMethodField()

    class Meta:
        model = SupportTicket
        fields = [
            'id', 'ticket_number', 'customer', 'customer_name', 'customer_email', 'customer_phone',
            'order', 'order_detail', 'product', 'product_name',
            'issue_type', 'status', 'priority', 'title', 'description', 'refund_amount',
            'desired_resolution', 'attachments', 'messages', 'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'ticket_number', 'customer', 'status', 'refund_amount', 'created_at', 'updated_at']

    def validate_order(self, value):
        if not value:
            return None
            
        user = self.context['request'].user
        
        # 🔒 Check if the user already has an active ticket for this order
        existing_ticket = SupportTicket.objects.filter(
            customer=user,
            order=value
        ).exclude(status__in=['RESOLVED', 'CLOSED']).first()

        if existing_ticket:
            raise serializers.ValidationError(
                f"A ticket (#{existing_ticket.ticket_number}) is already open for this order. "
                f"Please track or reply to your existing ticket instead."
            )

        return value

    def validate_product(self, value):
        if not value:
            return None
        return value

    def get_customer_name(self, obj):
        if obj.customer:
            name = f"{obj.customer.first_name} {obj.customer.last_name}".strip()
            return name if name else obj.customer.username
        return "Customer"

    def get_order_detail(self, obj):
        if not obj.order:
            return None
        
        # Safely access attributes to prevent AttributeErrors
        total_val = getattr(obj.order, 'total', None) or getattr(obj.order, 'total_amount', 0)
        subtotal_val = getattr(obj.order, 'subtotal', 0)
        discount_val = getattr(obj.order, 'discount_amount', 0)
        delivery_fee_val = getattr(obj.order, 'delivery_fee', 0)
        gst_val = getattr(obj.order, 'gst_amount', None) or getattr(obj.order, 'tax', 0)

        return {
            'id': str(obj.order.id),
            'status': getattr(obj.order, 'status', 'PLACED'),
            'created_at': obj.order.created_at,
            'total_amount': float(total_val or 0),
            'subtotal': float(subtotal_val or 0),
            'discount_amount': float(discount_val or 0),
            'delivery_fee': float(delivery_fee_val or 0),
            'gst_amount': float(gst_val or 0),
            'payment_method': getattr(obj.order, 'payment_method', 'N/A'),
            'delivery_address': getattr(obj.order, 'delivery_address', 'N/A'),
            'items': [
                {
                    'id': str(item.id),
                    'product_name': getattr(item, 'product_name', '') or getattr(getattr(item, 'product', None), 'name', 'Product'),
                    'quantity': item.quantity,
                    'price': float(getattr(item, 'price_at_purchase', None) or getattr(item, 'price', 0)),
                    'gst_rate': float(getattr(item, 'gst_rate', 0) or getattr(getattr(item, 'product', None), 'gst_rate', 0)),
                    'total': float((getattr(item, 'price_at_purchase', None) or getattr(item, 'price', 0)) * item.quantity)
                }
                for item in obj.order.items.all()
            ] if hasattr(obj.order, 'items') else []
        }

    def create(self, validated_data):
        user = self.context['request'].user
        request = self.context.get('request')

        # Safely extract uploaded images from validated_data or request.FILES
        uploaded_images = validated_data.pop('uploaded_images', None) or []
        if not uploaded_images and request:
            if hasattr(request, 'FILES') and request.FILES:
                uploaded_images = (
                    request.FILES.getlist('uploaded_images') or
                    request.FILES.getlist('uploaded_images[]') or
                    request.FILES.getlist('images') or
                    request.FILES.getlist('images[]') or
                    [file for key in request.FILES for file in request.FILES.getlist(key)]
                )
            if not uploaded_images and hasattr(request, 'data') and hasattr(request.data, 'getlist'):
                uploaded_images = (
                    request.data.getlist('uploaded_images') or
                    request.data.getlist('uploaded_images[]') or
                    request.data.getlist('images') or
                    request.data.getlist('images[]')
                )
            if not uploaded_images and hasattr(request, '_request') and hasattr(request._request, 'FILES'):
                uploaded_images = (
                    request._request.FILES.getlist('uploaded_images') or
                    request._request.FILES.getlist('uploaded_images[]') or
                    [file for key in request._request.FILES for file in request._request.FILES.getlist(key)]
                )

        ticket = SupportTicket.objects.create(
            customer=user,
            **validated_data
        )

        # 1. Create the customer's initial ticket message in the chat thread
        initial_message_text = validated_data.get('description', '').strip()
        if not initial_message_text:
            initial_message_text = validated_data.get('title', '').strip() or f"Issue: {ticket.get_issue_type_display()}"

        initial_msg = TicketMessage.objects.create(
            ticket=ticket,
            sender=user,
            message=initial_message_text,
            is_bot=False
        )

        # 2. Attach uploaded proof images to both the ticket AND the initial customer message
        for img in uploaded_images:
            try:
                TicketAttachment.objects.create(ticket=ticket, message=initial_msg, image=img)
            except Exception as e:
                import logging
                logging.getLogger(__name__).error(f"Failed to save initial attachment: {e}")

        # 3. Trigger Bot Greeting
        from .services import trigger_bot_greeting
        trigger_bot_greeting(ticket)

        try:
            notify_admins(
                title=f"New Support Ticket #{ticket.ticket_number}",
                message=f"Customer {ticket.customer_name} raised ticket: {ticket.title}",
                notification_type="SYSTEM",
                order=ticket.order
            )
        except Exception:
            pass

        return ticket
