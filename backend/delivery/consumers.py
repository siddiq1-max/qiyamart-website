
import json

from channels.generic.websocket import AsyncWebsocketConsumer
from channels.db import database_sync_to_async
from django.db.models import Q
from django.core.exceptions import ValidationError

from orders.models import Order


class OrderTrackingConsumer(AsyncWebsocketConsumer):

    async def connect(self):
        self.order_id = self.scope['url_route']['kwargs']['order_id']
        self.order_group_name = f'order_track_{self.order_id}'
        self.joined_group = False

        user = self.scope.get('user')

        # Reject unauthenticated connections.
        if not user or not user.is_authenticated:
            await self.close(code=4401)
            return

        # Verify that this user owns the order or is its assigned agent.
        allowed = await self.can_access_order(user.id, self.order_id)

        if not allowed:
            await self.close(code=4403)
            return

        try:
            await self.channel_layer.group_add(
                self.order_group_name,
                self.channel_name
            )
            self.joined_group = True
            await self.accept()

        except Exception:
            await self.close(code=1011)

    @database_sync_to_async
    def can_access_order(self, user_id, order_id):
        try:
            return Order.objects.filter(
                Q(user_id=user_id) |
                Q(delivery_details__agent__user_id=user_id),
                pk=order_id
            ).exists()

        except (ValueError, ValidationError):
            return False

    async def disconnect(self, close_code):
        if getattr(self, 'joined_group', False):
            await self.channel_layer.group_discard(
                self.order_group_name,
                self.channel_name
            )

    async def delivery_location_update(self, event):
        await self.send(text_data=json.dumps({
            'status': event.get('status'),
            'latitude': event.get('latitude'),
            'longitude': event.get('longitude'),
            'eta': event.get('eta')
        }))
