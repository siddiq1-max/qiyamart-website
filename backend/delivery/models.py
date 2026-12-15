import uuid
from django.db import models
from django.conf import settings
from orders.models import Order

class DeliveryAgent(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    
    # Personal & Contact Information
    full_name = models.CharField(max_length=150, blank=True, default='')
    phone_number = models.CharField(max_length=15, blank=True, default='')
    emergency_contact = models.CharField(max_length=15, blank=True, default='')
    city = models.CharField(max_length=100, blank=True, default='Kozhikode')  # Default city
    
    # Verification & Vehicle Details
    driving_license_number = models.CharField(max_length=50, blank=True, default='')
    vehicle_type = models.CharField(max_length=20, default='BIKE')
    vehicle_number = models.CharField(max_length=30, blank=True, default='')
    
    # Approval — admin must approve before agent can work
    is_approved = models.BooleanField(default=False, db_index=True)
    approved_at = models.DateTimeField(null=True, blank=True)
    rejection_reason = models.CharField(max_length=255, blank=True, default='')

    # Operational Status & Location Tracking
    is_available = models.BooleanField(default=False, db_index=True)
    # High-precision coordinates for tracking inside Kozhikode
    current_lat = models.DecimalField(max_digits=11, decimal_places=8, null=True, blank=True)
    current_lng = models.DecimalField(max_digits=11, decimal_places=8, null=True, blank=True)

    def __str__(self):
        return f"Agent: {self.full_name or self.user.username} ({self.phone_number})"

class DeliveryAssignment(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    order = models.OneToOneField(Order, on_delete=models.CASCADE, related_name='delivery_details')
    agent = models.ForeignKey(DeliveryAgent, on_delete=models.SET_NULL, null=True, blank=True)
    pickup_time = models.DateTimeField(null=True, blank=True)
    estimated_delivery_time = models.DateTimeField(null=True, blank=True)
    actual_delivery_time = models.DateTimeField(null=True, blank=True)