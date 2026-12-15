from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAdminUser
from rest_framework import status, permissions, generics
from django.db.models import Sum, Count
from django.db.models.functions import TruncDate
from django.utils import timezone
from datetime import timedelta, datetime
from django.db.models import F
import logging
from .models import StoreSetting, Banner, DeliverySlot
from .serializers import StoreSettingSerializer, BannerSerializer, DeliverySlotSerializer

from orders.models import Order
from support.models import SupportTicket
from reviews.models import Review
from django.utils.dateparse import parse_datetime
from products.models import Product
from accounts.models import User

logger = logging.getLogger(__name__)

class DashboardAnalyticsView(APIView):
    """
    API View supplying operational KPIs and analytics filtered by date ranges.
    """
    permission_classes = [IsAdminUser]

    def get(self, request):
        try:
            today = timezone.now()
            
            # 1. Parse Date Filters
            period = request.query_params.get('period', 'monthly')
            start_date_param = request.query_params.get('start_date')
            end_date_param = request.query_params.get('end_date')

            if start_date_param and end_date_param:
                start_date = datetime.strptime(start_date_param, '%Y-%m-%d')
                end_date = datetime.strptime(end_date_param, '%Y-%m-%d') + timedelta(days=1)
            else:
                if period == 'daily':
                    start_date = today.replace(hour=0, minute=0, second=0)
                elif period == 'weekly':
                    start_date = today - timedelta(days=7)
                elif period == 'yearly':
                    start_date = today - timedelta(days=365)
                else:  # 'monthly' default
                    start_date = today - timedelta(days=30)
                end_date = today

            # 2. Filter Orders & Users by Date Range
            channel = (request.query_params.get('channel') or request.query_params.get('order_type') or 'ALL').upper().strip()
            if channel not in ('ALL', 'ONLINE', 'OFFLINE'):
                channel = 'ALL'

            range_all_orders = Order.objects.filter(created_at__range=(start_date, end_date))
            
            # Global channel breakdown for this period
            online_delivered = range_all_orders.filter(status='DELIVERED', order_type='ONLINE')
            offline_delivered = range_all_orders.filter(status='DELIVERED', order_type='OFFLINE')
            online_sales = float(online_delivered.aggregate(total=Sum('total'))['total'] or 0.00)
            offline_sales = float(offline_delivered.aggregate(total=Sum('total'))['total'] or 0.00)
            online_orders_count = range_all_orders.filter(order_type='ONLINE').count()
            offline_orders_count = range_all_orders.filter(order_type='OFFLINE').count()

            # Apply channel filter to active orders_qs
            orders_qs = range_all_orders
            if channel == 'ONLINE':
                orders_qs = orders_qs.filter(order_type='ONLINE')
            elif channel == 'OFFLINE':
                orders_qs = orders_qs.filter(order_type='OFFLINE')
            
            # Aggregate Order Statuses
            total_orders = orders_qs.count()
            completed_orders = orders_qs.filter(status='DELIVERED').count()
            cancelled_orders = orders_qs.filter(status='CANCELLED').count()
            pending_orders = orders_qs.filter(status__in=['PLACED', 'CONFIRMED', 'PROCESSING', 'PACKING', 'OUT_FOR_DELIVERY']).count()

            # Revenue Calculations
            delivered_orders = orders_qs.filter(status='DELIVERED')
            total_revenue = float(delivered_orders.aggregate(total=Sum('total'))['total'] or 0.00)
            avg_order_value = float(total_revenue / total_orders) if total_orders > 0 else 0.00

            # Customer Metrics
            new_customers = User.objects.filter(date_joined__range=(start_date, end_date)).count()

            # 3. Top Products (Assuming OrderItem model exists on Order)
            # Adjust item relationship field name if different (e.g., order_items / items)
            top_products = []
            if hasattr(Order, 'items'):
                top_products_qs = (
                    Product.objects.filter(orderitem__order__in=delivered_orders)
                    .annotate(
                        sold_count=Sum('orderitem__quantity'),
                        total_sales=Sum(F('orderitem__quantity') * F('price'))
                    )
                    .order_by('-sold_count')[:5]
                )
                top_products = [
                    {
                        "id": p.id,
                        "name": p.name,
                        "sold_count": p.sold_count or 0,
                        "total_sales": float(p.total_sales or 0.0)
                    }
                    for p in top_products_qs
                ]

            return Response({
                "channel": channel,
                "total_revenue": total_revenue,
                "total_orders": total_orders,
                "completed_orders": completed_orders,
                "cancelled_orders": cancelled_orders,
                "pending_orders": pending_orders,
                "average_order_value": avg_order_value,
                "new_customers": new_customers,
                "top_products": top_products,
                "channel_breakdown": {
                    "online_sales": online_sales,
                    "offline_sales": offline_sales,
                    "online_orders": online_orders_count,
                    "offline_orders": offline_orders_count,
                    "all_sales": online_sales + offline_sales,
                    "all_orders": online_orders_count + offline_orders_count
                }
            }, status=status.HTTP_200_OK)

        except Exception as e:
            logger.error(f"Error computing admin analytics: {str(e)}", exc_info=True)
            return Response(
                {"detail": "An internal server error occurred while retrieving analytics."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )
            
class StoreSettingView(APIView):
    def get_permissions(self):
        if self.request.method == 'GET':
            return [permissions.AllowAny()]
        return [permissions.IsAdminUser()]

    def get(self, request):
        settings_obj = StoreSetting.load()
        serializer = StoreSettingSerializer(settings_obj)
        return Response(serializer.data, status=status.HTTP_200_OK)

    def post(self, request):
        settings_obj = StoreSetting.load()
        serializer = StoreSettingSerializer(settings_obj, data=request.data, partial=True)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data, status=status.HTTP_200_OK)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class BannerListView(generics.ListCreateAPIView):
    """
    GET  /adminpanel/banners/  -> customers: active banners in display order; admins: all banners
    POST /adminpanel/banners/  -> admin: create a banner (multipart so an image can be uploaded)
    """
    serializer_class = BannerSerializer
    pagination_class = None

    def get_permissions(self):
        if self.request.method == 'POST':
            return [permissions.IsAdminUser()]
        return [permissions.AllowAny()]

    def get_queryset(self):
        queryset = Banner.objects.select_related('category', 'category__parent', 'product')
        user = getattr(self.request, 'user', None)
        # When storefront requests is_active=true (or for non-staff customers), show only active banners
        if self.request.query_params.get('is_active') == 'true':
            queryset = queryset.filter(is_active=True)
        elif not (user and user.is_authenticated and user.is_staff):
            queryset = queryset.filter(is_active=True)
        return queryset.order_by('display_order', 'id')


class BannerDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = BannerSerializer
    permission_classes = [permissions.IsAdminUser]
    queryset = Banner.objects.select_related('category', 'category__parent', 'product')


class DeliverySlotListCreateView(generics.ListCreateAPIView):
    """
    GET  /adminpanel/delivery-slots/ -> customers: active slots; admin (or ?all=true): all slots
    POST /adminpanel/delivery-slots/ -> admin: create slot
    """
    serializer_class = DeliverySlotSerializer
    pagination_class = None

    def get_permissions(self):
        if self.request.method == 'POST':
            return [permissions.IsAdminUser()]
        return [permissions.AllowAny()]

    def get_queryset(self):
        qs = DeliverySlot.objects.all().order_by('display_order', 'id')
        user = getattr(self.request, 'user', None)
        include_all = (
            self.request.query_params.get('all') == 'true'
            and bool(user and user.is_authenticated and user.is_staff)
        )
        if not include_all:
            qs = qs.filter(is_active=True)
        return qs


class DeliverySlotDetailView(generics.RetrieveUpdateDestroyAPIView):
    """
    GET, PUT, PATCH, DELETE /adminpanel/delivery-slots/<id>/ -> admin only
    """
    serializer_class = DeliverySlotSerializer
    permission_classes = [permissions.IsAdminUser]
    queryset = DeliverySlot.objects.all()


def _parse_since_param(raw_val):
    if not raw_val:
        return None
    raw_val = str(raw_val).strip()
    # If '+' in timezone offset was decoded into a space by URL parser
    if ' ' in raw_val and not raw_val.endswith(' '):
        parts = raw_val.rsplit(' ', 1)
        if len(parts) == 2 and parts[1].replace(':', '').isdigit():
            raw_val = f"{parts[0]}+{parts[1]}"
    dt = parse_datetime(raw_val)
    if dt and timezone.is_naive(dt):
        dt = timezone.make_aware(dt, timezone.utc)
    return dt


class AdminMenuBadgesView(APIView):
    """
    Supplies real-time alert/badge counters for Admin navigation menu items:
    - Orders (newly placed)
    - Support (tickets raised)
    - Customers (new registrations)
    - Reviews (new reviews submitted / pending)

    Supports timestamp queries (?orders_since=..., ?tickets_since=..., ?customers_since=..., ?reviews_since=...)
    to count new items created since the admin last opened each respective page.
    """
    permission_classes = [IsAdminUser]

    def get(self, request):
        now = timezone.now()

        # 1. Orders
        orders_dt = _parse_since_param(request.query_params.get('orders_since'))
        if orders_dt:
            orders_count = Order.objects.filter(created_at__gt=orders_dt).count()
        else:
            orders_count = Order.objects.filter(status='PLACED').count()

        # 2. Support Tickets
        tickets_dt = _parse_since_param(request.query_params.get('tickets_since'))
        if tickets_dt:
            tickets_count = SupportTicket.objects.filter(created_at__gt=tickets_dt).count()
        else:
            tickets_count = SupportTicket.objects.filter(status='OPEN').count()

        # 3. Customers
        customers_dt = _parse_since_param(request.query_params.get('customers_since'))
        if customers_dt:
            customers_count = User.objects.filter(is_staff=False, date_joined__gt=customers_dt).count()
        else:
            customers_count = User.objects.filter(
                is_staff=False,
                date_joined__gte=now - timedelta(days=1)
            ).count()

        # 4. Reviews
        reviews_dt = _parse_since_param(request.query_params.get('reviews_since'))
        if reviews_dt:
            reviews_count = Review.objects.filter(is_deleted=False, created_at__gt=reviews_dt).count()
        else:
            reviews_count = Review.objects.filter(is_approved=False, is_deleted=False).count()

        return Response({
            'orders': orders_count,
            'support': tickets_count,
            'customers': customers_count,
            'reviews': reviews_count,
            'server_time': now.isoformat(),
        }, status=status.HTTP_200_OK)
