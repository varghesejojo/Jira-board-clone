from rest_framework import viewsets, permissions, status, filters
from apps.common.permissions import IsTenantMember
from rest_framework.decorators import action
from rest_framework.response import Response
from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.utils import extend_schema
from .models import Project, ProjectMembership
from .serializers import (
    ProjectSerializer,
    ProjectCreateSerializer,
    ProjectUpdateSerializer,
    ProjectMembershipSerializer,
    AddProjectMemberSerializer,
    UpdateProjectMemberRoleSerializer,
)
from .services import (
    create_project,
    add_project_member,
    update_project_member_role,
    remove_project_member,
)
from apps.organizations.models import Organization, OrganizationMembership
from django.contrib.auth import get_user_model

User = get_user_model()

class ProjectViewSet(viewsets.ModelViewSet):
    permission_classes = [permissions.IsAuthenticated, IsTenantMember]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['name', 'key', 'description']
    filterset_fields = ['project_type', 'status', 'priority']
    ordering_fields = ['name', 'created_at', 'priority', 'key']
    ordering = ['-created_at']

    def get_queryset(self):
        user = self.request.user
        org_id = getattr(self.request, 'organization_id', None) or self.request.headers.get('X-Organization-ID')

        qs = Project.objects.all().select_related('lead', 'organization').prefetch_related('memberships__user')

        if not user.is_superuser:
            qs = qs.filter(organization__memberships__user=user, organization__memberships__is_active=True)

        if org_id:
            qs = qs.filter(organization_id=org_id)

        return qs.distinct()

    def get_serializer_class(self):
        if self.action == 'create':
            return ProjectCreateSerializer
        elif self.action in ['update', 'partial_update']:
            return ProjectUpdateSerializer
        return ProjectSerializer

    def create(self, request, *args, **kwargs):
        org_id = getattr(request, 'organization_id', None) or request.headers.get('X-Organization-ID') or request.data.get('organization_id')
        if not org_id:
            membership = OrganizationMembership.objects.filter(user=request.user, is_active=True).first()
            if membership:
                org_id = str(membership.organization_id)
            else:
                return Response(
                    {'detail': 'An active organization must be specified via X-Organization-ID header.'},
                    status=status.HTTP_400_BAD_REQUEST
                )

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
            return Response({'detail': 'Only organization admins can create projects.'}, status=status.HTTP_403_FORBIDDEN)

        serializer = ProjectCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        lead = None
        lead_id = serializer.validated_data.get('lead_id')
        if lead_id:
            lead = User.objects.filter(id=lead_id).first()

        data = serializer.validated_data.copy()
        data['lead'] = lead

        project = create_project(request.user, org, data)
        output_serializer = ProjectSerializer(project, context={'request': request})
        return Response({
            'success': True,
            'message': 'Project created successfully.',
            'project': output_serializer.data
        }, status=status.HTTP_201_CREATED)

    def _can_manage_project(self, project, user):
        if user.is_superuser:
            return True
        if project.lead_id == user.id:
            return True
        if OrganizationMembership.objects.filter(
            organization=project.organization,
            user=user,
            role__in=[OrganizationMembership.OrgRole.ORG_ADMIN, OrganizationMembership.OrgRole.SUPER_ADMIN],
            is_active=True
        ).exists():
            return True
        if project.memberships.filter(user=user, role=ProjectMembership.Role.PROJECT_MANAGER).exists():
            return True
        return False

    def update(self, request, *args, **kwargs):
        project = self.get_object()
        if not self._can_manage_project(project, request.user):
            return Response({'detail': 'Only organization admins or the project lead can edit project settings.'}, status=status.HTTP_403_FORBIDDEN)
        return super().update(request, *args, **kwargs)

    @action(detail=True, methods=['get', 'post'], url_path='members')
    def members(self, request, pk=None):
        project = self.get_object()

        if request.method == 'GET':
            members = project.memberships.select_related('user').all()
            return Response(ProjectMembershipSerializer(members, many=True).data)

        # POST: Add member
        if not self._can_manage_project(project, request.user):
            return Response({'detail': 'Only organization admins or the project lead can add members.'}, status=status.HTTP_403_FORBIDDEN)

        serializer = AddProjectMemberSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        target_user = None
        if serializer.validated_data.get('user_id'):
            target_user = User.objects.filter(id=serializer.validated_data['user_id']).first()
        elif serializer.validated_data.get('email'):
            target_user = User.objects.filter(email__iexact=serializer.validated_data['email']).first()

        if not target_user:
            return Response({'detail': 'User not found.'}, status=status.HTTP_404_NOT_FOUND)

        membership = add_project_member(project, target_user, serializer.validated_data['role'])
        return Response({
            'success': True,
            'message': f"Added {target_user.email} to {project.key}.",
            'member': ProjectMembershipSerializer(membership).data
        }, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['patch', 'delete'], url_path='members/(?P<member_id>[^/.]+)')
    def member_detail(self, request, pk=None, member_id=None):
        project = self.get_object()
        if not self._can_manage_project(project, request.user):
            return Response({'detail': 'Only organization admins or the project lead can manage project members.'}, status=status.HTTP_403_FORBIDDEN)

        if request.method == 'PATCH':
            serializer = UpdateProjectMemberRoleSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            membership = update_project_member_role(project, member_id, serializer.validated_data['role'])
            return Response({
                'success': True,
                'message': 'Member role updated.',
                'member': ProjectMembershipSerializer(membership).data
            })

        if request.method == 'DELETE':
            remove_project_member(project, member_id)
            return Response({'success': True, 'message': 'Member removed from project.'})

    @action(detail=True, methods=['post'], url_path='star')
    def toggle_star(self, request, pk=None):
        project = self.get_object()
        membership, _ = ProjectMembership.objects.get_or_create(
            project=project,
            user=request.user,
            defaults={'role': ProjectMembership.Role.DEVELOPER}
        )
        membership.is_starred = not membership.is_starred
        membership.save()
        return Response({
            'success': True,
            'is_starred': membership.is_starred,
            'message': 'Project starred.' if membership.is_starred else 'Project unstarred.'
        })

    @action(detail=True, methods=['post'], url_path='archive')
    def toggle_archive(self, request, pk=None):
        project = self.get_object()
        if not self._can_manage_project(project, request.user):
            return Response({'detail': 'Only organization admins or the project lead can archive this project.'}, status=status.HTTP_403_FORBIDDEN)

        if project.status == Project.Status.ARCHIVED:
            project.status = Project.Status.ACTIVE
        else:
            project.status = Project.Status.ARCHIVED
        project.save()
        return Response({
            'success': True,
            'status': project.status,
            'message': f"Project is now {project.status.lower()}."
        })
