import uuid
from django.db import models
from django.conf import settings
from apps.common.models import TenantScopedModel, BaseUUIDModel

class Project(TenantScopedModel):
    """
    Project model scoped within an Organization.
    Maintains project type, lead, dates, and atomic issue counter.
    """
    class ProjectType(models.TextChoices):
        SCRUM = 'SCRUM', 'Scrum'
        KANBAN = 'KANBAN', 'Kanban'
        GENERAL = 'GENERAL', 'General Project'

    class Priority(models.TextChoices):
        HIGHEST = 'HIGHEST', 'Highest'
        HIGH = 'HIGH', 'High'
        MEDIUM = 'MEDIUM', 'Medium'
        LOW = 'LOW', 'Low'
        LOWEST = 'LOWEST', 'Lowest'

    class Status(models.TextChoices):
        ACTIVE = 'ACTIVE', 'Active'
        ARCHIVED = 'ARCHIVED', 'Archived'
        COMPLETED = 'COMPLETED', 'Completed'

    name = models.CharField(max_length=150)
    key = models.CharField(max_length=10, db_index=True)
    project_type = models.CharField(
        max_length=20,
        choices=ProjectType.choices,
        default=ProjectType.SCRUM
    )
    description = models.TextField(blank=True, default='')
    lead = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='led_projects'
    )
    priority = models.CharField(
        max_length=20,
        choices=Priority.choices,
        default=Priority.MEDIUM
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.ACTIVE
    )
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    avatar_url = models.URLField(max_length=500, blank=True, null=True)
    current_issue_sequence = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = 'projects'
        verbose_name = 'Project'
        verbose_name_plural = 'Projects'
        ordering = ['-created_at']
        unique_together = ('organization', 'key')
        indexes = [
            models.Index(fields=['organization', 'key']),
            models.Index(fields=['organization', 'status']),
        ]

    def __str__(self):
        return f"{self.name} ({self.key})"


class ProjectMembership(BaseUUIDModel):
    """
    Associates users with a project and assigns project-level roles.
    """
    class Role(models.TextChoices):
        PROJECT_MANAGER = 'PROJECT_MANAGER', 'Project Manager'
        DEVELOPER = 'DEVELOPER', 'Developer'
        TESTER = 'TESTER', 'Tester'
        VIEWER = 'VIEWER', 'Viewer'

    project = models.ForeignKey(
        Project,
        on_delete=models.CASCADE,
        related_name='memberships'
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='project_memberships'
    )
    role = models.CharField(
        max_length=30,
        choices=Role.choices,
        default=Role.DEVELOPER
    )
    is_starred = models.BooleanField(default=False)

    class Meta:
        db_table = 'project_memberships'
        unique_together = ('project', 'user')
        indexes = [
            models.Index(fields=['project', 'user']),
            models.Index(fields=['project', 'role']),
        ]

    def __str__(self):
        return f"{self.user.email} - {self.project.key} ({self.role})"
