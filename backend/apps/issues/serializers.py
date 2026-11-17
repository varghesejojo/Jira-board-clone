from rest_framework import serializers
from .models import (
    Issue,
    IssueComment,
    IssueAttachment,
    IssueWorklog,
    IssueHistory,
    IssueLink,
)
from apps.authentication.serializers import UserSerializer
from apps.workflows.serializers import WorkflowStatusSerializer
from apps.workflows.models import WorkflowStatus
from apps.projects.models import Project
from django.contrib.auth import get_user_model

User = get_user_model()

class IssueCommentSerializer(serializers.ModelSerializer):
    author = UserSerializer(read_only=True)

    class Meta:
        model = IssueComment
        fields = ['id', 'author', 'content', 'mentions', 'created_at']
        read_only_fields = ['id', 'author', 'mentions', 'created_at']


class IssueAttachmentSerializer(serializers.ModelSerializer):
    uploader = UserSerializer(read_only=True)
    file_url = serializers.SerializerMethodField()

    class Meta:
        model = IssueAttachment
        fields = ['id', 'uploader', 'file', 'file_url', 'file_name', 'file_size', 'mime_type', 'created_at']
        read_only_fields = ['id', 'uploader', 'file_url', 'created_at']

    def get_file_url(self, obj):
        request = self.context.get('request')
        if obj.file and hasattr(obj.file, 'url'):
            return request.build_absolute_uri(obj.file.url) if request else obj.file.url
        return None


class IssueWorklogSerializer(serializers.ModelSerializer):
    author = UserSerializer(read_only=True)

    class Meta:
        model = IssueWorklog
        fields = ['id', 'author', 'time_spent_minutes', 'description', 'started_at', 'created_at']
        read_only_fields = ['id', 'author', 'created_at']


class IssueHistorySerializer(serializers.ModelSerializer):
    actor = UserSerializer(read_only=True)

    class Meta:
        model = IssueHistory
        fields = ['id', 'actor', 'field_name', 'old_value', 'new_value', 'created_at']
        read_only_fields = ['id', 'actor', 'created_at']


class IssueActivitySerializer(serializers.ModelSerializer):
    actor = UserSerializer(read_only=True)
    issue_id = serializers.UUIDField(source='issue.id', read_only=True)
    issue_key = serializers.CharField(source='issue.key', read_only=True)
    issue_title = serializers.CharField(source='issue.title', read_only=True)

    class Meta:
        model = IssueHistory
        fields = [
            'id',
            'actor',
            'issue_id',
            'issue_key',
            'issue_title',
            'field_name',
            'old_value',
            'new_value',
            'created_at',
        ]
        read_only_fields = ['id', 'actor', 'issue_id', 'issue_key', 'issue_title', 'created_at']


class IssueLinkSerializer(serializers.ModelSerializer):
    source_key = serializers.CharField(source='source_issue.key', read_only=True)
    target_key = serializers.CharField(source='target_issue.key', read_only=True)
    target_title = serializers.CharField(source='target_issue.title', read_only=True)
    target_status = WorkflowStatusSerializer(source='target_issue.status', read_only=True)

    class Meta:
        model = IssueLink
        fields = ['id', 'source_issue', 'target_issue', 'source_key', 'target_key', 'target_title', 'target_status', 'link_type']
        read_only_fields = ['id', 'source_key', 'target_key', 'target_title', 'target_status']


class IssueListSerializer(serializers.ModelSerializer):
    status = WorkflowStatusSerializer(read_only=True)
    assignee = UserSerializer(read_only=True)
    project_key = serializers.CharField(source='project.key', read_only=True)
    sprint_name = serializers.CharField(source='sprint.name', read_only=True, allow_null=True)
    epic_key = serializers.CharField(source='epic.key', read_only=True, allow_null=True)
    epic_color = serializers.CharField(source='epic.color', read_only=True, allow_null=True)
    subtask_count = serializers.SerializerMethodField()

    class Meta:
        model = Issue
        fields = [
            'id',
            'key',
            'project',
            'project_key',
            'title',
            'issue_type',
            'status',
            'priority',
            'assignee',
            'epic',
            'epic_key',
            'epic_color',
            'sprint',
            'sprint_name',
            'story_points',
            'start_date',
            'due_date',
            'color',
            'order_index',
            'subtask_count',
            'created_at',
            'updated_at',
        ]

    def get_subtask_count(self, obj):
        return obj.subtasks.count()


class IssueDetailSerializer(serializers.ModelSerializer):
    status = WorkflowStatusSerializer(read_only=True)
    assignee = UserSerializer(read_only=True)
    reporter = UserSerializer(read_only=True)
    project_key = serializers.CharField(source='project.key', read_only=True)
    project_name = serializers.CharField(source='project.name', read_only=True)
    parent_key = serializers.CharField(source='parent.key', read_only=True)
    epic_key = serializers.CharField(source='epic.key', read_only=True)
    epic_color = serializers.CharField(source='epic.color', read_only=True, allow_null=True)
    sprint_name = serializers.CharField(source='sprint.name', read_only=True, allow_null=True)
    subtasks = IssueListSerializer(many=True, read_only=True)
    comments = IssueCommentSerializer(many=True, read_only=True)
    attachments = IssueAttachmentSerializer(many=True, read_only=True)
    worklogs = IssueWorklogSerializer(many=True, read_only=True)
    history = IssueHistorySerializer(many=True, read_only=True)
    source_links = IssueLinkSerializer(many=True, read_only=True)

    class Meta:
        model = Issue
        fields = [
            'id',
            'key',
            'project',
            'project_key',
            'project_name',
            'title',
            'description',
            'issue_type',
            'status',
            'priority',
            'assignee',
            'reporter',
            'parent',
            'parent_key',
            'epic',
            'epic_key',
            'epic_color',
            'sprint',
            'sprint_name',
            'story_points',
            'estimated_minutes',
            'logged_minutes',
            'start_date',
            'due_date',
            'color',
            'labels',
            'order_index',
            'subtasks',
            'comments',
            'attachments',
            'worklogs',
            'history',
            'source_links',
            'created_at',
            'updated_at',
        ]


class IssueCreateSerializer(serializers.ModelSerializer):
    project_id = serializers.UUIDField(required=True)
    status_id = serializers.UUIDField(required=False, allow_null=True)
    assignee_id = serializers.UUIDField(required=False, allow_null=True)
    parent_id = serializers.UUIDField(required=False, allow_null=True)
    epic_id = serializers.UUIDField(required=False, allow_null=True)
    sprint_id = serializers.UUIDField(required=False, allow_null=True)

    class Meta:
        model = Issue
        fields = [
            'project_id',
            'title',
            'description',
            'issue_type',
            'status_id',
            'priority',
            'assignee_id',
            'parent_id',
            'epic_id',
            'sprint_id',
            'story_points',
            'estimated_minutes',
            'start_date',
            'due_date',
            'color',
            'labels',
        ]


class IssueUpdateSerializer(serializers.ModelSerializer):
    status_id = serializers.UUIDField(required=False, allow_null=True)
    assignee_id = serializers.UUIDField(required=False, allow_null=True)
    parent_id = serializers.UUIDField(required=False, allow_null=True)
    epic_id = serializers.UUIDField(required=False, allow_null=True)
    sprint_id = serializers.UUIDField(required=False, allow_null=True)

    class Meta:
        model = Issue
        fields = [
            'title',
            'description',
            'issue_type',
            'status_id',
            'priority',
            'assignee_id',
            'parent_id',
            'epic_id',
            'sprint_id',
            'story_points',
            'estimated_minutes',
            'start_date',
            'due_date',
            'color',
            'labels',
            'order_index',
        ]


class EpicChildIssueSerializer(serializers.ModelSerializer):
    status = WorkflowStatusSerializer(read_only=True)
    assignee = UserSerializer(read_only=True)

    class Meta:
        model = Issue
        fields = [
            'id',
            'key',
            'title',
            'issue_type',
            'status',
            'priority',
            'assignee',
            'story_points',
            'due_date',
        ]


class EpicSerializer(serializers.ModelSerializer):
    status = WorkflowStatusSerializer(read_only=True)
    assignee = UserSerializer(read_only=True)
    child_issues = serializers.SerializerMethodField()
    total_issues = serializers.SerializerMethodField()
    completed_issues = serializers.SerializerMethodField()
    progress_percentage = serializers.SerializerMethodField()
    total_story_points = serializers.SerializerMethodField()
    completed_story_points = serializers.SerializerMethodField()

    class Meta:
        model = Issue
        fields = [
            'id',
            'key',
            'project',
            'title',
            'description',
            'issue_type',
            'status',
            'priority',
            'assignee',
            'start_date',
            'due_date',
            'color',
            'child_issues',
            'total_issues',
            'completed_issues',
            'progress_percentage',
            'total_story_points',
            'completed_story_points',
            'created_at',
            'updated_at',
        ]

    def get_child_issues(self, obj):
        children = obj.epic_issues.all().select_related('status', 'assignee')
        return EpicChildIssueSerializer(children, many=True).data

    def get_total_issues(self, obj):
        return obj.epic_issues.count()

    def get_completed_issues(self, obj):
        return obj.epic_issues.filter(status__category='DONE').count()

    def get_progress_percentage(self, obj):
        total = obj.epic_issues.count()
        if total == 0:
            return 0.0
        done = obj.epic_issues.filter(status__category='DONE').count()
        return round((done / total) * 100, 1)

    def get_total_story_points(self, obj):
        return sum(i.story_points or 0 for i in obj.epic_issues.all())

    def get_completed_story_points(self, obj):
        return sum(i.story_points or 0 for i in obj.epic_issues.filter(status__category='DONE'))


class TimelineIssueSerializer(serializers.ModelSerializer):
    status_name = serializers.CharField(source='status.name', read_only=True)
    status_category = serializers.CharField(source='status.category', read_only=True)
    status_color = serializers.CharField(source='status.color', read_only=True)
    assignee_name = serializers.SerializerMethodField()
    epic_key = serializers.CharField(source='epic.key', read_only=True, allow_null=True)
    epic_title = serializers.CharField(source='epic.title', read_only=True, allow_null=True)
    epic_color = serializers.CharField(source='epic.color', read_only=True, allow_null=True)
    sprint_name = serializers.CharField(source='sprint.name', read_only=True, allow_null=True)
    dependencies = serializers.SerializerMethodField()

    class Meta:
        model = Issue
        fields = [
            'id',
            'key',
            'title',
            'issue_type',
            'status',
            'status_name',
            'status_category',
            'status_color',
            'priority',
            'assignee',
            'assignee_name',
            'start_date',
            'due_date',
            'color',
            'story_points',
            'epic',
            'epic_key',
            'epic_title',
            'epic_color',
            'sprint',
            'sprint_name',
            'dependencies',
        ]

    def get_assignee_name(self, obj):
        if obj.assignee:
            return f"{obj.assignee.first_name} {obj.assignee.last_name}".strip() or obj.assignee.username
        return 'Unassigned'

    def get_dependencies(self, obj):
        # Return list of target issues that this issue blocks or relates to
        return [
            {
                'target_id': str(link.target_issue.id),
                'target_key': link.target_issue.key,
                'link_type': link.link_type,
            }
            for link in obj.source_links.all()
        ]


class IssueReorderSerializer(serializers.Serializer):
    status_id = serializers.UUIDField(required=False, allow_null=True)
    sprint_id = serializers.UUIDField(required=False, allow_null=True)
    order_index = serializers.FloatField(required=False)


class BulkIssueReorderItemSerializer(serializers.Serializer):
    id = serializers.UUIDField(required=True)
    order_index = serializers.FloatField(required=True)
    status_id = serializers.UUIDField(required=False, allow_null=True)
    sprint_id = serializers.UUIDField(required=False, allow_null=True)


class CreateCommentSerializer(serializers.Serializer):
    content = serializers.CharField(required=True)


class CreateWorklogSerializer(serializers.Serializer):
    time_spent_minutes = serializers.IntegerField(min_value=1, required=True)
    description = serializers.CharField(required=False, allow_blank=True, default='')


class CreateLinkSerializer(serializers.Serializer):
    target_issue_id = serializers.UUIDField(required=True)
    link_type = serializers.ChoiceField(choices=IssueLink.LinkType.choices)
