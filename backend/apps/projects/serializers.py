from rest_framework import serializers
from .models import Project, ProjectMembership
from apps.authentication.serializers import UserSerializer
from django.contrib.auth import get_user_model

User = get_user_model()

class ProjectMembershipSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)

    class Meta:
        model = ProjectMembership
        fields = ['id', 'user', 'role', 'is_starred', 'created_at']
        read_only_fields = ['id', 'user', 'created_at']


class ProjectSerializer(serializers.ModelSerializer):
    lead = UserSerializer(read_only=True)
    member_count = serializers.SerializerMethodField()
    user_role = serializers.SerializerMethodField()
    is_starred = serializers.SerializerMethodField()

    class Meta:
        model = Project
        fields = [
            'id',
            'organization',
            'name',
            'key',
            'project_type',
            'description',
            'lead',
            'priority',
            'status',
            'start_date',
            'end_date',
            'avatar_url',
            'current_issue_sequence',
            'member_count',
            'user_role',
            'is_starred',
            'created_at',
            'updated_at',
        ]
        read_only_fields = [
            'id',
            'organization',
            'current_issue_sequence',
            'member_count',
            'user_role',
            'is_starred',
            'created_at',
            'updated_at',
        ]

    def get_member_count(self, obj):
        return obj.memberships.count()

    def get_user_role(self, obj):
        request = self.context.get('request')
        if request and request.user.is_authenticated:
            m = obj.memberships.filter(user=request.user).first()
            return m.role if m else None
        return None

    def get_is_starred(self, obj):
        request = self.context.get('request')
        if request and request.user.is_authenticated:
            m = obj.memberships.filter(user=request.user).first()
            return m.is_starred if m else False
        return False


class ProjectCreateSerializer(serializers.ModelSerializer):
    lead_id = serializers.UUIDField(required=False, allow_null=True)
    key = serializers.CharField(required=False, allow_blank=True, default='')

    class Meta:
        model = Project
        fields = [
            'name',
            'key',
            'project_type',
            'description',
            'priority',
            'start_date',
            'end_date',
            'avatar_url',
            'lead_id',
        ]

    def validate_lead_id(self, value):
        if value and not User.objects.filter(id=value).exists():
            raise serializers.ValidationError("Assigned project lead does not exist.")
        return value


class ProjectUpdateSerializer(serializers.ModelSerializer):
    lead_id = serializers.UUIDField(required=False, allow_null=True)

    class Meta:
        model = Project
        fields = [
            'name',
            'description',
            'priority',
            'status',
            'start_date',
            'end_date',
            'avatar_url',
            'lead_id',
        ]

    def update(self, instance, validated_data):
        lead_id = validated_data.pop('lead_id', None)
        if lead_id is not None:
            instance.lead = User.objects.filter(id=lead_id).first()
        return super().update(instance, validated_data)


class AddProjectMemberSerializer(serializers.Serializer):
    user_id = serializers.UUIDField(required=False)
    email = serializers.EmailField(required=False)
    role = serializers.ChoiceField(
        choices=ProjectMembership.Role.choices,
        default=ProjectMembership.Role.DEVELOPER
    )

    def validate(self, attrs):
        if not attrs.get('user_id') and not attrs.get('email'):
            raise serializers.ValidationError('Either user_id or email must be provided.')
        return attrs


class UpdateProjectMemberRoleSerializer(serializers.Serializer):
    role = serializers.ChoiceField(choices=ProjectMembership.Role.choices)
