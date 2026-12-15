from django.contrib import admin
from django.db.models import Count
from django.utils.html import format_html
from .models import Review, ReviewImage, ReviewLike


# =========================================================
# REVIEW IMAGE INLINE
# =========================================================

class ReviewImageInline(admin.TabularInline):
    model = ReviewImage
    extra = 0

    fields = (
        'image',
        'image_preview',
        'uploaded_at',
    )

    readonly_fields = (
        'image_preview',
        'uploaded_at',
    )

    def image_preview(self, obj):
        if obj and obj.image:
            return format_html('<img src="{}" style="max-height: 60px; border-radius: 4px;" />', obj.image.url)
        return "No Image"

    image_preview.short_description = 'Preview'


# =========================================================
# REVIEW ADMIN
# =========================================================

@admin.register(Review)
class ReviewAdmin(admin.ModelAdmin):

    list_display = (
        'short_id',
        'product',
        'user',
        'star_rating',
        'verified_purchase',
        'is_approved',
        'approval_status',
        'helpful_votes',
        'created_at',
    )

    list_filter = (
        'is_approved',
        'is_deleted',
        'is_verified_purchase',
        'rating',
        'created_at',
    )

    search_fields = (
        'id',
        'product__name',
        'user__phone_number',
        'user__first_name',
        'user__last_name',
        'user__email',
        'title',
        'comment',
    )

    ordering = (
        '-created_at',
    )

    # Fast 1-click approval directly from list view
    list_editable = (
        'is_approved',
    )

    date_hierarchy = 'created_at'
    autocomplete_fields = ('product', 'user', 'order')

    readonly_fields = (
        'id',
        'user',
        'product',
        'order',
        'is_verified_purchase',
        'created_at',
        'updated_at',
        'helpful_count_display',
    )

    fieldsets = (
        (
            'Review Information',
            {
                'fields': (
                    'id',
                    'product',
                    'user',
                    'order',
                    'rating',
                    'title',
                    'comment',
                )
            },
        ),
        (
            'Moderation',
            {
                'fields': (
                    'is_verified_purchase',
                    'is_approved',
                    'is_deleted',
                    'helpful_count_display',
                )
            },
        ),
        (
            'Dates',
            {
                'fields': (
                    'created_at',
                    'updated_at',
                )
            },
        ),
    )

    inlines = [
        ReviewImageInline,
    ]

    actions = [
        'approve_reviews',
        'reject_reviews',
        'soft_delete_reviews',
        'restore_reviews',
    ]

    def get_queryset(self, request):
        return (
            super()
            .get_queryset(request)
            .select_related('product', 'user', 'order')
            .annotate(likes_count_annotated=Count('likes'))
        )

    @admin.display(description='ID')
    def short_id(self, obj):
        return str(obj.id)[:8]

    @admin.display(description='Rating')
    def star_rating(self, obj):
        stars = "★" * int(obj.rating)
        return format_html('<span style="color: #f59e0b; font-weight: bold;">{} ({})</span>', stars, obj.rating)

    @admin.display(boolean=True, description='Verified Purchase')
    def verified_purchase(self, obj):
        return obj.is_verified_purchase

    @admin.display(description='Status')
    def approval_status(self, obj):
        if obj.is_deleted:
            return format_html('<span style="color: #ef4444; font-weight: bold;">Deleted</span>')
        if obj.is_approved:
            return format_html('<span style="color: #10b981; font-weight: bold;">Approved</span>')
        return format_html('<span style="color: #f59e0b; font-weight: bold;">Pending</span>')

    @admin.display(description='Helpful Votes', ordering='likes_count_annotated')
    def helpful_votes(self, obj):
        return getattr(obj, 'likes_count_annotated', obj.likes.count())

    @admin.display(description='Helpful Count')
    def helpful_count_display(self, obj):
        return getattr(obj, 'likes_count_annotated', obj.likes.count())

    @admin.action(description='Approve selected reviews')
    def approve_reviews(self, request, queryset):
        updated = queryset.update(is_approved=True, is_deleted=False)
        self.message_user(request, f'{updated} review(s) approved successfully.')

    @admin.action(description='Reject selected reviews')
    def reject_reviews(self, request, queryset):
        updated = queryset.update(is_approved=False)
        self.message_user(request, f'{updated} review(s) rejected.')

    @admin.action(description='Soft-delete selected reviews')
    def soft_delete_reviews(self, request, queryset):
        updated = queryset.update(is_deleted=True)
        self.message_user(request, f'{updated} review(s) deleted.')

    @admin.action(description='Restore selected reviews')
    def restore_reviews(self, request, queryset):
        updated = queryset.update(is_deleted=False)
        self.message_user(request, f'{updated} review(s) restored.')


# =========================================================
# REVIEW IMAGE ADMIN
# =========================================================

@admin.register(ReviewImage)
class ReviewImageAdmin(admin.ModelAdmin):

    list_display = (
        'image_preview',
        'review',
        'uploaded_at',
    )

    search_fields = (
        'review__product__name',
        'review__user__phone_number',
        'review__title',
    )

    readonly_fields = (
        'id',
        'uploaded_at',
        'image_preview',
    )

    ordering = (
        '-uploaded_at',
    )

    autocomplete_fields = ('review',)

    def get_queryset(self, request):
        return super().get_queryset(request).select_related('review', 'review__product', 'review__user')

    @admin.display(description='Preview')
    def image_preview(self, obj):
        if obj.image:
            return format_html('<img src="{}" style="max-height: 50px; border-radius: 4px;" />', obj.image.url)
        return "-"


# =========================================================
# REVIEW LIKE ADMIN
# =========================================================

@admin.register(ReviewLike)
class ReviewLikeAdmin(admin.ModelAdmin):

    list_display = (
        'review',
        'user',
        'created_at',
    )

    search_fields = (
        'review__product__name',
        'user__phone_number',
        'user__first_name',
        'user__last_name',
    )

    readonly_fields = (
        'created_at',
    )

    ordering = (
        '-created_at',
    )

    autocomplete_fields = ('review', 'user')

    def get_queryset(self, request):
        return super().get_queryset(request).select_related('review', 'review__product', 'user')