from rest_framework import permissions
from apps.organizations.models import OrganizationMembership

class IsSuperAdmin(permissions.BasePermission):
    """Allows access only to super admin users."""
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.is_superuser)


class IsTenantMember(permissions.BasePermission):
    """
    Ensures the user belongs to the active organization specified
    in request.organization_id or request.headers['X-Organization-ID'].
    """
    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False

        org_id = getattr(request, 'organization_id', None) or request.headers.get('X-Organization-ID')
        if not org_id:
            # If no specific org header, allow if view handles org scoping or object permission
            return True

        return OrganizationMembership.objects.filter(
            organization_id=org_id,
            user=request.user,
            is_active=True
        ).exists()


class IsTenantAdmin(permissions.BasePermission):
    """
    Allows access only to Organization Admins or Super Admins for the tenant.
    """
    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False

        if request.user.is_superuser:
            return True

        org_id = getattr(request, 'organization_id', None) or request.headers.get('X-Organization-ID')
        if not org_id:
            return False

        return OrganizationMembership.objects.filter(
            organization_id=org_id,
            user=request.user,
            role__in=[OrganizationMembership.OrgRole.ORG_ADMIN, OrganizationMembership.OrgRole.SUPER_ADMIN],
            is_active=True
        ).exists()
