import json
from channels.generic.websocket import AsyncWebsocketConsumer

class NotificationConsumer(AsyncWebsocketConsumer):
    async def connect(self):
        self.user = self.scope.get("user")
        
        # Check if authenticated
        if not self.user or not self.user.is_authenticated:
            await self.close(code=4001)
            return

        # 1. Personal Channel Group for this User
        self.user_group_name = f"user_{self.user.id}"
        await self.channel_layer.group_add(self.user_group_name, self.channel_name)

        # 2. Add to Admin group if staff/admin
        if getattr(self.user, 'is_staff', False) or getattr(self.user, 'role', '') == 'ADMIN':
            await self.channel_layer.group_add("admin_broadcast", self.channel_name)

        # 3. Add to Delivery group if delivery agent
        if getattr(self.user, 'role', '') == 'DELIVERY':
            await self.channel_layer.group_add("delivery_broadcast", self.channel_name)

        await self.accept()

    async def disconnect(self, close_code):
        if hasattr(self, 'user_group_name'):
            await self.channel_layer.group_discard(self.user_group_name, self.channel_name)
        
        if getattr(self, 'user', None) and self.user.is_authenticated:
            if getattr(self.user, 'is_staff', False) or getattr(self.user, 'role', '') == 'ADMIN':
                await self.channel_layer.group_discard("admin_broadcast", self.channel_name)
            if getattr(self.user, 'role', '') == 'DELIVERY':
                await self.channel_layer.group_discard("delivery_broadcast", self.channel_name)

    async def receive(self, text_data):
        # Handle ping/pong or client messages if needed
        pass

    # Generic Handler for sending notifications from services.py
    async def send_notification(self, event):
        await self.send(text_data=json.dumps(event["content"]))