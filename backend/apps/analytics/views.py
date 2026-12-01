from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from apps.common.permissions import IsTenantMember
from rest_framework.exceptions import NotFound, PermissionDenied
from apps.organizations.models import Organization, OrganizationMembership
from apps.projects.models import Project
from .services import get_dashboard_analytics, get_project_reports

class DashboardAnalyticsView(APIView):
    """
    GET /api/v1/analytics/dashboard/
    Retrieves executive dashboard statistics, distributions, deadlines, and project matrices.
    """
    permission_classes = [IsAuthenticated, IsTenantMember]

    def get(self, request):
        org_id = request.headers.get('X-Organization-ID')
        if not org_id:
            # Fallback to user's first organization
            membership = OrganizationMembership.objects.filter(user=request.user).first()
            if not membership:
                return Response({
                    'summary': {
                        'total_projects': 0,
                        'total_tasks': 0,
                        'completed_tasks': 0,
                        'in_progress_tasks': 0,
                        'todo_tasks': 0,
                        'overdue_tasks': 0,
                        'assigned_to_me': 0,
                        'completion_rate': 0.0,
                        'total_story_points': 0,
                        'completed_story_points': 0,
                    },
                    'priority_distribution': [],
                    'type_distribution': [],
                    'status_distribution': [],
                    'upcoming_deadlines': [],
                    'project_progress': [],
                    'recent_activities': [],
                })
            organization = membership.organization
        else:
            organization = Organization.objects.filter(id=org_id).first()
            if not organization:
                raise NotFound("Organization not found.")
            # Check user belongs to organization
            if not OrganizationMembership.objects.filter(organization=organization, user=request.user).exists():
                raise PermissionDenied("You are not a member of this organization.")

        project_id = request.query_params.get('project_id')
        team_id = request.query_params.get('team_id')
        date_range = request.query_params.get('date_range', '30d')

        data = get_dashboard_analytics(
            organization=organization,
            user=request.user,
            project_id=project_id,
            team_id=team_id,
            date_range=date_range
        )
        return Response(data, status=status.HTTP_200_OK)


class ProjectReportsView(APIView):
    """
    GET /api/v1/analytics/reports/
    Retrieves sprint burndown, velocity, team workload, and resolution metrics.
    """
    permission_classes = [IsAuthenticated, IsTenantMember]

    def get(self, request):
        org_id = request.headers.get('X-Organization-ID')
        project_id = request.query_params.get('project_id')
        sprint_id = request.query_params.get('sprint_id')

        project = None
        if project_id:
            project = Project.objects.filter(id=project_id).first()
            if not project:
                raise NotFound("Project not found.")
        else:
            # Fallback to first active project in organization
            if org_id:
                project = Project.objects.filter(organization_id=org_id).first()
            if not project:
                # Find any project accessible to user
                project = Project.objects.filter(
                    memberships__user=request.user
                ).first()

        if not project:
            return Response({
                'project': None,
                'sprint': None,
                'burndown': [],
                'velocity': [],
                'workload': [],
                'resolution_metrics': {
                    'avg_lead_time_days': 0.0,
                    'completed_issues_sample': 0,
                }
            })

        # Ensure user has access to project organization
        if not OrganizationMembership.objects.filter(
            organization=project.organization,
            user=request.user
        ).exists():
            raise PermissionDenied("You do not have permission to view reports for this project.")

        reports_data = get_project_reports(project, sprint_id=sprint_id)
        return Response(reports_data, status=status.HTTP_200_OK)
