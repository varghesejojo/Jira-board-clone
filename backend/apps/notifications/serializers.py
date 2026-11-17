from rest_framework import serializers
from .models import Notification
from apps.authentication.serializers import UserSerializer

class NotificationSerializer(serializers.ModelSerializer):
    actor = UserSerializer(read_only=True)
    target_issue_key = serializers.CharField(source='target_issue.key', read_only=True, allow_null=True)
    target_issue_title = serializers.CharField(source='target_issue.title', read_only=True, allow_null=True)
    target_project_key = serializers.CharField(source='target_project.key', read_only=True, allow_null=True)

    class Meta:
        model = Notification
        fields = [
            'id',
            'actor',
            'notification_type',
            'title',
            'message',
            'target_issue',
            'target_issue_key',
            'target_issue_title',
            'target_project',
            'target_project_key',
            'is_read',
            'read_at',
            'created_at',
        ]
        read_only_fields = fields
