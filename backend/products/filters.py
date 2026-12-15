import uuid as uuid_lib
import django_filters
from django.db.models import Q
from .models import Product


def _is_uuid(value):
    try:
        uuid_lib.UUID(str(value))
        return True
    except ValueError:
        return False


class ProductFilter(django_filters.FilterSet):
    min_price = django_filters.NumberFilter(field_name="price", lookup_expr='gte')
    max_price = django_filters.NumberFilter(field_name="price", lookup_expr='lte')
    in_stock = django_filters.BooleanFilter(method='filter_in_stock')

    # Accepts both UUID (?category=<uuid>) and slug (?category=<slug>).
    # A main category matches all of its products (including those placed in its subcategories).
    # If a subcategory id/slug is passed here it still works and matches that subcategory only.
    category = django_filters.CharFilter(method='filter_category')
    # ?subcategory=<uuid or slug>
    subcategory = django_filters.CharFilter(method='filter_subcategory')
    brand = django_filters.CharFilter(field_name="brand__slug")
    # Admin helpers: ?has_subcategory=false lists products that still need a subcategory.
    has_subcategory = django_filters.BooleanFilter(method='filter_has_subcategory')
    is_active = django_filters.BooleanFilter(field_name='is_active')
    sku = django_filters.CharFilter(field_name='sku', lookup_expr='iexact')

    class Meta:
        model = Product
        fields = ['category', 'subcategory', 'brand', 'min_price', 'max_price', 'in_stock',
                  'has_subcategory', 'is_active', 'sku']

    def filter_category(self, queryset, name, value):
        value = str(value).strip()
        if not value:
            return queryset
        if _is_uuid(value):
            return queryset.filter(Q(category__id=value) | Q(subcategory__id=value))
        return queryset.filter(
            Q(category__slug=value) | Q(subcategory__slug=value) |
            Q(category__name__iexact=value) | Q(subcategory__name__iexact=value)
        )

    def filter_subcategory(self, queryset, name, value):
        value = str(value).strip()
        if not value:
            return queryset
        if _is_uuid(value):
            return queryset.filter(subcategory__id=value)
        return queryset.filter(subcategory__slug=value)

    def filter_has_subcategory(self, queryset, name, value):
        return queryset.filter(subcategory__isnull=not value)

    def filter_in_stock(self, queryset, name, value):
        if value:
            return queryset.filter(stock__gt=0)
        return queryset