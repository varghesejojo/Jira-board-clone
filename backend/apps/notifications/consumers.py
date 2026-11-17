from urllib.parse import parse_qs
from channels.generic.websocket import AsyncJsonWebsocketConsumer

class RealtimeConsumer(AsyncJsonWebsocketConsumer):
    """
    Real-time WebSocket consumer handling live notifications and board updates.
    Routes events to user rooms (user_<uuid>) and project rooms (project_<uuid>).
    """
    async def connect(self):
        user = self.scope.get('user')
        if not user or not user.is_authenticated:
            await self.close(code=4001)
            return

        self.user_group = f"user_{user.id}"
        self.subscribed_groups = [self.user_group]

        # Join personal user notification room
        if self.channel_layer:
            await self.channel_layer.group_add(self.user_group, self.channel_name)

        # Parse query params for project_id or org_id
        query_string = self.scope.get('query_string', b'').decode('utf-8')
        params = parse_qs(query_string)
        project_id = params.get('project_id', [None])[0]
        org_id = params.get('org_id', [None])[0]

        if project_id and self.channel_layer:
            project_group = f"project_{project_id}"
            self.subscribed_groups.append(project_group)
            await self.channel_layer.group_add(project_group, self.channel_name)

        if org_id and self.channel_layer:
            org_group = f"org_{org_id}"
            self.subscribed_groups.append(org_group)
            await self.channel_layer.group_add(org_group, self.channel_name)

        await self.accept()

    async def disconnect(self, close_code):
        if hasattr(self, 'subscribed_groups') and self.channel_layer:
            for group in self.subscribed_groups:
                await self.channel_layer.group_discard(group, self.channel_name)

    async def receive_json(self, content):
        action = content.get('action')
        if action == 'subscribe_project':
            project_id = content.get('project_id')
            if project_id and self.channel_layer:
                group = f"project_{project_id}"
                if group not in self.subscribed_groups:
                    self.subscribed_groups.append(group)
                    await self.channel_layer.group_add(group, self.channel_name)
                    await self.send_json({'event': 'subscribed', 'project_id': project_id})
        elif action == 'ping':
            await self.send_json({'event': 'pong'})

    async def realtime_broadcast(self, event):
        """Dispatches event to the connected WebSocket client."""
        await self.send_json({
            'event': event.get('event'),
            'data': event.get('data', {}),
        })
