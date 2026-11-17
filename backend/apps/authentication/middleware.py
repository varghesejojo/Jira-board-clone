from urllib.parse import parse_qs
from channels.db import database_sync_to_async
from django.contrib.auth import get_user_model
from django.contrib.auth.models import AnonymousUser
from rest_framework_simplejwt.tokens import AccessToken

User = get_user_model()

def get_user_from_token_sync(token_string):
    try:
        access_token = AccessToken(token_string)
        user_id = access_token.get('user_id')
        if user_id:
            return User.objects.get(id=user_id)
    except Exception:
        pass
    return AnonymousUser()


@database_sync_to_async
def get_user_from_token(token_string):
    return get_user_from_token_sync(token_string)


class JWTAuthMiddleware:
    """
    Custom ASGI middleware to authenticate WebSocket connections via SimpleJWT access tokens.
    Extracts 'token' from WebSocket query parameters: ws://localhost:8000/ws/realtime/?token=<JWT>
    """
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        query_string = scope.get('query_string', b'').decode('utf-8')
        query_params = parse_qs(query_string)
        token_list = query_params.get('token')

        if token_list:
            token = token_list[0]
            scope['user'] = await get_user_from_token(token)
        elif 'user' not in scope or not scope['user'].is_authenticated:
            scope['user'] = AnonymousUser()

        return await self.app(scope, receive, send)
