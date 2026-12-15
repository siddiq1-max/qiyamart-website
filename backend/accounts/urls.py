from django.urls import path, include
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenRefreshView
from .views import (
    SendOTPView, VerifyOTPView, RegisterView, 
    AdminCustomerListView, AdminCustomerDetailView, AddressViewSet, 
    AdminDashboardStatsView, UserProfileView
)

router = DefaultRouter()
router.register(r'addresses', AddressViewSet, basename='address')

urlpatterns = [
    path('', include(router.urls)),
    path('auth/register/', RegisterView.as_view(), name='register'),
    path('auth/send-otp/', SendOTPView.as_view(), name='send-otp'),
    path('auth/verify-otp/', VerifyOTPView.as_view(), name='verify-otp'),
    path('auth/token/refresh/', TokenRefreshView.as_view(), name='token-refresh'),
    path('auth/profile/', UserProfileView.as_view(), name='user-profile'),
    path('admin-customers/', AdminCustomerListView.as_view(), name='admin-customer-list'),
    path('admin-customers/<uuid:pk>/', AdminCustomerDetailView.as_view(), name='admin-customer-detail'),
    path('admin-dashboard-stats/', AdminDashboardStatsView.as_view(), name='admin-dashboard-stats'),
]