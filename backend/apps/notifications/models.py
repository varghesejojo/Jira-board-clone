import uuid
from django.db import models
from django.conf import settings
from apps.common.models import BaseUUIDModel

class Notification(BaseUUIDModel):
    """
    In-app user notification entity.
    Dispatched on task assignment, @mentions, status transitions, and sprint actions.
    """
    class NotificationType(models.TextChoices):
        ISSUE_ASSIGNED = 'ISSUE_ASSIGNED', 'Issue Assigned'
        ISSUE_MENTIONED = 'ISSUE_MENTIONED', 'Issue Mentioned'
        ISSUE_STATUS_CHANGED = 'ISSUE_STATUS_CHANGED', 'Issue Status Changed'
        ISSUE_COMMENTED = 'ISSUE_COMMENTED', 'Issue Commented'
        SPRINT_STARTED = 'SPRINT_STARTED', 'Sprint Started'
        GENERAL = 'GENERAL', 'General Notification'

    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='notifications'
    )
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='actor_notifications'
    )
    organization = models.ForeignKey(
        'organizations.Organization',
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='notifications'
    )
    notification_type = models.CharField(
        max_length=40,
        choices=NotificationType.choices,
        default=NotificationType.GENERAL
    )
    title = models.CharField(max_length=255)
    message = models.TextField()
    target_issue = models.ForeignKey(
        'issues.Issue',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='notifications'
    )
    target_project = models.ForeignKey(
        'projects.Project',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='notifications'
    )
    is_read = models.BooleanField(default=False, db_index=True)
    read_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'notifications'
        verbose_name = 'Notification'
        verbose_name_plural = 'Notifications'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['recipient', 'is_read', '-created_at']),
            models.Index(fields=['recipient', '-created_at']),
        ]

    def __str__(self):
        return f"{self.notification_type} -> {self.recipient.email}: {self.title}"
