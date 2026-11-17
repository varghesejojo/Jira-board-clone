import uuid
from django.db import models
from django.conf import settings
from apps.common.models import TenantScopedModel, BaseUUIDModel

class Sprint(TenantScopedModel):
    """
    Scrum Sprint entity for iterative project planning.
    Tracks goals, duration, dates, and lifecycle states (PLANNING, ACTIVE, COMPLETED).
    """
    class Status(models.TextChoices):
        PLANNING = 'PLANNING', 'Planning'
        ACTIVE = 'ACTIVE', 'Active'
        COMPLETED = 'COMPLETED', 'Completed'

    project = models.ForeignKey(
        'projects.Project',
        on_delete=models.CASCADE,
        related_name='sprints'
    )
    name = models.CharField(max_length=100)
    goal = models.TextField(blank=True, default='')
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PLANNING
    )
    start_date = models.DateTimeField(null=True, blank=True)
    end_date = models.DateTimeField(null=True, blank=True)
    sequence = models.PositiveIntegerField(default=1)

    class Meta:
        db_table = 'sprints'
        verbose_name = 'Sprint'
        verbose_name_plural = 'Sprints'
        ordering = ['sequence', '-created_at']
        indexes = [
            models.Index(fields=['organization', 'project', 'status']),
            models.Index(fields=['project', 'sequence']),
        ]

    def __str__(self):
        return f"{self.name} ({self.project.key}) [{self.status}]"
