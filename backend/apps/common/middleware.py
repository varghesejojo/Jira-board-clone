from django.utils.deprecation import MiddlewareMixin


class TenantContextMiddleware(MiddlewareMixin):
    """
    Extracts the active organization ID from request headers (X-Organization-ID)
    or query parameters and attaches it to request.organization_id.

    Membership verification for spoofed headers is enforced at the DRF layer via
    IsTenantMember (JWT is authenticated after Django middleware).
    """

    def process_request(self, request):
        org_id = request.headers.get('X-Organization-ID') or request.GET.get('organization_id')
        request.organization_id = org_id
