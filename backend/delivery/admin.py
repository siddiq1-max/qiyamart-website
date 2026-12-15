from django.contrib import admin
from django.utils import timezone
from django.utils.html import format_html
from .models import DeliveryAgent, DeliveryAssignment


@admin.register(DeliveryAgent)
class DeliveryAgentAdmin(admin.ModelAdmin):
    list_display = (
        'full_name',
        'phone_number',
        'user',
        'city',
        'vehicle_type',
        'vehicle_number',
        'is_approved',
        'is_available',
        'live_location_link',
        'approved_at',
    )

    list_filter = (
        'is_approved',
        'is_available',
        'vehicle_type',
        'city',
    )

    search_fields = (
        'full_name',
        'phone_number',
        'user__phone_number',
        'user__first_name',
        'user__last_name',
        'vehicle_number',
        'driving_license_number',
    )

    ordering = ('-id',)
    autocomplete_fields = ('user',)
    actions = ['approve_agents', 'reject_agents']

    readonly_fields = (
        'approved_at',
        'current_lat',
        'current_lng',
        'live_location_link',
    )

    fieldsets = (
        (
            'User & Personal Information',
            {
                'fields': (
                    'user',
                    'full_name',
                    'phone_number',
                    'emergency_contact',
                    'city',
                )
            },
        ),
        (
            'Vehicle & License',
            {
                'fields': (
                    'driving_license_number',
                    'vehicle_type',
                    'vehicle_number',
                )
            },
        ),
        (
            'Approval Status',
            {
                'fields': (
                    'is_approved',
                    'approved_at',
                    'rejection_reason',
                )
            },
        ),
        (
            'Availability & Live Location',
            {
                'fields': (
                    'is_available',
                    'current_lat',
                    'current_lng',
                    'live_location_link',
                )
            },
        ),
    )

    def get_queryset(self, request):
        return super().get_queryset(request).select_related('user')

    # Google Maps link for agent coordinates
    def live_location_link(self, obj):
        if obj.current_lat and obj.current_lng:
            url = f"https://www.google.com/maps?q={obj.current_lat},{obj.current_lng}"
            return format_html('<a href="{}" target="_blank" style="color: #2563eb; font-weight: bold;">📍 Open Map</a>', url)
        return "No Location"

    live_location_link.short_description = "Live Location"

    # Automatically set approved_at timestamp when approved
    def save_model(self, request, obj, form, change):
        if obj.is_approved and not obj.approved_at:
            obj.approved_at = timezone.now()
        elif not obj.is_approved:
            obj.approved_at = None
        super().save_model(request, obj, form, change)

    # Admin Bulk Actions
    @admin.action(description="Approve selected delivery agents")
    def approve_agents(self, request, queryset):
        queryset.update(is_approved=True, approved_at=timezone.now(), rejection_reason="")

    @admin.action(description="Revoke/Reject selected delivery agents")
    def reject_agents(self, request, queryset):
        queryset.update(is_approved=False, approved_at=None)


@admin.register(DeliveryAssignment)
class DeliveryAssignmentAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'order',
        'agent',
        'pickup_time',
        'estimated_delivery_time',
        'actual_delivery_time',
    )

    list_filter = (
        'pickup_time',
        'actual_delivery_time',
    )

    search_fields = (
        'order__id',
        'agent__full_name',
        'agent__phone_number',
        'agent__user__phone_number',
    )

    ordering = ('-pickup_time',)
    autocomplete_fields = ('order', 'agent')

    readonly_fields = (
        'id',
    )

    fieldsets = (
        (
            'Delivery Assignment',
            {
                'fields': (
                    'id',
                    'order',
                    'agent',
                )
            },
        ),
        (
            'Delivery Timing',
            {
                'fields': (
                    'pickup_time',
                    'estimated_delivery_time',
                    'actual_delivery_time',
                )
            },
        ),
    )

    def get_queryset(self, request):
        return super().get_queryset(request).select_related('order', 'agent', 'agent__user')