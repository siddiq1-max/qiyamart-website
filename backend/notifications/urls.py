from django.urls import path
from .views import (
    AdminAudienceView, AdminChannelSettingView, AdminNotificationSettingsView, AdminRuleUpdateView,
    AdminSendNotificationView, DeviceTokenView, NotificationListView, NotificationMarkReadView,
    NotificationSummaryView,
)

urlpatterns = [
    path('devices/', DeviceTokenView.as_view(), name='device-token'),
    path('summary/', NotificationSummaryView.as_view(), name='notification-summary'),
    path('mark-read/', NotificationMarkReadView.as_view(), name='notification-mark-read'),
    path('admin/settings/', AdminNotificationSettingsView.as_view(), name='notification-admin-settings'),
    path('admin/channels/', AdminChannelSettingView.as_view(), name='notification-admin-channels'),
    path('admin/rules/<str:key>/', AdminRuleUpdateView.as_view(), name='notification-admin-rule'),
    path('admin/audience/', AdminAudienceView.as_view(), name='notification-admin-audience'),
    path('admin/send/', AdminSendNotificationView.as_view(), name='notification-admin-send'),
    path('', NotificationListView.as_view(), name='notification-list'),
]