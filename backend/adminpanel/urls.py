from django.urls import path
from .views import (
    DashboardAnalyticsView,
    StoreSettingView,
    BannerListView,
    BannerDetailView,
    DeliverySlotListCreateView,
    DeliverySlotDetailView,
    AdminMenuBadgesView,
)

urlpatterns = [
    path('analytics/', DashboardAnalyticsView.as_view(), name='dashboard-analytics'),
    path('settings/', StoreSettingView.as_view(), name='store-settings'),
    path('banners/', BannerListView.as_view(), name='banner-list'),
    path('banners/<int:pk>/', BannerDetailView.as_view(), name='banner-detail'),
    path('delivery-slots/', DeliverySlotListCreateView.as_view(), name='delivery-slot-list-create'),
    path('delivery-slots/<int:pk>/', DeliverySlotDetailView.as_view(), name='delivery-slot-detail'),
    path('menu-badges/', AdminMenuBadgesView.as_view(), name='admin-menu-badges'),
]
