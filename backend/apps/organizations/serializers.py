from rest_framework import serializers
from .models import Organization, OrganizationMembership, OrganizationInvitation
from apps.authentication.serializers import UserSerializer

class OrganizationSerializer(serializers.ModelSerializer):
    member_count = serializers.SerializerMethodField()
    user_role = serializers.SerializerMethodField()
    role = serializers.SerializerMethodField()

    class Meta:
        model = Organization
        fields = [
            'id',
            'name',
            'slug',
            'description',
            'logo_url',
            'website',
            'billing_email',
            'subscription_tier',
            'is_active',
            'settings',
            'created_at',
            'member_count',
            'user_role',
            'role',
        ]
        read_only_fields = ['id', 'slug', 'created_at', 'member_count', 'user_role', 'role']

    def get_member_count(self, obj):
        return obj.memberships.filter(is_active=True).count()

    def get_user_role(self, obj):
        request = self.context.get('request')
        if request and request.user.is_authenticated:
            m = obj.memberships.filter(user=request.user, is_active=True).first()
            return m.role if m else None
        return None

    def get_role(self, obj):
        return self.get_user_role(obj)


class OrganizationCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Organization
        fields = ['name', 'description', 'website', 'billing_email']


class OrganizationMembershipSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)

    class Meta:
        model = OrganizationMembership
        fields = [
            'id',
            'organization',
            'user',
            'role',
            'is_active',
            'created_at',
        ]
        read_only_fields = ['id', 'organization', 'user', 'created_at']


class InviteMemberSerializer(serializers.Serializer):
    email = serializers.EmailField(required=True)
    role = serializers.ChoiceField(
        choices=OrganizationMembership.OrgRole.choices,
        default=OrganizationMembership.OrgRole.MEMBER
    )


class UpdateMemberRoleSerializer(serializers.Serializer):
    role = serializers.ChoiceField(choices=OrganizationMembership.OrgRole.choices)


class OrganizationInvitationSerializer(serializers.ModelSerializer):
    invited_by_name = serializers.CharField(source='invited_by.get_full_name', read_only=True)

    class Meta:
        model = OrganizationInvitation
        fields = [
            'id',
            'email',
            'role',
            'status',
            'invited_by_name',
            'token',
            'created_at',
            'expires_at',
        ]
        read_only_fields = ['id', 'token', 'created_at', 'expires_at', 'status']


class AcceptInvitationSerializer(serializers.Serializer):
    token = serializers.UUIDField(required=True)
