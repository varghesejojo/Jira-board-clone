from django.utils import timezone
from django.db import models
from rest_framework import viewsets, permissions, status
from apps.common.permissions import IsTenantMember
from rest_framework.decorators import action
from rest_framework.response import Response
from .models import Sprint
from .serializers import (
    SprintSerializer,
    SprintCreateSerializer,
    SprintUpdateSerializer,
)
from apps.projects.models import Project, ProjectMembership
from apps.organizations.models import OrganizationMembership

class SprintViewSet(viewsets.ModelViewSet):
    permission_classes = [permissions.IsAuthenticated, IsTenantMember]

    def get_serializer_class(self):
        if self.action == 'create':
            return SprintCreateSerializer
        elif self.action in ['update', 'partial_update']:
            return SprintUpdateSerializer
        return SprintSerializer

    def get_queryset(self):
        user = self.request.user
        org_id = getattr(self.request, 'organization_id', None) or self.request.headers.get('X-Organization-ID')
        project_id = self.request.query_params.get('project_id')
        status_param = self.request.query_params.get('status')

        qs = Sprint.objects.all().select_related('project')
        if not user.is_superuser:
            qs = qs.filter(organization__memberships__user=user, organization__memberships__is_active=True)
        if org_id:
            qs = qs.filter(organization_id=org_id)
        if project_id:
            qs = qs.filter(project_id=project_id)
        if status_param:
            qs = qs.filter(status=status_param.upper())

        return qs.order_by('sequence', '-created_at')

    def create(self, request, *args, **kwargs):
        serializer = SprintCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        project_id = serializer.validated_data.pop('project_id')
        project = Project.objects.filter(id=project_id).first()
        if not project:
            return Response({'detail': 'Project not found.'}, status=status.HTTP_404_NOT_FOUND)

        if not self._can_manage_project(project, request.user):
            return Response({'detail': 'Only organization admins or project managers can create sprints.'}, status=status.HTTP_403_FORBIDDEN)

        # Calculate next sequence
        last_sprint = Sprint.objects.filter(project=project).order_by('-sequence').first()
        next_seq = (last_sprint.sequence + 1) if last_sprint else 1

        org_id = project.organization_id

        sprint = Sprint.objects.create(
            organization_id=org_id,
            project=project,
            sequence=next_seq,
            **serializer.validated_data
        )

        return Response(SprintSerializer(sprint).data, status=status.HTTP_201_CREATED)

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
        if ProjectMembership.objects.filter(project=project, user=user, role=ProjectMembership.Role.PROJECT_MANAGER).exists():
            return True
        return False

    @action(detail=True, methods=['post'], url_path='start')
    def start_sprint(self, request, pk=None):
        sprint = self.get_object()
        if not self._can_manage_project(sprint.project, request.user):
            return Response({'detail': 'Only organization admins or project managers can start sprints.'}, status=status.HTTP_403_FORBIDDEN)
        if sprint.status == Sprint.Status.COMPLETED:
            return Response({'detail': 'Cannot start a completed sprint.'}, status=status.HTTP_400_BAD_REQUEST)

        # Optional date overrides from request
        start_date = request.data.get('start_date') or timezone.now()
        end_date = request.data.get('end_date') or sprint.end_date

        sprint.status = Sprint.Status.ACTIVE
        sprint.start_date = start_date
        if end_date:
            sprint.end_date = end_date
        sprint.save()

        return Response({
            'success': True,
            'message': f"Sprint '{sprint.name}' is now active.",
            'sprint': SprintSerializer(sprint).data
        })

    @action(detail=True, methods=['post'], url_path='complete')
    def complete_sprint(self, request, pk=None):
        sprint = self.get_object()
        if not self._can_manage_project(sprint.project, request.user):
            return Response({'detail': 'Only organization admins or project managers can complete sprints.'}, status=status.HTTP_403_FORBIDDEN)
        if sprint.status != Sprint.Status.ACTIVE:
            return Response({'detail': 'Only active sprints can be completed.'}, status=status.HTTP_400_BAD_REQUEST)

        move_to_sprint_id = request.data.get('move_to_sprint_id', None)
        target_sprint = None
        if move_to_sprint_id:
            target_sprint = Sprint.objects.filter(id=move_to_sprint_id, project=sprint.project).first()

        # Move open/incomplete issues to target sprint or backlog
        incomplete_issues = sprint.issues.exclude(status__category='DONE')
        count_moved = incomplete_issues.count()
        incomplete_issues.update(sprint=target_sprint)

        sprint.status = Sprint.Status.COMPLETED
        sprint.save()

        return Response({
            'success': True,
            'message': f"Sprint '{sprint.name}' marked completed. {count_moved} open issues moved.",
            'sprint': SprintSerializer(sprint).data
        })
