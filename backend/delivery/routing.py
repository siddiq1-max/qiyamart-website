from django.urls import re_path
from . import consumers

websocket_urlpatterns = [
    re_path(r'ws/track/order/(?P<order_id>[^/]+)/$', consumers.OrderTrackingConsumer.as_asgi()),
]