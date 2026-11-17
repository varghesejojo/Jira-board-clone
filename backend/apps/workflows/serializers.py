from rest_framework import serializers
from .models import WorkflowStatus, Board, BoardColumn

class WorkflowStatusSerializer(serializers.ModelSerializer):
    class Meta:
        model = WorkflowStatus
        fields = [
            'id',
            'organization',
            'project',
            'name',
            'category',
            'color',
            'order_index',
            'is_default',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']


class BoardColumnSerializer(serializers.ModelSerializer):
    status_details = WorkflowStatusSerializer(source='status', read_only=True)
    status_id = serializers.UUIDField(write_only=True, required=False)

    class Meta:
        model = BoardColumn
        fields = [
            'id',
            'board',
            'name',
            'status',
            'status_id',
            'status_details',
            'order_index',
            'wip_limit',
            'created_at',
        ]
        read_only_fields = ['id', 'board', 'created_at']


class BoardSerializer(serializers.ModelSerializer):
    columns = BoardColumnSerializer(many=True, read_only=True)
    project_key = serializers.CharField(source='project.key', read_only=True)
    project_name = serializers.CharField(source='project.name', read_only=True)

    class Meta:
        model = Board
        fields = [
            'id',
            'organization',
            'project',
            'project_key',
            'project_name',
            'name',
            'board_type',
            'config',
            'is_default',
            'columns',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']


class BoardCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Board
        fields = [
            'id',
            'project',
            'name',
            'board_type',
            'config',
            'is_default',
        ]
        read_only_fields = ['id']


class BoardColumnUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = BoardColumn
        fields = [
            'name',
            'order_index',
            'wip_limit',
        ]
