import uuid
from datetime import timedelta
from django.db import models
from django.conf import settings
from django.utils import timezone
from apps.common.models import BaseUUIDModel

class Organization(BaseUUIDModel):
    """
    Multi-tenant boundary. All projects, teams, issues, and memberships
    are scoped within an Organization.
    """
    class SubscriptionTier(models.TextChoices):
        FREE = 'FREE', 'Free'
        STANDARD = 'STANDARD', 'Standard'
        PREMIUM = 'PREMIUM', 'Premium'
        ENTERPRISE = 'ENTERPRISE', 'Enterprise'

    name = models.CharField(max_length=150)
    slug = models.SlugField(max_length=160, unique=True, db_index=True)
    description = models.TextField(blank=True, default='')
    logo = models.ImageField(upload_to='org_logos/', null=True, blank=True)
    logo_url = models.URLField(max_length=500, blank=True, null=True)
    website = models.URLField(blank=True, null=True)
    billing_email = models.EmailField(blank=True, null=True)
    subscription_tier = models.CharField(
        max_length=30,
        choices=SubscriptionTier.choices,
        default=SubscriptionTier.FREE
    )
    is_active = models.BooleanField(default=True)
    settings = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table = 'organizations'
        verbose_name = 'Organization'
        verbose_name_plural = 'Organizations'
        ordering = ['name']

    def __str__(self):
        return self.name


class OrganizationMembership(BaseUUIDModel):
    """
    Links users to organizations with specific tenant-level roles.
    """
    class OrgRole(models.TextChoices):
        SUPER_ADMIN = 'SUPER_ADMIN', 'Super Admin'
        ORG_ADMIN = 'ORG_ADMIN', 'Organization Admin'
        MEMBER = 'MEMBER', 'Member'
        GUEST = 'GUEST', 'Guest'

    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name='memberships'
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='org_memberships'
    )
    role = models.CharField(
        max_length=30,
        choices=OrgRole.choices,
        default=OrgRole.MEMBER
    )
    is_active = models.BooleanField(default=True)
    invited_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='invited_org_members'
    )

    class Meta:
        db_table = 'organization_memberships'
        unique_together = ('organization', 'user')
        indexes = [
            models.Index(fields=['organization', 'user']),
            models.Index(fields=['organization', 'role']),
        ]

    def __str__(self):
        return f"{self.user.email} - {self.organization.name} ({self.role})"


class OrganizationInvitation(BaseUUIDModel):
    """
    Invitation to join an organization with a pre-assigned role.
    """
    class Status(models.TextChoices):
        PENDING = 'PENDING', 'Pending'
        ACCEPTED = 'ACCEPTED', 'Accepted'
        EXPIRED = 'EXPIRED', 'Expired'
        REVOKED = 'REVOKED', 'Revoked'

    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name='invitations'
    )
    email = models.EmailField(db_index=True)
    role = models.CharField(
        max_length=30,
        choices=OrganizationMembership.OrgRole.choices,
        default=OrganizationMembership.OrgRole.MEMBER
    )
    token = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING
    )
    invited_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='sent_org_invitations'
    )
    expires_at = models.DateTimeField()

    class Meta:
        db_table = 'organization_invitations'
        ordering = ['-created_at']

    def save(self, *args, **kwargs):
        if not self.expires_at:
            self.expires_at = timezone.now() + timedelta(days=7)
        super().save(*args, **kwargs)

    @property
    def is_expired(self):
        return timezone.now() > self.expires_at or self.status == self.Status.EXPIRED

    def __str__(self):
        return f"Invite for {self.email} to {self.organization.name} ({self.status})"
