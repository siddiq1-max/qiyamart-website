"""
Reusable queryset helpers for the catalog.

Kept in one place so the product list, the home page sections and the product detail
endpoint all apply exactly the same "what may a customer see" rules.
"""
from django.db.models import Count, Avg, OuterRef, Subquery, Q, Prefetch
from django.db.models.functions import Coalesce

from reviews.models import Review
from .models import Product, ProductImage, ProductDiscountUsage


def customer_visible(queryset):
    """
    Products an ordinary customer may see:
      * the product itself is active
      * its main category is active
      * its subcategory (if any) is active
    Stock level is NOT used to hide products - the UI shows an "out of stock" state, as before.
    """
    return queryset.filter(
        is_active=True,
        category__is_active=True,
    ).filter(
        Q(subcategory__isnull=True) | Q(subcategory__is_active=True)
    )


def with_review_stats(queryset):
    """Annotate approved-review average/count with sub-queries (no per-product queries)."""
    approved = Review.objects.filter(product=OuterRef('pk'), is_approved=True, is_deleted=False).order_by()
    avg_sq = approved.values('product').annotate(a=Avg('rating')).values('a')
    cnt_sq = approved.values('product').annotate(c=Count('pk')).values('c')
    return queryset.annotate(
        approved_avg_rating=Subquery(avg_sq),
        approved_review_count=Coalesce(Subquery(cnt_sq), 0),
    )


def product_prefetches(user):
    """Prefetches shared by every list endpoint (images + this user's discount usage)."""
    prefetches = [Prefetch('images', queryset=ProductImage.objects.all())]
    if user is not None and getattr(user, 'is_authenticated', False):
        prefetches.append(Prefetch(
            'customer_discount_usages',
            queryset=ProductDiscountUsage.objects.filter(user=user),
            to_attr='_user_discount_usages',
        ))
    return prefetches


def product_list_queryset(user):
    """Fully optimised base queryset for serialising ProductListSerializer."""
    qs = Product.objects.select_related('category', 'subcategory', 'brand')
    qs = qs.prefetch_related(*product_prefetches(user))
    return with_review_stats(qs)