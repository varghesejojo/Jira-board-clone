import uuid
from django.db import models
from django.conf import settings
from apps.common.models import TenantScopedModel, BaseUUIDModel

class Issue(TenantScopedModel):
    """
    Core issue tracking entity.
    Represents Epics, Stories, Tasks, Bugs, and Sub-tasks with atomic keys (WEB-1).
    """
    class IssueType(models.TextChoices):
        EPIC = 'EPIC', 'Epic'
        STORY = 'STORY', 'Story'
        TASK = 'TASK', 'Task'
        BUG = 'BUG', 'Bug'
        SUBTASK = 'SUBTASK', 'Sub-task'

    class Priority(models.TextChoices):
        HIGHEST = 'HIGHEST', 'Highest'
        HIGH = 'HIGH', 'High'
        MEDIUM = 'MEDIUM', 'Medium'
        LOW = 'LOW', 'Low'
        LOWEST = 'LOWEST', 'Lowest'

    project = models.ForeignKey(
        'projects.Project',
        on_delete=models.CASCADE,
        related_name='issues'
    )
    key = models.CharField(max_length=20, db_index=True)
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True, default='')
    issue_type = models.CharField(
        max_length=20,
        choices=IssueType.choices,
        default=IssueType.TASK
    )
    status = models.ForeignKey(
        'workflows.WorkflowStatus',
        on_delete=models.PROTECT,
        related_name='issues'
    )
    priority = models.CharField(
        max_length=20,
        choices=Priority.choices,
        default=Priority.MEDIUM
    )
    assignee = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='assigned_issues'
    )
    reporter = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='reported_issues'
    )
    parent = models.ForeignKey(
        'self',
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='subtasks'
    )
    epic = models.ForeignKey(
        'self',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='epic_issues'
    )
    sprint = models.ForeignKey(
        'sprints.Sprint',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='issues'
    )
    story_points = models.FloatField(null=True, blank=True)
    estimated_minutes = models.PositiveIntegerField(null=True, blank=True)
    logged_minutes = models.PositiveIntegerField(default=0)
    start_date = models.DateField(null=True, blank=True)
    due_date = models.DateField(null=True, blank=True)
    color = models.CharField(max_length=30, blank=True, default='')
    labels = models.JSONField(default=list, blank=True)
    order_index = models.FloatField(default=65535.0, db_index=True)

    class Meta:
        db_table = 'issues'
        verbose_name = 'Issue'
        verbose_name_plural = 'Issues'
        ordering = ['order_index', '-created_at']
        unique_together = ('project', 'key')
        indexes = [
            models.Index(fields=['organization', 'project', 'key']),
            models.Index(fields=['project', 'status', 'order_index']),
            models.Index(fields=['project', 'issue_type']),
            models.Index(fields=['assignee', 'status']),
        ]

    def __str__(self):
        return f"{self.key}: {self.title}"


class IssueComment(BaseUUIDModel):
    """
    Threaded issue discussion comments with @user mentions.
    """
    issue = models.ForeignKey(
        Issue,
        on_delete=models.CASCADE,
        related_name='comments'
    )
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='issue_comments'
    )
    content = models.TextField()
    mentions = models.JSONField(default=list, blank=True)

    class Meta:
        db_table = 'issue_comments'
        ordering = ['created_at']

    def __str__(self):
        return f"Comment by {self.author.email} on {self.issue.key}"


class IssueAttachment(BaseUUIDModel):
    """
    File attachments uploaded to an issue.
    """
    issue = models.ForeignKey(
        Issue,
        on_delete=models.CASCADE,
        related_name='attachments'
    )
    uploader = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='uploaded_attachments'
    )
    file = models.FileField(upload_to='attachments/%Y/%m/%d/')
    file_name = models.CharField(max_length=255)
    file_size = models.PositiveIntegerField()
    mime_type = models.CharField(max_length=100, blank=True, default='')

    class Meta:
        db_table = 'issue_attachments'
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.file_name} ({self.issue.key})"


class IssueWorklog(BaseUUIDModel):
    """
    Logged time and effort tracking on an issue.
    """
    issue = models.ForeignKey(
        Issue,
        on_delete=models.CASCADE,
        related_name='worklogs'
    )
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='worklogs'
    )
    time_spent_minutes = models.PositiveIntegerField()
    description = models.TextField(blank=True, default='')
    started_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'issue_worklogs'
        ordering = ['-started_at']

    def __str__(self):
        return f"{self.time_spent_minutes}m on {self.issue.key} by {self.author.email}"


class IssueHistory(BaseUUIDModel):
    """
    Audit log tracking all mutations and status changes on an issue.
    """
    issue = models.ForeignKey(
        Issue,
        on_delete=models.CASCADE,
        related_name='history'
    )
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='issue_audit_logs'
    )
    field_name = models.CharField(max_length=100)
    old_value = models.TextField(null=True, blank=True)
    new_value = models.TextField(null=True, blank=True)

    class Meta:
        db_table = 'issue_history'
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.issue.key} {self.field_name}: '{self.old_value}' -> '{self.new_value}'"


class IssueLink(BaseUUIDModel):
    """
    Relationships between issues (blocks, duplicates, relates).
    """
    class LinkType(models.TextChoices):
        BLOCKS = 'BLOCKS', 'Blocks'
        IS_BLOCKED_BY = 'IS_BLOCKED_BY', 'Is Blocked By'
        RELATES_TO = 'RELATES_TO', 'Relates To'
        DUPLICATES = 'DUPLICATES', 'Duplicates'
        IS_DUPLICATED_BY = 'IS_DUPLICATED_BY', 'Is Duplicated By'

    source_issue = models.ForeignKey(
        Issue,
        on_delete=models.CASCADE,
        related_name='source_links'
    )
    target_issue = models.ForeignKey(
        Issue,
        on_delete=models.CASCADE,
        related_name='target_links'
    )
    link_type = models.CharField(
        max_length=30,
        choices=LinkType.choices,
        default=LinkType.RELATES_TO
    )

    class Meta:
        db_table = 'issue_links'
        unique_together = ('source_issue', 'target_issue', 'link_type')

    def __str__(self):
        return f"{self.source_issue.key} {self.link_type} {self.target_issue.key}"
