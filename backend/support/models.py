import uuid
from django.db import models
from django.conf import settings
from orders.models import Order
from products.models import Product


class SupportTicket(models.Model):
    ISSUE_TYPE_CHOICES = [
        ('WRONG_PRODUCT', 'Wrong Product'),
        ('DAMAGED_PRODUCT', 'Damaged Product'),
        ('EXPIRED_PRODUCT', 'Expired Product'),
        ('MISSING_ITEM', 'Missing Item'),
        ('REFUND_ISSUE', 'Refund Issue'),
        ('PAYMENT_ISSUE', 'Payment Issue'),
        ('DELIVERY_ISSUE', 'Delivery Issue'),
        ('OTHER', 'Other'),
    ]

    STATUS_CHOICES = [
        ('OPEN', 'Open'),
        ('PENDING', 'Pending'),
        ('IN_PROGRESS', 'In Progress'),
        ('WAITING_CUSTOMER', 'Waiting on Customer'),
        ('RESOLVED', 'Resolved'),
        ('CLOSED', 'Closed'),
    ]

    PRIORITY_CHOICES = [
        ('LOW', 'Low'),
        ('MEDIUM', 'Medium'),
        ('HIGH', 'High'),
        ('URGENT', 'Urgent'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    ticket_number = models.CharField(max_length=20, unique=True, editable=False, db_index=True)
    
    customer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='support_tickets')
    order = models.ForeignKey(Order, on_delete=models.SET_NULL, null=True, blank=True, related_name='support_tickets')
    product = models.ForeignKey(Product, on_delete=models.SET_NULL, null=True, blank=True, related_name='support_tickets')

    issue_type = models.CharField(max_length=30, choices=ISSUE_TYPE_CHOICES, default='OTHER')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='OPEN', db_index=True)
    priority = models.CharField(max_length=10, choices=PRIORITY_CHOICES, default='MEDIUM')

    title = models.CharField(max_length=255)
    description = models.TextField(blank=True, default='')
    refund_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    desired_resolution = models.CharField(
        max_length=20, 
        choices=[('REFUND', 'Refund'), ('REPLACEMENT', 'Replacement'), ('INFO', 'General Info')],
        default='REFUND'
    )

    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']

    def save(self, *args, **kwargs):
        if not self.ticket_number:
            # Generate readable ticket number e.g. TCK-9A4B2C
            self.ticket_number = f"TCK-{uuid.uuid4().hex[:6].upper()}"
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.ticket_number} - {self.issue_type} ({self.status})"


class TicketMessage(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    ticket = models.ForeignKey(SupportTicket, on_delete=models.CASCADE, related_name='messages')
    sender = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    
    message = models.TextField()
    is_bot = models.BooleanField(default=False)
    is_internal_note = models.BooleanField(default=False)  # Admin-only private notes

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['created_at']

    def __str__(self):
        return f"Msg on {self.ticket.ticket_number} by {'Bot' if self.is_bot else self.sender}"


class TicketAttachment(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    ticket = models.ForeignKey(SupportTicket, on_delete=models.CASCADE, related_name='attachments')
    message = models.ForeignKey(TicketMessage, on_delete=models.CASCADE, null=True, blank=True, related_name='attachments')
    image = models.ImageField(upload_to='support_tickets/%Y/%m/', max_length=500)
    uploaded_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Attachment {self.id} for Ticket {self.ticket.ticket_number}"
