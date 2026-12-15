from django.urls import path
from .views import (
    DeliveryRegisterView,
    DeliveryProfileView,
    DeliveryOrderListView,
    ClaimDeliveryOrderView,
    UpdateDeliveryStatusView,
    ClaimOrderView,
    OutForDeliveryView,
    VerifyOtpAndDeliverView,
    AdminDeliveryApplicantsView,
    AdminApproveDeliveryAgentView,
)

urlpatterns = [
    # Agent Profile & Available Orders
    path('register/', DeliveryRegisterView.as_view(), name='delivery-register'),
    path('profile/', DeliveryProfileView.as_view(), name='delivery-profile'),
    path('orders/', DeliveryOrderListView.as_view(), name='delivery-orders-list'),

    # Order Delivery Status Operations (Base path: /api/v1/delivery/)
    path('<uuid:pk>/claim-order/', ClaimOrderView.as_view(), name='delivery-claim-packing'),
    path('<uuid:pk>/out-for-delivery/', OutForDeliveryView.as_view(), name='delivery-out-for-delivery'),
    path('<uuid:pk>/verify-otp/', VerifyOtpAndDeliverView.as_view(), name='delivery-verify-otp'),
    
    # Legacy Status Endpoints
    path('<uuid:order_id>/claim/', ClaimDeliveryOrderView.as_view(), name='delivery-claim-order'),
    path('<uuid:order_id>/update-status/', UpdateDeliveryStatusView.as_view(), name='delivery-update-status'),

    # Admin applicant management
    path('admin/applicants/', AdminDeliveryApplicantsView.as_view(), name='delivery-applicants'),
    path('admin/applicants/<int:agent_id>/approve/', AdminApproveDeliveryAgentView.as_view(), name='delivery-approve'),
]