from django.contrib import admin
from django.utils.html import format_html
from .models import SupportTicket, TicketMessage, TicketAttachment


class TicketAttachmentInline(admin.TabularInline):
    model = TicketAttachment
    extra = 0
    readonly_fields = ['image_preview', 'uploaded_at']
    fields = ['image', 'image_preview', 'uploaded_at']

    def image_preview(self, obj):
        if obj.image:
            try:
                url = obj.image.url
                return format_html(
                    '<a href="{0}" target="_blank" rel="noopener noreferrer">'
                    '<img src="{0}" style="max-height: 70px; max-width: 120px; border-radius: 8px; border: 1px solid #ddd; object-fit: cover;" />'
                    '</a>',
                    url
                )
            except Exception:
                return "Error loading image"
        return "No Image"
    image_preview.short_description = 'Photo Preview'


class TicketMessageInline(admin.TabularInline):
    model = TicketMessage
    extra = 0
    readonly_fields = ['created_at']


@admin.register(SupportTicket)
class SupportTicketAdmin(admin.ModelAdmin):
    list_display = ['ticket_number', 'customer', 'issue_type', 'status', 'priority', 'attachment_count', 'refund_amount', 'created_at']
    list_filter = ['status', 'priority', 'issue_type', 'created_at']
    search_fields = ['ticket_number', 'customer__username', 'customer__email', 'title', 'description']
    inlines = [TicketMessageInline, TicketAttachmentInline]

    def attachment_count(self, obj):
        count = obj.attachments.count()
        if count:
            return format_html('<span style="font-weight: 700; color: #059669;">📷 {}</span>', count)
        return "0"
    attachment_count.short_description = 'Proofs'


@admin.register(TicketAttachment)
class TicketAttachmentAdmin(admin.ModelAdmin):
    list_display = ['id', 'ticket', 'image_preview', 'uploaded_at']
    readonly_fields = ['image_preview', 'uploaded_at']

    def image_preview(self, obj):
        if obj.image:
            try:
                url = obj.image.url
                return format_html(
                    '<a href="{0}" target="_blank" rel="noopener noreferrer">'
                    '<img src="{0}" style="max-height: 60px; max-width: 100px; border-radius: 6px; border: 1px solid #ddd; object-fit: cover;" />'
                    '</a>',
                    url
                )
            except Exception:
                return "Error loading image"
        return "No Image"
    image_preview.short_description = 'Proof Preview'


admin.site.register(TicketMessage)
