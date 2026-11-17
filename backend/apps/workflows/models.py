import uuid
from django.db import models
from apps.common.models import TenantScopedModel, BaseUUIDModel

class WorkflowStatus(TenantScopedModel):
    """
    Configurable workflow status for issues across Kanban/Scrum boards.
    """
    class Category(models.TextChoices):
        TODO = 'TODO', 'To Do'
        IN_PROGRESS = 'IN_PROGRESS', 'In Progress'
        DONE = 'DONE', 'Done'

    project = models.ForeignKey(
        'projects.Project',
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='workflow_statuses'
    )
    name = models.CharField(max_length=60)
    category = models.CharField(
        max_length=20,
        choices=Category.choices,
        default=Category.TODO
    )
    color = models.CharField(max_length=20, default='#42526E')
    order_index = models.PositiveIntegerField(default=0)
    is_default = models.BooleanField(default=False)

    class Meta:
        db_table = 'workflow_statuses'
        verbose_name = 'Workflow Status'
        verbose_name_plural = 'Workflow Statuses'
        ordering = ['order_index', 'name']
        indexes = [
            models.Index(fields=['organization', 'project', 'order_index']),
        ]

    def __str__(self):
        proj_str = f" ({self.project.key})" if self.project else ""
        return f"{self.name}{proj_str} [{self.category}]"


class Board(TenantScopedModel):
    """
    Kanban or Scrum board associated with a project.
    Can have multiple boards per project with distinct column layouts.
    """
    class BoardType(models.TextChoices):
        KANBAN = 'KANBAN', 'Kanban'
        SCRUM = 'SCRUM', 'Scrum'

    project = models.ForeignKey(
        'projects.Project',
        on_delete=models.CASCADE,
        related_name='boards'
    )
    name = models.CharField(max_length=100)
    board_type = models.CharField(
        max_length=20,
        choices=BoardType.choices,
        default=BoardType.KANBAN
    )
    config = models.JSONField(default=dict, blank=True)
    is_default = models.BooleanField(default=True)

    class Meta:
        db_table = 'boards'
        verbose_name = 'Board'
        verbose_name_plural = 'Boards'
        ordering = ['-is_default', 'name']
        indexes = [
            models.Index(fields=['organization', 'project', 'board_type']),
        ]

    def __str__(self):
        return f"{self.name} ({self.project.key}) [{self.board_type}]"


class BoardColumn(BaseUUIDModel):
    """
    Columns belonging to a Board, linked to a specific WorkflowStatus.
    Includes configurable WIP limits for Kanban flow control.
    """
    board = models.ForeignKey(
        Board,
        on_delete=models.CASCADE,
        related_name='columns'
    )
    name = models.CharField(max_length=60)
    status = models.ForeignKey(
        WorkflowStatus,
        on_delete=models.CASCADE,
        related_name='board_columns'
    )
    order_index = models.PositiveIntegerField(default=0)
    wip_limit = models.PositiveIntegerField(null=True, blank=True)

    class Meta:
        db_table = 'board_columns'
        verbose_name = 'Board Column'
        verbose_name_plural = 'Board Columns'
        ordering = ['order_index']
        indexes = [
            models.Index(fields=['board', 'order_index']),
        ]

    def __str__(self):
        return f"{self.name} on {self.board.name} (WIP: {self.wip_limit or 'None'})"
