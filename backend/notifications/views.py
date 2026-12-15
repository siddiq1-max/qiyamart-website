import os

from django.conf import settings
from rest_framework import generics, status
from rest_framework.permissions import IsAdminUser, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from . import custom, services
from .catalog import AUDIENCE_LABELS
from .models import CustomNotification, DeviceToken, Notification, NotificationChannelSetting, NotificationRule
from .serializers import (
    CustomNotificationSerializer, DeviceTokenSerializer, NotificationRuleSerializer,
    NotificationSerializer, SendNotificationSerializer,
)


class DeviceTokenView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = DeviceTokenSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        token = serializer.validated_data.pop('token')
        DeviceToken.objects.update_or_create(token=token, defaults={'user': request.user, **serializer.validated_data})
        return Response({'detail': 'Device token saved.'}, status=status.HTTP_200_OK)


class NotificationListView(generics.ListAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = NotificationSerializer

    def get_queryset(self):
        return Notification.objects.filter(user=self.request.user).order_by('-created_at')


class NotificationSummaryView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response({
            'unread_count': Notification.objects.filter(user=request.user, is_read=False).count(),
        })


class NotificationMarkReadView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        Notification.objects.filter(user=request.user, is_read=False).update(is_read=True)
        return Response({'detail': 'Notifications marked as read.'}, status=status.HTTP_200_OK)


# =============================================================================================
# Admin: which automatic messages are sent, and custom notifications
# =============================================================================================
def _firebase_configured():
    if settings.FIREBASE_SERVICE_ACCOUNT_JSON:
        return True
    path = settings.FIREBASE_SERVICE_ACCOUNT_PATH
    return bool(path) and os.path.exists(path)


def _channels_payload(channels):
    return {'push_enabled': channels.push_enabled, 'whatsapp_enabled': channels.whatsapp_enabled}


class AdminNotificationSettingsView(APIView):
    """GET /notifications/admin/settings/ -> master switches + one row per automatic message."""
    permission_classes = [IsAdminUser]

    def get(self, request):
        services.ensure_rules()
        rules = NotificationRuleSerializer(NotificationRule.objects.order_by('audience', 'id'), many=True).data
        order = list(AUDIENCE_LABELS)
        groups = [
            {'audience': a, 'label': AUDIENCE_LABELS[a], 'rules': [r for r in rules if r['audience'] == a]}
            for a in order
        ]
        return Response({
            'channels': _channels_payload(NotificationChannelSetting.get_solo()),
            'firebase_configured': _firebase_configured(),
            'whatsapp_configured': bool(settings.WHATSAPP_ACCESS_TOKEN and settings.WHATSAPP_PHONE_NUMBER_ID),
            'groups': groups,
        })


class AdminChannelSettingView(APIView):
    """PATCH /notifications/admin/channels/ {push_enabled?, whatsapp_enabled?}"""
    permission_classes = [IsAdminUser]

    def patch(self, request):
        channels = NotificationChannelSetting.get_solo()
        changed = []
        for field in ('push_enabled', 'whatsapp_enabled'):
            if field in request.data:
                value = request.data[field]
                if not isinstance(value, bool):
                    return Response({field: 'Must be true or false.'}, status=status.HTTP_400_BAD_REQUEST)
                setattr(channels, field, value)
                changed.append(field)
        if changed:
            channels.save()
        return Response(_channels_payload(channels))


class AdminRuleUpdateView(APIView):
    """PATCH /notifications/admin/rules/<key>/ {in_app_enabled?, push_enabled?, whatsapp_enabled?}"""
    permission_classes = [IsAdminUser]

    def patch(self, request, key):
        services.ensure_rules()
        try:
            rule = NotificationRule.objects.get(key=key)
        except NotificationRule.DoesNotExist:
            return Response({'detail': 'Unknown notification.'}, status=status.HTTP_404_NOT_FOUND)
        serializer = NotificationRuleSerializer(rule, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class AdminAudienceView(APIView):
    """
    GET /notifications/admin/audience/            -> how many customers / devices a send to everyone reaches
    GET /notifications/admin/audience/?phones=..  -> which of those numbers belong to customers
    """
    permission_classes = [IsAdminUser]

    def get(self, request):
        phones_raw = request.query_params.get('phones')
        if phones_raw is not None:
            phones = custom.parse_phones(phones_raw)[:custom.MAX_SELECTED_PHONES]
            users, unmatched = custom.find_selected_customers(phones)
            with_devices = DeviceToken.objects.filter(user__in=[u.id for u in users]).values('user').distinct().count()
            return Response({'matched': len(users), 'with_devices': with_devices, 'unmatched_phones': unmatched})
        return Response(custom.audience_counts())


class AdminSendNotificationView(generics.ListAPIView):
    """
    POST /notifications/admin/send/    send a custom notification
    GET  /notifications/admin/send/    history of notifications sent so far (latest 50)
    """
    permission_classes = [IsAdminUser]
    serializer_class = CustomNotificationSerializer
    pagination_class = None

    def get_queryset(self):
        return CustomNotification.objects.select_related('created_by').order_by('-created_at')[:50]

    def post(self, request):
        serializer = SendNotificationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        phones = custom.parse_phones(data['phones']) if data['audience'] == CustomNotification.AUDIENCE_SELECTED else []
        if len(phones) > custom.MAX_SELECTED_PHONES:
            return Response({'phones': f'Enter at most {custom.MAX_SELECTED_PHONES} phone numbers.'}, status=status.HTTP_400_BAD_REQUEST)

        if data['audience'] == CustomNotification.AUDIENCE_SELECTED:
            users, _ = custom.find_selected_customers(phones)
            if not users:
                return Response({'phones': 'None of these numbers belong to a customer.'}, status=status.HTTP_400_BAD_REQUEST)
        elif data['audience'] == CustomNotification.AUDIENCE_ALL and custom.audience_counts()['customers'] == 0:
            return Response({'detail': 'There are no customers to send to yet.'}, status=status.HTTP_400_BAD_REQUEST)

        record, details = custom.send_custom_notification(
            request.user, data['title'], data['message'], audience=data['audience'], phones=phones,
            link_type=data['link_type'], category=data['category'], product=data['product'],
            link_value=data['link_value'], send_push=data['send_push'],
        )
        return Response({**CustomNotificationSerializer(record).data, **details}, status=status.HTTP_201_CREATED)