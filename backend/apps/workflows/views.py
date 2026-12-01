from rest_framework import viewsets, permissions, status
from apps.common.permissions import IsTenantMember
from rest_framework.decorators import action
from rest_framework.response import Response
from .models import WorkflowStatus, Board, BoardColumn
from .serializers import (
    WorkflowStatusSerializer,
    BoardSerializer,
    BoardCreateSerializer,
    BoardColumnSerializer,
    BoardColumnUpdateSerializer,
)
from .services import ensure_project_workflow_statuses, ensure_project_boards
from apps.projects.models import Project

class WorkflowStatusViewSet(viewsets.ModelViewSet):
    serializer_class = WorkflowStatusSerializer
    permission_classes = [permissions.IsAuthenticated, IsTenantMember]

    def get_queryset(self):
        org_id = getattr(self.request, 'organization_id', None) or self.request.headers.get('X-Organization-ID')
        project_id = self.request.query_params.get('project_id')

        qs = WorkflowStatus.objects.all()
        if org_id:
            qs = qs.filter(organization_id=org_id)
        if project_id:
            project = Project.objects.filter(id=project_id).first()
            if project:
                ensure_project_workflow_statuses(project)
            qs = qs.filter(project_id=project_id)

        return qs.order_by('order_index')


class BoardViewSet(viewsets.ModelViewSet):
    permission_classes = [permissions.IsAuthenticated, IsTenantMember]

    def get_serializer_class(self):
        if self.action == 'create':
            return BoardCreateSerializer
        return BoardSerializer

    def get_queryset(self):
        org_id = getattr(self.request, 'organization_id', None) or self.request.headers.get('X-Organization-ID')
        project_id = self.request.query_params.get('project_id')

        qs = Board.objects.all().prefetch_related('columns__status', 'project')

        if org_id:
            qs = qs.filter(organization_id=org_id)

        if project_id:
            project = Project.objects.filter(id=project_id).first()
            if project:
                ensure_project_boards(project)
            qs = qs.filter(project_id=project_id)

        return qs

    def perform_create(self, serializer):
        org_id = getattr(self.request, 'organization_id', None) or self.request.headers.get('X-Organization-ID')
        if not org_id:
            project = serializer.validated_data.get('project')
            org_id = project.organization_id if project else None
        serializer.save(organization_id=org_id)

    @action(detail=True, methods=['post'], url_path='columns')
    def add_column(self, request, pk=None):
        board = self.get_object()
        name = request.data.get('name')
        status_id = request.data.get('status_id')
        wip_limit = request.data.get('wip_limit', None)
        order_index = request.data.get('order_index', board.columns.count())

        if not name or not status_id:
            return Response({'detail': 'name and status_id are required.'}, status=status.HTTP_400_BAD_REQUEST)

        workflow_status = WorkflowStatus.objects.filter(id=status_id).first()
        if not workflow_status:
            return Response({'detail': 'Workflow status not found.'}, status=status.HTTP_404_NOT_FOUND)

        column = BoardColumn.objects.create(
            board=board,
            name=name,
            status=workflow_status,
            order_index=order_index,
            wip_limit=wip_limit
        )

        return Response(BoardColumnSerializer(column).data, status=status.HTTP_201_CREATED)


class BoardColumnViewSet(viewsets.ModelViewSet):
    queryset = BoardColumn.objects.all().select_related('status', 'board')
    serializer_class = BoardColumnSerializer
    permission_classes = [permissions.IsAuthenticated, IsTenantMember]

    def get_serializer_class(self):
        if self.action in ['update', 'partial_update']:
            return BoardColumnUpdateSerializer
        return BoardColumnSerializer
