import uuid
from django.db import models
from django.conf import settings
from apps.common.models import TenantScopedModel, BaseUUIDModel

class Team(TenantScopedModel):
    """
    Team model scoped within an Organization.
    Groups members together across projects.
    """
    name = models.CharField(max_length=150)
    description = models.TextField(blank=True, default='')
    lead = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='led_teams'
    )

    class Meta:
        db_table = 'teams'
        verbose_name = 'Team'
        verbose_name_plural = 'Teams'
        ordering = ['name']
        unique_together = ('organization', 'name')
        indexes = [
            models.Index(fields=['organization', 'name']),
        ]

    def __str__(self):
        return f"{self.name} ({self.organization.name})"


class TeamMembership(BaseUUIDModel):
    """
    Associates users with a Team.
    """
    class Role(models.TextChoices):
        LEAD = 'LEAD', 'Team Lead'
        MEMBER = 'MEMBER', 'Member'

    team = models.ForeignKey(
        Team,
        on_delete=models.CASCADE,
        related_name='memberships'
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='team_memberships'
    )
    role = models.CharField(
        max_length=20,
        choices=Role.choices,
        default=Role.MEMBER
    )

    class Meta:
        db_table = 'team_memberships'
        unique_together = ('team', 'user')
        indexes = [
            models.Index(fields=['team', 'user']),
        ]

    def __str__(self):
        return f"{self.user.email} - {self.team.name} ({self.role})"
