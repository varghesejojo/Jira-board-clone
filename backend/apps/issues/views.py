from django.db import models, transaction
from rest_framework import viewsets, permissions, status, filters
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from apps.common.permissions import IsTenantMember
from django_filters.rest_framework import DjangoFilterBackend
from .models import (
    Issue,
    IssueComment,
    IssueAttachment,
    IssueWorklog,
    IssueHistory,
    IssueLink,
)
from .serializers import (
    IssueListSerializer,
    IssueDetailSerializer,
    IssueCreateSerializer,
    IssueUpdateSerializer,
    IssueReorderSerializer,
    BulkIssueReorderItemSerializer,
    IssueCommentSerializer,
    CreateCommentSerializer,
    IssueWorklogSerializer,
    CreateWorklogSerializer,
    IssueHistorySerializer,
    IssueLinkSerializer,
    CreateLinkSerializer,
    IssueAttachmentSerializer,
    EpicSerializer,
    TimelineIssueSerializer,
    IssueActivitySerializer,
)
from .services import (
    create_issue,
    update_issue,
    add_comment,
    update_comment,
    delete_comment,
    log_work,
    link_issues,
)
from apps.projects.models import Project
from apps.workflows.models import WorkflowStatus
from apps.sprints.models import Sprint
from django.contrib.auth import get_user_model

User = get_user_model()

class IssueViewSet(viewsets.ModelViewSet):
    permission_classes = [permissions.IsAuthenticated, IsTenantMember]
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['key', 'title', 'description']
    filterset_fields = ['project', 'issue_type', 'status', 'priority', 'assignee', 'reporter', 'sprint']
    ordering_fields = ['order_index', 'created_at', 'priority', 'due_date', 'key']
    ordering = ['order_index', '-created_at']

    def get_queryset(self):
        user = self.request.user
        org_id = getattr(self.request, 'organization_id', None) or self.request.headers.get('X-Organization-ID')

        qs = Issue.objects.all().select_related(
            'project',
            'status',
            'assignee',
            'reporter',
            'parent',
            'epic',
            'sprint',
        ).prefetch_related(
            'subtasks',
            'comments__author',
            'attachments__uploader',
            'worklogs__author',
            'history__actor',
            'source_links__target_issue__status',
        )

        if not user.is_superuser:
            qs = qs.filter(organization__memberships__user=user, organization__memberships__is_active=True)

        if org_id:
            qs = qs.filter(organization_id=org_id)

        # Support sprint=backlog filter
        sprint_param = self.request.query_params.get('sprint')
        if sprint_param == 'backlog' or sprint_param == 'none':
            qs = qs.filter(sprint__isnull=True)

        return qs.distinct()

    def get_serializer_class(self):
        if self.action == 'list':
            return IssueListSerializer
        elif self.action == 'create':
            return IssueCreateSerializer
        elif self.action in ['update', 'partial_update']:
            return IssueUpdateSerializer
        return IssueDetailSerializer

    def create(self, request, *args, **kwargs):
        serializer = IssueCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        project_id = serializer.validated_data.pop('project_id')
        project = Project.objects.filter(id=project_id).first()
        if not project:
            return Response({'detail': 'Project not found.'}, status=status.HTTP_404_NOT_FOUND)

        # Resolve relations
        status_id = serializer.validated_data.pop('status_id', None)
        status_obj = WorkflowStatus.objects.filter(id=status_id).first() if status_id else None

        assignee_id = serializer.validated_data.pop('assignee_id', None)
        assignee = User.objects.filter(id=assignee_id).first() if assignee_id else None

        parent_id = serializer.validated_data.pop('parent_id', None)
        parent = Issue.objects.filter(id=parent_id).first() if parent_id else None

        epic_id = serializer.validated_data.pop('epic_id', None)
        epic = Issue.objects.filter(id=epic_id).first() if epic_id else None

        sprint_id = serializer.validated_data.pop('sprint_id', None)
        sprint = Sprint.objects.filter(id=sprint_id).first() if sprint_id else None

        data = serializer.validated_data.copy()
        data['status'] = status_obj
        data['assignee'] = assignee
        data['parent'] = parent
        data['epic'] = epic
        data['sprint'] = sprint

        issue = create_issue(request.user, project, data)
        output_serializer = IssueDetailSerializer(issue, context={'request': request})
        return Response({
            'success': True,
            'message': f"Created issue {issue.key}.",
            'issue': output_serializer.data
        }, status=status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        issue = self.get_object()
        serializer = IssueUpdateSerializer(issue, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)

        # Resolve relations
        data = serializer.validated_data.copy()

        if 'status_id' in request.data:
            sid = request.data['status_id']
            data['status'] = WorkflowStatus.objects.filter(id=sid).first() if sid else None

        if 'assignee_id' in request.data:
            aid = request.data['assignee_id']
            data['assignee'] = User.objects.filter(id=aid).first() if aid else None

        if 'parent_id' in request.data:
            pid = request.data['parent_id']
            data['parent'] = Issue.objects.filter(id=pid).first() if pid else None

        if 'epic_id' in request.data:
            eid = request.data['epic_id']
            data['epic'] = Issue.objects.filter(id=eid).first() if eid else None

        if 'sprint_id' in request.data:
            spid = request.data['sprint_id']
            data['sprint'] = Sprint.objects.filter(id=spid).first() if spid else None

        # Clean non-model kwargs
        data.pop('status_id', None)
        data.pop('assignee_id', None)
        data.pop('parent_id', None)
        data.pop('epic_id', None)
        data.pop('sprint_id', None)

        updated_issue = update_issue(issue, request.user, data)
        return Response({
            'success': True,
            'message': f"Updated {updated_issue.key}.",
            'issue': IssueDetailSerializer(updated_issue, context={'request': request}).data
        })

    @action(detail=True, methods=['patch', 'post'], url_path='reorder')
    def reorder(self, request, pk=None):
        """
        Reorders an issue within or between columns / sprints during Drag-and-Drop operations.
        Updates status, sprint, and order_index atomically with audit history logging.
        """
        issue = self.get_object()
        serializer = IssueReorderSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        status_id = request.data.get('status_id')
        sprint_id = request.data.get('sprint_id', 'UNCHANGED')
        order_index = serializer.validated_data.get('order_index')

        with transaction.atomic():
            # Handle Status Change
            if status_id is not None:
                new_status = WorkflowStatus.objects.filter(id=status_id).first()
                if new_status and issue.status_id != new_status.id:
                    old_status_name = issue.status.name if issue.status else 'None'
                    issue.status = new_status
                    IssueHistory.objects.create(
                        issue=issue,
                        actor=request.user,
                        field_name='status',
                        old_value=old_status_name,
                        new_value=new_status.name
                    )

            # Handle Sprint Assignment Change
            if sprint_id != 'UNCHANGED':
                new_sprint = Sprint.objects.filter(id=sprint_id).first() if sprint_id else None
                old_sprint_name = issue.sprint.name if issue.sprint else 'Backlog'
                new_sprint_name = new_sprint.name if new_sprint else 'Backlog'
                if issue.sprint != new_sprint:
                    issue.sprint = new_sprint
                    IssueHistory.objects.create(
                        issue=issue,
                        actor=request.user,
                        field_name='sprint',
                        old_value=old_sprint_name,
                        new_value=new_sprint_name
                    )

            # Handle Order Index Change
            if order_index is not None:
                issue.order_index = order_index

            issue.save()

        # Real-time WebSocket event broadcast
        try:
            from apps.notifications.services import broadcast_realtime_event
            broadcast_realtime_event(
                f"project_{issue.project_id}",
                'issue_reordered',
                {
                    'issue_id': str(issue.id),
                    'status_id': str(issue.status_id),
                    'order_index': issue.order_index,
                    'sprint_id': str(issue.sprint_id) if issue.sprint_id else None,
                }
            )
        except Exception:
            pass

        return Response({
            'success': True,
            'message': f"Reordered {issue.key}.",
            'issue': IssueDetailSerializer(issue, context={'request': request}).data
        })

    @action(detail=False, methods=['post'], url_path='bulk-reorder')
    def bulk_reorder(self, request):
        """
        Bulk updates multiple issues order indices and optional status/sprint in a single atomic transaction.
        """
        items = request.data.get('items', [])
        if not items or not isinstance(items, list):
            return Response({'detail': 'List of items required.'}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            for item in items:
                issue_id = item.get('id')
                if not issue_id:
                    continue
                issue = Issue.objects.filter(id=issue_id).first()
                if not issue:
                    continue

                if 'order_index' in item:
                    issue.order_index = float(item['order_index'])
                if 'status_id' in item and item['status_id']:
                    new_status = WorkflowStatus.objects.filter(id=item['status_id']).first()
                    if new_status and issue.status_id != new_status.id:
                        issue.status = new_status
                if 'sprint_id' in item:
                    sp_id = item['sprint_id']
                    issue.sprint = Sprint.objects.filter(id=sp_id).first() if sp_id else None

                issue.save()

        # Real-time WebSocket event broadcast
        try:
            from apps.notifications.services import broadcast_realtime_event
            broadcast_realtime_event(
                f"project_{issue.project_id}",
                'issue_reordered',
                {
                    'issue_id': str(issue.id),
                    'status_id': str(issue.status_id),
                    'order_index': issue.order_index,
                    'sprint_id': str(issue.sprint_id) if issue.sprint_id else None,
                }
            )
        except Exception:
            pass

        return Response({'success': True, 'count': len(items)})

    @action(detail=True, methods=['get', 'post'], url_path='comments')
    def comments(self, request, pk=None):
        issue = self.get_object()

        if request.method == 'GET':
            comments = issue.comments.select_related('author').all()
            return Response(IssueCommentSerializer(comments, many=True).data)

        serializer = CreateCommentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        comment = add_comment(issue, request.user, serializer.validated_data['content'])
        return Response({
            'success': True,
            'message': 'Comment posted.',
            'comment': IssueCommentSerializer(comment).data
        }, status=status.HTTP_201_CREATED)

    @action(
        detail=True,
        methods=['patch', 'delete'],
        url_path=r'comments/(?P<comment_id>[^/.]+)'
    )
    def comment_detail(self, request, pk=None, comment_id=None):
        issue = self.get_object()
        if request.method == 'DELETE':
            delete_comment(issue, comment_id, request.user)
            return Response({'success': True, 'message': 'Comment deleted.'})

        serializer = CreateCommentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        comment = update_comment(
            issue, comment_id, request.user, serializer.validated_data['content']
        )
        return Response({
            'success': True,
            'message': 'Comment updated.',
            'comment': IssueCommentSerializer(comment).data,
        })

    @action(detail=True, methods=['get', 'post'], url_path='worklogs')
    def worklogs(self, request, pk=None):
        issue = self.get_object()

        if request.method == 'GET':
            worklogs = issue.worklogs.select_related('author').all()
            return Response(IssueWorklogSerializer(worklogs, many=True).data)

        serializer = CreateWorklogSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        worklog = log_work(
            issue=issue,
            author=request.user,
            time_spent_minutes=serializer.validated_data['time_spent_minutes'],
            description=serializer.validated_data.get('description', '')
        )
        return Response({
            'success': True,
            'message': f"Logged {worklog.time_spent_minutes} minutes.",
            'worklog': IssueWorklogSerializer(worklog).data
        }, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['get'], url_path='history')
    def history(self, request, pk=None):
        issue = self.get_object()
        history = issue.history.select_related('actor').all()
        return Response(IssueHistorySerializer(history, many=True).data)

    @action(detail=True, methods=['get', 'post'], url_path='links')
    def links(self, request, pk=None):
        issue = self.get_object()

        if request.method == 'GET':
            links = issue.source_links.select_related('target_issue__status').all()
            return Response(IssueLinkSerializer(links, many=True).data)

        serializer = CreateLinkSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        target_issue = Issue.objects.filter(id=serializer.validated_data['target_issue_id']).first()
        if not target_issue:
            return Response({'detail': 'Target issue not found.'}, status=status.HTTP_404_NOT_FOUND)

        link = link_issues(
            source_issue=issue,
            target_issue=target_issue,
            link_type=serializer.validated_data['link_type'],
            user=request.user
        )
        return Response({
            'success': True,
            'message': 'Link established.',
            'link': IssueLinkSerializer(link).data
        }, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'], url_path='attachments')
    def attachments(self, request, pk=None):
        issue = self.get_object()
        uploaded_file = request.FILES.get('file')
        if not uploaded_file:
            return Response({'detail': 'No file uploaded.'}, status=status.HTTP_400_BAD_REQUEST)

        # File size validation: limit to 25MB
        max_size = 25 * 1024 * 1024
        if uploaded_file.size > max_size:
            return Response({'detail': 'File size exceeds maximum allowable limit of 25MB.'}, status=status.HTTP_400_BAD_REQUEST)

        # File extension validation: block dangerous executables and scripts
        forbidden_extensions = {'.exe', '.bat', '.cmd', '.sh', '.vbs', '.php', '.dll', '.com', '.scr', '.msi'}
        ext = '.' + uploaded_file.name.split('.')[-1].lower() if '.' in uploaded_file.name else ''
        if ext in forbidden_extensions:
            return Response({'detail': f'File extension {ext} is forbidden for security reasons.'}, status=status.HTTP_400_BAD_REQUEST)

        attachment = IssueAttachment.objects.create(
            issue=issue,
            uploader=request.user,
            file=uploaded_file,
            file_name=uploaded_file.name,
            file_size=uploaded_file.size,
            mime_type=uploaded_file.content_type or ''
        )

        IssueHistory.objects.create(
            issue=issue,
            actor=request.user,
            field_name='attachment',
            old_value=None,
            new_value=f"Uploaded {attachment.file_name}"
        )

        return Response({
            'success': True,
            'message': 'File uploaded successfully.',
            'attachment': IssueAttachmentSerializer(attachment, context={'request': request}).data
        }, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=['get'], url_path='epics')
    def epics(self, request):
        """
        Retrieves all epics for a project with aggregated child issues and completion metrics.
        """
        project_id = request.query_params.get('project_id')
        qs = self.get_queryset().filter(issue_type=Issue.IssueType.EPIC)
        if project_id:
            qs = qs.filter(project_id=project_id)
        serializer = EpicSerializer(qs.order_by('-created_at'), many=True)
        return Response(serializer.data)

    @action(detail=False, methods=['get'], url_path='timeline')
    def timeline(self, request):
        """
        Retrieves issues and epics formatted for Gantt / Timeline roadmap visualization.
        """
        project_id = request.query_params.get('project_id')
        qs = self.get_queryset()
        if project_id:
            qs = qs.filter(project_id=project_id)
        serializer = TimelineIssueSerializer(qs.order_by('start_date', 'order_index'), many=True)
        return Response(serializer.data)

    @action(detail=False, methods=['get'], url_path='calendar')
    def calendar(self, request):
        """
        Retrieves tasks with date bounds for monthly/weekly calendar view.
        """
        project_id = request.query_params.get('project_id')
        start_date = request.query_params.get('start_date')
        end_date = request.query_params.get('end_date')

        qs = self.get_queryset().filter(
            models.Q(due_date__isnull=False) | models.Q(start_date__isnull=False)
        )
        if project_id:
            qs = qs.filter(project_id=project_id)
        if start_date:
            qs = qs.filter(models.Q(due_date__gte=start_date) | models.Q(start_date__gte=start_date))
        if end_date:
            qs = qs.filter(models.Q(due_date__lte=end_date) | models.Q(start_date__lte=end_date))

        serializer = IssueListSerializer(qs.order_by('due_date', 'start_date'), many=True)
        return Response(serializer.data)

    @action(detail=True, methods=['post', 'patch'], url_path='assign-epic')
    def assign_epic(self, request, pk=None):
        """
        Assigns or unassigns an issue to a parent Epic with audit logging.
        """
        issue = self.get_object()
        epic_id = request.data.get('epic_id')
        epic = None
        if epic_id:
            epic = Issue.objects.filter(id=epic_id, issue_type=Issue.IssueType.EPIC).first()
            if not epic:
                return Response({'detail': 'Epic not found.'}, status=status.HTTP_404_NOT_FOUND)

        old_epic_key = issue.epic.key if issue.epic else 'None'
        new_epic_key = epic.key if epic else 'None'

        with transaction.atomic():
            issue.epic = epic
            issue.save(update_fields=['epic'])
            IssueHistory.objects.create(
                issue=issue,
                actor=request.user,
                field_name='epic',
                old_value=old_epic_key,
                new_value=new_epic_key
            )

        return Response({
            'success': True,
            'message': f"Assigned {issue.key} to epic {new_epic_key}.",
            'issue': IssueDetailSerializer(issue, context={'request': request}).data
        })

    @action(detail=False, methods=['get'], url_path='activity')
    def activity(self, request):
        """
        Consolidated activity stream across all issues for a project or organization.
        """
        project_id = request.query_params.get('project_id')
        org_id = getattr(request, 'organization_id', None) or request.headers.get('X-Organization-ID')

        qs = IssueHistory.objects.all().select_related('actor', 'issue')
        if project_id:
            qs = qs.filter(issue__project_id=project_id)
        elif org_id:
            qs = qs.filter(issue__organization_id=org_id)

        qs = qs.order_by('-created_at')[:50]
        serializer = IssueActivitySerializer(qs, many=True)
        return Response(serializer.data)
