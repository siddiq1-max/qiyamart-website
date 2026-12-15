from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import User, Address, OTPRateLimit


@admin.register(User)
class CustomUserAdmin(UserAdmin):
    list_display = (
        'phone_number',
        'first_name',
        'last_name',
        'email',
        'role',
        'is_verified',
        'is_staff',
        'is_active',
        'date_joined',
    )

    list_filter = (
        'role',
        'is_verified',
        'is_staff',
        'is_superuser',
        'is_active',
    )

    search_fields = (
        'phone_number',
        'first_name',
        'last_name',
        'email',
    )

    ordering = ('-date_joined',)

    fieldsets = (
        ('Login Information', {
            'fields': (
                'phone_number',
                'password',
            )
        }),
        ('Personal Information', {
            'fields': (
                'first_name',
                'last_name',
                'email',
            )
        }),
        ('Account Information', {
            'fields': (
                'role',
                'is_verified',
                'is_active',
            )
        }),
        ('Permissions', {
            'fields': (
                'is_staff',
                'is_superuser',
                'groups',
                'user_permissions',
            )
        }),
        ('Important Dates', {
            'fields': (
                'last_login',
                'date_joined',
            )
        }),
    )

    # Required for creating users manually via Django Admin UI
    add_fieldsets = (
        (None, {
            'classes': ('wide',),
            'fields': (
                'phone_number',
                'email',
                'password',
                'role',
                'is_staff',
                'is_superuser',
            ),
        }),
    )

    readonly_fields = (
        'date_joined',
        'last_login',
    )


@admin.register(Address)
class AddressAdmin(admin.ModelAdmin):
    list_display = (
        'user',
        'label',
        'house_name',
        'area',
        'city',
        'district',
        'pincode',
        'is_default',
        'created_at',
    )

    list_filter = (
        'label',
        'district',
        'state',
        'is_default',
    )

    search_fields = (
        'user__phone_number',
        'user__first_name',
        'user__last_name',
        'house_name',
        'area',
        'city',
        'pincode',
    )

    ordering = ('-created_at',)

    readonly_fields = (
        'id',
        'created_at',
    )


@admin.register(OTPRateLimit)
class OTPRateLimitAdmin(admin.ModelAdmin):
    exclude = ('otp_hash',)

    list_display = (
        'phone_number',
        'otp_count',
        'failed_attempts',
        'last_otp_sent',
        'hourly_reset_at',
        'blocked_until',
    )

    list_filter = (
        'blocked_until',
    )

    search_fields = (
        'phone_number',
    )

    ordering = ('-last_otp_sent',)

    readonly_fields = (
        'last_otp_sent',
        'hourly_reset_at',
    )