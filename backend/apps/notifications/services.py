import logging
import sys
from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.utils import timezone
from .models import Notification

logger = logging.getLogger(__name__)

def broadcast_realtime_event(group_name: str, event_type: str, data: dict):
    """
    Safely dispatches real-time WebSocket events to a Django Channels group.
    """
    # In test environments or when offline, bypass event loop dispatch to prevent blocking
    if 'test' in sys.argv:
        return

    try:
        channel_layer = get_channel_layer()
        if channel_layer:
            async_to_sync(channel_layer.group_send)(
                group_name,
                {
                    'type': 'realtime.broadcast',
                    'event': event_type,
                    'data': data,
                }
            )
    except Exception as e:
        logger.warning(f"Failed to dispatch WebSocket event to {group_name}: {e}")


def create_notification(
    recipient,
    title: str,
    message: str,
    actor=None,
    notification_type: str = Notification.NotificationType.GENERAL,
    target_issue=None,
    target_project=None,
    organization=None
):
    """
    Creates an in-app notification and immediately broadcasts it to the recipient's live WebSocket channel.
    """
    # Prevent self-notifications
    if actor and recipient and actor.id == recipient.id:
        return None

    org = organization
    if not org and target_issue:
        org = target_issue.organization
    elif not org and target_project:
        org = target_project.organization

    notification = Notification.objects.create(
        recipient=recipient,
        actor=actor,
        organization=org,
        notification_type=notification_type,
        title=title,
        message=message,
        target_issue=target_issue,
        target_project=target_project
    )

    # Broadcast to live user session
    user_group = f"user_{recipient.id}"
    broadcast_realtime_event(
        group_name=user_group,
        event_type='notification_created',
        data={
            'id': str(notification.id),
            'title': notification.title,
            'message': notification.message,
            'notification_type': notification.notification_type,
            'target_issue_id': str(target_issue.id) if target_issue else None,
            'target_issue_key': target_issue.key if target_issue else None,
            'actor_name': f"{actor.first_name} {actor.last_name}".strip() or actor.username if actor else 'System',
            'created_at': notification.created_at.isoformat(),
        }
    )

    return notification


def notify_issue_assigned(issue, actor):
    """Notifies assignee when an issue is assigned to them."""
    if issue.assignee:
        actor_name = f"{actor.first_name} {actor.last_name}".strip() or actor.username
        create_notification(
            recipient=issue.assignee,
            actor=actor,
            notification_type=Notification.NotificationType.ISSUE_ASSIGNED,
            title=f"Assigned to {issue.key}",
            message=f"{actor_name} assigned you to {issue.key}: {issue.title}",
            target_issue=issue,
            target_project=issue.project
        )


def notify_status_changed(issue, actor, old_status_name, new_status_name):
    """Notifies issue reporter or assignee when status changes."""
    actor_name = f"{actor.first_name} {actor.last_name}".strip() or actor.username
    recipients = set()
    if issue.assignee and issue.assignee != actor:
        recipients.add(issue.assignee)
    if issue.reporter and issue.reporter != actor:
        recipients.add(issue.reporter)

    for r in recipients:
        create_notification(
            recipient=r,
            actor=actor,
            notification_type=Notification.NotificationType.ISSUE_STATUS_CHANGED,
            title=f"{issue.key} status updated",
            message=f"{actor_name} moved {issue.key} to {new_status_name}",
            target_issue=issue,
            target_project=issue.project
        )


def notify_mentions(issue, actor, mentioned_users):
    """Notifies users when they are @mentioned in an issue comment."""
    actor_name = f"{actor.first_name} {actor.last_name}".strip() or actor.username
    for user in mentioned_users:
        create_notification(
            recipient=user,
            actor=actor,
            notification_type=Notification.NotificationType.ISSUE_MENTIONED,
            title=f"Mentioned in {issue.key}",
            message=f"{actor_name} mentioned you in a comment on {issue.key}",
            target_issue=issue,
            target_project=issue.project
        )
