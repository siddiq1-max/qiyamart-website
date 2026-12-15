import uuid as uuid_lib

from django.db.models import Case, Count, F, IntegerField, OuterRef, Prefetch, Q, Subquery, Sum, Value, When, Window
from django.db.models.functions import Coalesce, RowNumber
from django.db.models.deletion import ProtectedError
from django.http import Http404
from rest_framework import filters, generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from django_filters.rest_framework import DjangoFilterBackend

from .filters import ProductFilter
from .models import Category, Product
from .pagination import InfiniteScrollPagination
from .querysets import customer_visible, product_list_queryset, with_review_stats
from .serializers import (
    CategorySerializer,
    CategoryTreeSerializer,
    ProductDetailSerializer,
    ProductListSerializer,
)


def _is_staff(request):
    user = getattr(request, 'user', None)
    return bool(user and user.is_authenticated and user.is_staff)


def _lookup(queryset, value):
    """Filter a Category queryset by uuid or slug."""
    value = str(value).strip()
    try:
        uuid_lib.UUID(value)
        return queryset.filter(pk=value)
    except ValueError:
        return queryset.filter(slug=value)


def annotate_category_counts(queryset):
    """Product / subcategory counts through sub-queries (no row multiplication, no N+1)."""
    active_products = Product.objects.filter(is_active=True).order_by()
    main_sq = active_products.filter(category=OuterRef('pk')).values('category').annotate(c=Count('pk')).values('c')
    sub_sq = active_products.filter(subcategory=OuterRef('pk')).values('subcategory').annotate(c=Count('pk')).values('c')
    child_sq = Category.objects.filter(parent=OuterRef('pk'), is_active=True).order_by().values('parent').annotate(c=Count('pk')).values('c')
    return queryset.annotate(
        main_product_count=Coalesce(Subquery(main_sq, output_field=IntegerField()), 0),
        sub_product_count=Coalesce(Subquery(sub_sq, output_field=IntegerField()), 0),
        child_count=Coalesce(Subquery(child_sq, output_field=IntegerField()), 0),
    )


class CategoryListView(generics.ListCreateAPIView):
    """
    GET  /catalog/categories/                       -> active MAIN categories (original behaviour)
         ?level=main|sub|all                        -> which levels to return (default main)
         ?parent=<uuid|slug>                        -> subcategories of one main category
         ?tree=true                                 -> main categories with nested `subcategories`
    POST /catalog/categories/                       -> admin: create a main category, or a subcategory (send `parent`)
    """
    serializer_class = CategorySerializer

    def get_permissions(self):
        if self.request.method == 'POST':
            return [permissions.IsAdminUser()]
        return [permissions.AllowAny()]

    def get_serializer_class(self):
        if self.request.method == 'GET' and self.request.query_params.get('tree', '').lower() in ('1', 'true', 'yes'):
            return CategoryTreeSerializer
        return CategorySerializer

    def _base_queryset(self):
        if _is_staff(self.request):
            return Category.objects.all()
        # customers: the category must be active and so must its parent
        return Category.objects.filter(is_active=True).filter(Q(parent__isnull=True) | Q(parent__is_active=True))

    def get_queryset(self):
        params = self.request.query_params
        queryset = self._base_queryset().select_related('parent')

        parent = params.get('parent')
        level = (params.get('level') or 'main').lower()
        tree = params.get('tree', '').lower() in ('1', 'true', 'yes')

        if parent:
            queryset = _lookup(Category.objects.filter(pk__in=queryset.values('pk')), parent)
            parent_ids = list(queryset.values_list('pk', flat=True))
            queryset = queryset.model.objects.none() if not parent_ids else self._base_queryset().filter(parent_id__in=parent_ids).select_related('parent')
        elif tree or level == 'main':
            queryset = queryset.filter(parent__isnull=True)
        elif level == 'sub':
            queryset = queryset.filter(parent__isnull=False)
        # level == 'all' -> everything the user may see

        queryset = annotate_category_counts(queryset)

        if tree:
            children = self._base_queryset().select_related('parent')
            children = annotate_category_counts(children).order_by('display_order', 'name')
            queryset = queryset.prefetch_related(Prefetch('children', queryset=children, to_attr='visible_children'))
        return queryset.order_by('display_order', 'name')


class CategoryDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = CategorySerializer
    permission_classes = [permissions.IsAdminUser]

    def get_queryset(self):
        return annotate_category_counts(Category.objects.select_related('parent'))

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        try:
            instance.delete()
        except ProtectedError:
            if instance.children.exists():
                message = 'This category still has subcategories. Move or delete them first.'
            else:
                message = ('This category still has products. Move the products to another category '
                           '(or deactivate the category instead of deleting it).')
            return Response({'detail': message}, status=status.HTTP_409_CONFLICT)
        return Response(status=status.HTTP_204_NO_CONTENT)


class SubcategoryListView(generics.ListAPIView):
    """GET /catalog/categories/<uuid|slug>/subcategories/ -> subcategories of one main category."""
    serializer_class = CategorySerializer
    pagination_class = None

    def get_queryset(self):
        parents = Category.objects.filter(parent__isnull=True)
        if not _is_staff(self.request):
            parents = parents.filter(is_active=True)
        ident = self.kwargs.get('pk') or self.kwargs.get('slug')
        parent = _lookup(parents, ident).first()
        if parent is None:
            raise Http404('Category not found.')
        children = Category.objects.filter(parent=parent).select_related('parent')
        if not _is_staff(self.request):
            children = children.filter(is_active=True)
        return annotate_category_counts(children).order_by('display_order', 'name')


class ProductListView(generics.ListCreateAPIView):
    pagination_class = InfiniteScrollPagination
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_class = ProductFilter

    search_fields = ['name', 'description', 'barcode', 'sku', 'brand__name', 'category__name', 'subcategory__name', 'variants_text']
    ordering_fields = ['price', 'created_at', 'rating', 'discount_price', 'name', 'stock']
    ordering = ['-created_at', 'id']

    def get_serializer_class(self):
        if self.request.method == 'POST':
            return ProductDetailSerializer
        return ProductListSerializer

    def get_permissions(self):
        if self.request.method == 'POST':
            return [permissions.IsAdminUser()]
        return [permissions.AllowAny()]

    def get_queryset(self):
        queryset = product_list_queryset(getattr(self.request, 'user', None))
        params = self.request.query_params
        if params.get('is_active') == 'true' or params.get('storefront') == 'true':
            return customer_visible(queryset)
        if params.get('is_active') == 'false':
            if _is_staff(self.request):
                return queryset.filter(is_active=False)
            return queryset.none()
        if _is_staff(self.request):
            return queryset
        return customer_visible(queryset)


class ProductDetailView(generics.RetrieveUpdateDestroyAPIView):
    """
    Detail by slug. Customers only get products they are allowed to see; staff can open any product.
    """
    serializer_class = ProductDetailSerializer
    lookup_field = 'slug'

    def get_queryset(self):
        queryset = with_review_stats(
            Product.objects.select_related('category', 'subcategory', 'brand').prefetch_related('images')
        )
        if self.request.method == 'GET':
            if self.request.query_params.get('storefront') == 'true' or not _is_staff(self.request):
                queryset = customer_visible(queryset)
        return queryset

    def get_permissions(self):
        if self.request.method in ['PUT', 'PATCH', 'DELETE']:
            return [permissions.IsAdminUser()]
        return [permissions.AllowAny()]

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        try:
            instance.delete()
        except Exception:
            return Response(
                {'detail': 'This product could not be deleted. Try deactivating it instead.'},
                status=status.HTTP_409_CONFLICT,
            )
        return Response(status=status.HTTP_204_NO_CONTENT)


class RelatedProductsView(generics.ListAPIView):
    """
    GET /catalog/products/<slug>/related/?limit=12
    "Similar products": same subcategory first, then the rest of the same main category.
    Only customer-visible products; the product itself is excluded; in-stock items first.
    """
    serializer_class = ProductListSerializer
    pagination_class = None

    def get_queryset(self):
        user = getattr(self.request, 'user', None)
        visible = customer_visible(product_list_queryset(user))
        product = visible.filter(slug=self.kwargs['slug']).first()
        if product is None:
            raise Http404('Product not found.')
        try:
            limit = max(1, min(int(self.request.query_params.get('limit', 12)), 24))
        except (TypeError, ValueError):
            limit = 12

        same_sub = Value(1, output_field=IntegerField())
        if product.subcategory_id:
            same_sub = Case(When(subcategory_id=product.subcategory_id, then=Value(0)),
                            default=Value(1), output_field=IntegerField())
        stock_rank = Case(When(stock__gt=0, then=Value(0)), default=Value(1), output_field=IntegerField())
        return (visible.filter(category_id=product.category_id)
                .exclude(pk=product.pk)
                .annotate(same_sub=same_sub, stock_rank=stock_rank)
                .order_by('same_sub', 'stock_rank', '-created_at', 'id')[:limit])


class FeaturedProductsView(generics.ListAPIView):
    serializer_class = ProductListSerializer
    pagination_class = None

    def get_queryset(self):
        queryset = customer_visible(product_list_queryset(getattr(self.request, 'user', None)))
        return queryset.order_by('-rating', 'id')[:10]


class BestsellersProductsView(generics.ListAPIView):
    """
    GET /catalog/products/bestsellers/?category=<uuid|slug>&limit=12
    Returns customer-visible products ordered by most-purchased total quantity
    across non-cancelled orders (in-stock items prioritized, then rating).
    """
    serializer_class = ProductListSerializer
    pagination_class = None
    permission_classes = [permissions.AllowAny]

    def get_queryset(self):
        from orders.models import OrderItem

        queryset = customer_visible(product_list_queryset(getattr(self.request, 'user', None)))
        category_param = (self.request.query_params.get('category') or '').strip()
        if category_param:
            try:
                uuid_lib.UUID(category_param)
                queryset = queryset.filter(Q(category_id=category_param) | Q(subcategory_id=category_param))
            except ValueError:
                queryset = queryset.filter(
                    Q(category__slug=category_param) | Q(subcategory__slug=category_param)
                    | Q(category__name__iexact=category_param) | Q(subcategory__name__iexact=category_param)
                )

        try:
            limit = max(1, min(int(self.request.query_params.get('limit', 12)), 40))
        except (TypeError, ValueError):
            limit = 12

        sold_sq = (
            OrderItem.objects.filter(product=OuterRef('pk'))
            .exclude(order__status='CANCELLED')
            .values('product')
            .annotate(total=Sum('quantity'))
            .values('total')
        )
        stock_rank = Case(When(stock__gt=0, then=Value(0)), default=Value(1), output_field=IntegerField())

        return (
            queryset.annotate(
                total_sold=Coalesce(Subquery(sold_sq, output_field=IntegerField()), 0),
                stock_rank=stock_rank,
            )
            .order_by('stock_rank', '-total_sold', '-approved_review_count', '-rating', 'id')[:limit]
        )


class HomeCatalogView(APIView):
    """
    Category-first home page data (Blinkit style).

    GET /catalog/home/?category=<uuid|slug>&limit=10
        -> one section per active SUBCATEGORY of that main category, each with its first
           `limit` customer-visible products (+ an "Other items" section for products that have
           no subcategory yet).
    GET /catalog/home/?limit=8
        -> one section per active MAIN category with its first `limit` products.

    Sections without products are omitted. Each product appears in exactly one section.
    Everything is fetched with a fixed number of queries (window function, no per-section loop).
    """
    permission_classes = [permissions.AllowAny]

    @staticmethod
    def _limit(request, default, maximum):
        try:
            return max(1, min(int(request.query_params.get('limit', default)), maximum))
        except (TypeError, ValueError):
            return default

    def _sections_queryset(self, request, base, partition_field, limit):
        stock_rank = Case(When(stock__gt=0, then=Value(0)), default=Value(1), output_field=IntegerField())
        ranked = base.annotate(stock_rank=stock_rank).annotate(
            section_rank=Window(
                expression=RowNumber(),
                partition_by=[F(partition_field)],
                order_by=[F('stock_rank').asc(), F('created_at').desc(), F('name').asc(), F('id').asc()],
            )
        )
        return ranked.filter(section_rank__lte=limit).order_by('stock_rank', '-created_at', 'name')

    def get(self, request):
        user = getattr(request, 'user', None)
        context = {'request': request}
        base = customer_visible(product_list_queryset(user))
        category_param = request.query_params.get('category')

        if category_param:
            mains = Category.objects.filter(parent__isnull=True, is_active=True)
            category = _lookup(mains, category_param).first()
            if category is None:
                raise Http404('Category not found.')
            limit = self._limit(request, default=10, maximum=40)

            subcategories = list(Category.objects.filter(parent=category, is_active=True).order_by('display_order', 'name'))
            in_category = base.filter(category=category)
            products = list(self._sections_queryset(request, in_category, 'subcategory_id', limit))
            totals = dict(in_category.order_by().values_list('subcategory_id').annotate(total=Count('id')))

            by_section = {}
            for product in products:
                by_section.setdefault(product.subcategory_id, []).append(product)

            sections = []
            for sub in subcategories:
                items = by_section.get(sub.id)
                if items:
                    sections.append({
                        'type': 'subcategory', 'id': str(sub.id), 'name': sub.name, 'slug': sub.slug,
                        'total': totals.get(sub.id, len(items)),
                        'products': ProductListSerializer(items, many=True, context=context).data,
                    })
            loose = by_section.get(None)
            if loose:
                sections.append({
                    'type': 'unassigned', 'id': None, 'name': 'Other items', 'slug': None,
                    'total': totals.get(None, len(loose)),
                    'products': ProductListSerializer(loose, many=True, context=context).data,
                })
            return Response({'category': CategorySerializer(category, context=context).data, 'sections': sections})

        # ---- no category chosen: one strip per main category -----------------------------------
        limit = self._limit(request, default=8, maximum=24)
        mains = list(Category.objects.filter(parent__isnull=True, is_active=True).order_by('display_order', 'name')[:30])
        in_mains = base.filter(category__in=mains)
        products = list(self._sections_queryset(request, in_mains, 'category_id', limit))
        totals = dict(in_mains.order_by().values_list('category_id').annotate(total=Count('id')))

        by_section = {}
        for product in products:
            by_section.setdefault(product.category_id, []).append(product)

        sections = []
        for main in mains:
            items = by_section.get(main.id)
            if items:
                sections.append({
                    'type': 'category', 'id': str(main.id), 'name': main.name, 'slug': main.slug,
                    'total': totals.get(main.id, len(items)),
                    'products': ProductListSerializer(items, many=True, context=context).data,
                })
        return Response({'category': None, 'sections': sections})