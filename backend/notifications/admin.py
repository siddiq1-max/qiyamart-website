from django.contrib import admin
from .models import CustomNotification, DeviceToken, Notification, NotificationChannelSetting, NotificationRule


@admin.register(DeviceToken)
class DeviceTokenAdmin(admin.ModelAdmin):
    list_display = (
        'user',
        'device_name',
        'platform',
        'token_preview',
        'created_at',
        'updated_at',
    )

    list_filter = (
        'platform',
        'created_at',
    )

    search_fields = (
        'user__phone_number',
        'user__first_name',
        'user__last_name',
        'user__email',
        'device_name',
        'token',
    )

    ordering = (
        '-updated_at',
    )

    autocomplete_fields = ('user',)

    readonly_fields = (
        'created_at',
        'updated_at',
    )

    def get_queryset(self, request):
        return super().get_queryset(request).select_related('user')

    def token_preview(self, obj):
        if not obj.token:
            return '-'

        if len(obj.token) > 30:
            return f"{obj.token[:15]}...{obj.token[-10:]}"

        return obj.token

    token_preview.short_description = 'Device Token'


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = (
        'title',
        'user',
        'type',
        'is_read',
        'order_id',
        'created_at',
    )

    list_filter = (
        'type',
        'is_read',
        'created_at',
    )

    search_fields = (
        'title',
        'message',
        'user__phone_number',
        'user__first_name',
        'user__last_name',
        'user__email',
        'order_id',
    )

    ordering = (
        '-created_at',
    )

    list_editable = (
        'is_read',
    )

    date_hierarchy = 'created_at'
    autocomplete_fields = ('user',)

    readonly_fields = (
        'id',
        'created_at',
    )

    fieldsets = (
        (
            'Notification',
            {
                'fields': (
                    'id',
                    'user',
                    'title',
                    'message',
                    'type',
                )
            },
        ),
        (
            'Order Information',
            {
                'fields': (
                    'order_id',
                )
            },
        ),
        (
            'Status',
            {
                'fields': (
                    'is_read',
                    'created_at',
                )
            },
        ),
    )

    actions = [
        'mark_as_read',
        'mark_as_unread',
    ]

    def get_queryset(self, request):
        return super().get_queryset(request).select_related('user')

    @admin.action(description='Mark selected notifications as read')
    def mark_as_read(self, request, queryset):
        updated = queryset.update(is_read=True)

        self.message_user(
            request,
            f'{updated} notification(s) marked as read.'
        )

    @admin.action(description='Mark selected notifications as unread')
    def mark_as_unread(self, request, queryset):
        updated = queryset.update(is_read=False)

        self.message_user(
            request,
            f'{updated} notification(s) marked as unread.'
        )


@admin.register(NotificationRule)
class NotificationRuleAdmin(admin.ModelAdmin):
    list_display = ('label', 'audience', 'in_app_enabled', 'push_enabled', 'whatsapp_enabled')
    list_editable = ('in_app_enabled', 'push_enabled', 'whatsapp_enabled')
    list_filter = ('audience',)
    search_fields = ('key', 'label')


@admin.register(NotificationChannelSetting)
class NotificationChannelSettingAdmin(admin.ModelAdmin):
    list_display = ('__str__', 'push_enabled', 'whatsapp_enabled', 'updated_at')


@admin.register(CustomNotification)
class CustomNotificationAdmin(admin.ModelAdmin):
    list_display = ('title', 'audience', 'recipients_count', 'push_sent', 'push_failed', 'created_by', 'created_at')
    list_filter = ('audience',)
    search_fields = ('title', 'message')
    readonly_fields = ('created_at',)