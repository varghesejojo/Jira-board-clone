from rest_framework import serializers
from .models import Sprint
from apps.issues.models import Issue

class SprintSerializer(serializers.ModelSerializer):
    project_key = serializers.CharField(source='project.key', read_only=True)
    project_name = serializers.CharField(source='project.name', read_only=True)
    total_issues = serializers.SerializerMethodField()
    total_story_points = serializers.SerializerMethodField()
    todo_story_points = serializers.SerializerMethodField()
    in_progress_story_points = serializers.SerializerMethodField()
    done_story_points = serializers.SerializerMethodField()

    class Meta:
        model = Sprint
        fields = [
            'id',
            'organization',
            'project',
            'project_key',
            'project_name',
            'name',
            'goal',
            'status',
            'start_date',
            'end_date',
            'sequence',
            'total_issues',
            'total_story_points',
            'todo_story_points',
            'in_progress_story_points',
            'done_story_points',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'sequence', 'created_at', 'updated_at']

    def get_total_issues(self, obj):
        return obj.issues.count()

    def get_total_story_points(self, obj):
        issues = obj.issues.all()
        return sum(i.story_points or 0 for i in issues)

    def get_todo_story_points(self, obj):
        issues = obj.issues.filter(status__category='TODO')
        return sum(i.story_points or 0 for i in issues)

    def get_in_progress_story_points(self, obj):
        issues = obj.issues.filter(status__category='IN_PROGRESS')
        return sum(i.story_points or 0 for i in issues)

    def get_done_story_points(self, obj):
        issues = obj.issues.filter(status__category='DONE')
        return sum(i.story_points or 0 for i in issues)


class SprintCreateSerializer(serializers.ModelSerializer):
    project_id = serializers.UUIDField(write_only=True)

    class Meta:
        model = Sprint
        fields = [
            'id',
            'project_id',
            'name',
            'goal',
            'start_date',
            'end_date',
        ]
        read_only_fields = ['id']


class SprintUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Sprint
        fields = [
            'name',
            'goal',
            'status',
            'start_date',
            'end_date',
        ]
