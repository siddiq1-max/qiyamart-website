from django.urls import path
from .views import (
    OrderCreateListView,
    CheckoutQuoteView,
    OrderDetailView,
    CustomerOrderCancelView,
    AdminOrderListView,
    AdminOrderStatusUpdateView,
    AdminOfflineOrderCreateView,
    DeliveryOrderListView,
    DeliveryClaimOrderView,
    DeliveryStatusUpdateView,
    DeliveryVerifyOTPView,
)

urlpatterns = [
    # Customer
    path('', OrderCreateListView.as_view(), name='order-list-create'),
    path('checkout-quote/', CheckoutQuoteView.as_view(), name='checkout-quote'),
    path('<uuid:pk>/', OrderDetailView.as_view(), name='order-detail'),
    path('<uuid:pk>/cancel/', CustomerOrderCancelView.as_view(), name='order-cancel'),

    # Admin
    path('admin/', AdminOrderListView.as_view(), name='admin-order-list'),
    path('admin/offline-create/', AdminOfflineOrderCreateView.as_view(), name='admin-offline-order-create'),
    path('admin/<uuid:pk>/', AdminOrderStatusUpdateView.as_view(), name='admin-order-update'),

    # Delivery agent
    path('delivery/', DeliveryOrderListView.as_view(), name='delivery-order-list'),
    path('delivery/<uuid:pk>/claim/', DeliveryClaimOrderView.as_view(), name='delivery-claim'),
    path('delivery/<uuid:pk>/status/', DeliveryStatusUpdateView.as_view(), name='delivery-status'),
    path('delivery/<uuid:pk>/verify-otp/', DeliveryVerifyOTPView.as_view(), name='delivery-verify-otp'),
]
