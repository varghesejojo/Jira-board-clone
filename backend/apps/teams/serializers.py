from rest_framework import serializers
from .models import Team, TeamMembership
from apps.authentication.serializers import UserSerializer
from django.contrib.auth import get_user_model

User = get_user_model()

class TeamMembershipSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)

    class Meta:
        model = TeamMembership
        fields = ['id', 'user', 'role', 'created_at']
        read_only_fields = ['id', 'user', 'created_at']


class TeamSerializer(serializers.ModelSerializer):
    lead = UserSerializer(read_only=True)
    member_count = serializers.SerializerMethodField()
    members = TeamMembershipSerializer(source='memberships', many=True, read_only=True)

    class Meta:
        model = Team
        fields = [
            'id',
            'organization',
            'name',
            'description',
            'lead',
            'member_count',
            'members',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'organization', 'member_count', 'members', 'created_at', 'updated_at']

    def get_member_count(self, obj):
        return obj.memberships.count()


class TeamCreateSerializer(serializers.ModelSerializer):
    lead_id = serializers.UUIDField(required=False, allow_null=True)

    class Meta:
        model = Team
        fields = ['name', 'description', 'lead_id']


class AddTeamMemberSerializer(serializers.Serializer):
    user_id = serializers.UUIDField(required=False)
    email = serializers.EmailField(required=False)
    role = serializers.ChoiceField(
        choices=TeamMembership.Role.choices,
        default=TeamMembership.Role.MEMBER
    )

    def validate(self, attrs):
        if not attrs.get('user_id') and not attrs.get('email'):
            raise serializers.ValidationError('Either user_id or email must be provided.')
        return attrs
