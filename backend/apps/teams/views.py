from rest_framework import viewsets, permissions, status, filters
from apps.common.permissions import IsTenantMember
from rest_framework.decorators import action
from rest_framework.response import Response
from .models import Team, TeamMembership
from .serializers import (
    TeamSerializer,
    TeamCreateSerializer,
    TeamMembershipSerializer,
    AddTeamMemberSerializer,
)
from .services import (
    create_team,
    add_team_member,
    remove_team_member,
)
from apps.organizations.models import Organization, OrganizationMembership
from django.contrib.auth import get_user_model

User = get_user_model()

class TeamViewSet(viewsets.ModelViewSet):
    permission_classes = [permissions.IsAuthenticated, IsTenantMember]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['name', 'description']
    ordering_fields = ['name', 'created_at']
    ordering = ['name']

    def get_queryset(self):
        user = self.request.user
        org_id = getattr(self.request, 'organization_id', None) or self.request.headers.get('X-Organization-ID')

        qs = Team.objects.all().select_related('lead', 'organization').prefetch_related('memberships__user')
        if org_id:
            qs = qs.filter(organization_id=org_id)
        elif not user.is_superuser:
            qs = qs.filter(organization__memberships__user=user, organization__memberships__is_active=True)

        return qs.distinct()

    def get_serializer_class(self):
        if self.action == 'create':
            return TeamCreateSerializer
        return TeamSerializer

    def create(self, request, *args, **kwargs):
        org_id = getattr(request, 'organization_id', None) or request.headers.get('X-Organization-ID') or request.data.get('organization_id')
        if not org_id:
            return Response({'detail': 'X-Organization-ID header required.'}, status=status.HTTP_400_BAD_REQUEST)

        org = Organization.objects.filter(id=org_id, memberships__user=request.user, memberships__is_active=True).first()
        if not org and not request.user.is_superuser:
            return Response({'detail': 'You do not have access to this organization.'}, status=status.HTTP_403_FORBIDDEN)

        is_admin = OrganizationMembership.objects.filter(
            organization=org,
            user=request.user,
            role__in=[OrganizationMembership.OrgRole.ORG_ADMIN, OrganizationMembership.OrgRole.SUPER_ADMIN],
            is_active=True
        ).exists() or request.user.is_superuser

        if not is_admin:
            return Response({'detail': 'Only organization admins can create teams.'}, status=status.HTTP_403_FORBIDDEN)

        serializer = TeamCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        lead = None
        if serializer.validated_data.get('lead_id'):
            lead = User.objects.filter(id=serializer.validated_data['lead_id']).first()

        data = serializer.validated_data.copy()
        data['lead'] = lead

        team = create_team(request.user, org, data)
        return Response({
            'success': True,
            'message': 'Team created successfully.',
            'team': TeamSerializer(team, context={'request': request}).data
        }, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['get', 'post'], url_path='members')
    def members(self, request, pk=None):
        team = self.get_object()

        if request.method == 'GET':
            members = team.memberships.select_related('user').all()
            return Response(TeamMembershipSerializer(members, many=True).data)

        # Only Org Admin or Team Lead can add members
        is_lead_or_admin = (
            team.lead_id == request.user.id or
            OrganizationMembership.objects.filter(
                organization=team.organization,
                user=request.user,
                role__in=[OrganizationMembership.OrgRole.ORG_ADMIN, OrganizationMembership.OrgRole.SUPER_ADMIN],
                is_active=True
            ).exists() or
            request.user.is_superuser
        )
        if not is_lead_or_admin:
            return Response({'detail': 'Only organization admins or the team lead can add members to this team.'}, status=status.HTTP_403_FORBIDDEN)

        serializer = AddTeamMemberSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        target_user = None
        if serializer.validated_data.get('user_id'):
            target_user = User.objects.filter(id=serializer.validated_data['user_id']).first()
        elif serializer.validated_data.get('email'):
            target_user = User.objects.filter(email__iexact=serializer.validated_data['email']).first()

        if not target_user:
            return Response({'detail': 'User not found.'}, status=status.HTTP_404_NOT_FOUND)

        membership = add_team_member(team, target_user, serializer.validated_data['role'])
        return Response({
            'success': True,
            'message': f"Added {target_user.email} to {team.name}.",
            'member': TeamMembershipSerializer(membership).data
        }, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['delete'], url_path='members/(?P<member_id>[^/.]+)')
    def member_detail(self, request, pk=None, member_id=None):
        team = self.get_object()

        # Only Org Admin or Team Lead can remove members
        is_lead_or_admin = (
            team.lead_id == request.user.id or
            OrganizationMembership.objects.filter(
                organization=team.organization,
                user=request.user,
                role__in=[OrganizationMembership.OrgRole.ORG_ADMIN, OrganizationMembership.OrgRole.SUPER_ADMIN],
                is_active=True
            ).exists() or
            request.user.is_superuser
        )
        if not is_lead_or_admin:
            return Response({'detail': 'Only organization admins or the team lead can remove members from this team.'}, status=status.HTTP_403_FORBIDDEN)

        remove_team_member(team, member_id)
        return Response({'success': True, 'message': 'Member removed from team.'})
