import logging
from urllib.parse import parse_qs
from channels.db import database_sync_to_async
from django.contrib.auth import get_user_model
from django.contrib.auth.models import AnonymousUser
from rest_framework_simplejwt.tokens import AccessToken

User = get_user_model()
logger = logging.getLogger(__name__)

@database_sync_to_async
def get_user_from_jwt(token_key):
    try:
        access_token = AccessToken(token_key)
        user_id = access_token['user_id']
        return User.objects.get(id=user_id)
    except Exception:
        return AnonymousUser()

class JWTAuthMiddleware:
    def __init__(self, inner):
        self.inner = inner

    async def __call__(self, scope, receive, send):
        query_string = scope.get("query_string", b"").decode("utf-8")
        query_params = parse_qs(query_string)
        token = query_params.get("token", [None])[0]

        if token:
            scope["user"] = await get_user_from_jwt(token)
        else:
            scope["user"] = AnonymousUser()

        try:
            return await self.inner(scope, receive, send)
        except Exception as exc:  # noqa: BLE001
            # Most often: the channel layer (Redis) cannot be reached. Refuse this connection with one
            # log line instead of a long traceback; the app keeps working and the browser retries later.
            logger.warning('WebSocket connection refused: %s: %s (is Redis reachable? For local use set '
                           'USE_INMEMORY_CHANNEL_LAYER=True in backend/.env)', type(exc).__name__, exc)
            try:
                await send({'type': 'websocket.close', 'code': 1011})
            except Exception:  # noqa: BLE001
                pass