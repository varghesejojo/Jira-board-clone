import uuid
from django.db import models

class TimeStampedModel(models.Model):
    """Abstract model providing automatic timestamp tracking."""
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class BaseUUIDModel(TimeStampedModel):
    """Abstract model using UUIDv4 as primary key."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)

    class Meta:
        abstract = True


class TenantQuerySet(models.QuerySet):
    """Queryset providing scoped tenant filtering."""
    def for_tenant(self, organization):
        return self.filter(organization=organization)


class TenantManager(models.Manager):
    """Manager returning TenantQuerySet by default."""
    def get_queryset(self):
        return TenantQuerySet(self.model, using=self._db)

    def for_tenant(self, organization):
        return self.get_queryset().for_tenant(organization)


class TenantScopedModel(BaseUUIDModel):
    """Abstract model enforcing strict organization tenant-scoping."""
    organization = models.ForeignKey(
        'organizations.Organization',
        on_delete=models.CASCADE,
        related_name='%(class)s_set',
        db_index=True
    )

    objects = TenantManager()

    class Meta:
        abstract = True
