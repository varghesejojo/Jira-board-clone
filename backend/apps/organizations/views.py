from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.response import Response
from drf_spectacular.utils import extend_schema
from .models import Organization, OrganizationMembership, OrganizationInvitation
from .serializers import (
    OrganizationSerializer,
    OrganizationCreateSerializer,
    OrganizationMembershipSerializer,
    InviteMemberSerializer,
    UpdateMemberRoleSerializer,
    OrganizationInvitationSerializer,
    AcceptInvitationSerializer,
)
from .services import (
    create_organization,
    invite_member,
    accept_invitation,
    update_member_role,
    remove_member,
    direct_approve_invitation,
    cancel_invitation,
)
from apps.common.permissions import IsTenantAdmin, IsTenantMember

class OrganizationViewSet(viewsets.ModelViewSet):
    serializer_class = OrganizationSerializer
    permission_classes = [permissions.IsAuthenticated, IsTenantMember]

    def get_queryset(self):
        user = self.request.user
        if user.is_superuser:
            return Organization.objects.all().prefetch_related('memberships')
        return Organization.objects.filter(
            memberships__user=user,
            memberships__is_active=True
        ).prefetch_related('memberships').distinct()

    def get_serializer_class(self):
        if self.action == 'create':
            return OrganizationCreateSerializer
        return OrganizationSerializer

    def perform_create(self, serializer):
        org = create_organization(self.request.user, serializer.validated_data)
        serializer.instance = org

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        self.perform_create(serializer)
        output_serializer = OrganizationSerializer(serializer.instance, context={'request': request})
        return Response({
            'success': True,
            'message': 'Organization created successfully.',
            'organization': output_serializer.data
        }, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['get', 'post'], url_path='members')
    def members(self, request, pk=None):
        org = self.get_object()
        if request.method == 'GET':
            members = OrganizationMembership.objects.filter(
                organization=org,
                is_active=True
            ).select_related('user')
            serializer = OrganizationMembershipSerializer(members, many=True)
            return Response(serializer.data)

        # POST: Invite member (requires admin)
        membership = OrganizationMembership.objects.filter(
            organization=org,
            user=request.user,
            role__in=[OrganizationMembership.OrgRole.ORG_ADMIN, OrganizationMembership.OrgRole.SUPER_ADMIN],
            is_active=True
        ).first()

        if not membership and not request.user.is_superuser:
            return Response({'detail': 'Only organization admins can invite members.'}, status=status.HTTP_403_FORBIDDEN)

        invite_serializer = InviteMemberSerializer(data=request.data)
        invite_serializer.is_valid(raise_exception=True)
        invitation = invite_member(
            organization=org,
            invited_by=request.user,
            email=invite_serializer.validated_data['email'],
            role=invite_serializer.validated_data['role']
        )
        return Response({
            'success': True,
            'message': f"Invitation sent to {invitation.email}.",
            'invitation': OrganizationInvitationSerializer(invitation).data
        }, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['patch', 'delete'], url_path='members/(?P<member_id>[^/.]+)')
    def member_detail(self, request, pk=None, member_id=None):
        org = self.get_object()
        # Admin check
        is_admin = OrganizationMembership.objects.filter(
            organization=org,
            user=request.user,
            role__in=[OrganizationMembership.OrgRole.ORG_ADMIN, OrganizationMembership.OrgRole.SUPER_ADMIN],
            is_active=True
        ).exists() or request.user.is_superuser

        if not is_admin:
            return Response({'detail': 'Only organization admins can manage members.'}, status=status.HTTP_403_FORBIDDEN)

        if request.method == 'PATCH':
            role_serializer = UpdateMemberRoleSerializer(data=request.data)
            role_serializer.is_valid(raise_exception=True)
            updated_member = update_member_role(
                organization=org,
                membership_id=member_id,
                new_role=role_serializer.validated_data['role'],
                actor=request.user
            )
            return Response({
                'success': True,
                'message': 'Member role updated.',
                'member': OrganizationMembershipSerializer(updated_member).data
            })

        if request.method == 'DELETE':
            remove_member(organization=org, membership_id=member_id, actor=request.user)
            return Response({'success': True, 'message': 'Member removed from organization.'})

    @action(detail=True, methods=['get'], url_path='invitations')
    def invitations(self, request, pk=None):
        org = self.get_object()
        invites = OrganizationInvitation.objects.filter(
            organization=org,
            status=OrganizationInvitation.Status.PENDING
        )
        return Response(OrganizationInvitationSerializer(invites, many=True).data)

    @action(detail=True, methods=['post'], url_path='invitations/(?P<invitation_id>[^/.]+)/approve')
    def approve_invitation(self, request, pk=None, invitation_id=None):
        org = self.get_object()
        is_admin = OrganizationMembership.objects.filter(
            organization=org,
            user=request.user,
            role__in=[OrganizationMembership.OrgRole.ORG_ADMIN, OrganizationMembership.OrgRole.SUPER_ADMIN],
            is_active=True
        ).exists() or request.user.is_superuser

        if not is_admin:
            return Response({'detail': 'Only organization admins can approve invitations.'}, status=status.HTTP_403_FORBIDDEN)

        membership, user_created, temp_password = direct_approve_invitation(
            org, invitation_id, request.user
        )
        if user_created and temp_password:
            msg = (
                f"Invitation approved! Account provisioned for {membership.user.email}. "
                f"Temporary password: {temp_password}"
            )
        else:
            msg = f"Invitation approved! {membership.user.email} is now an active member."

        return Response({
            'success': True,
            'message': msg,
            'temp_password': temp_password if user_created else None,
            'member': OrganizationMembershipSerializer(membership).data
        })

    @action(detail=True, methods=['delete'], url_path='invitations/(?P<invitation_id>[^/.]+)')
    def cancel_invitation(self, request, pk=None, invitation_id=None):
        org = self.get_object()
        is_admin = OrganizationMembership.objects.filter(
            organization=org,
            user=request.user,
            role__in=[OrganizationMembership.OrgRole.ORG_ADMIN, OrganizationMembership.OrgRole.SUPER_ADMIN],
            is_active=True
        ).exists() or request.user.is_superuser

        if not is_admin:
            return Response({'detail': 'Only organization admins can cancel invitations.'}, status=status.HTTP_403_FORBIDDEN)

        cancel_invitation(org, invitation_id, request.user)
        return Response({'success': True, 'message': 'Invitation cancelled successfully.'})


class InvitationViewSet(viewsets.ViewSet):
    def get_permissions(self):
        if self.action == 'info':
            return [permissions.AllowAny()]
        return [permissions.IsAuthenticated()]

    @action(detail=False, methods=['get'], url_path='info')
    def info(self, request):
        token = request.query_params.get('token')
        if not token:
            return Response({'detail': 'Token parameter is required.'}, status=status.HTTP_400_BAD_REQUEST)

        invitation = OrganizationInvitation.objects.filter(token=token).select_related('organization', 'invited_by').first()
        if not invitation:
            return Response({'detail': 'Invalid or expired invitation token.'}, status=status.HTTP_404_NOT_FOUND)

        data = OrganizationInvitationSerializer(invitation).data
        data['organization_name'] = invitation.organization.name
        data['organization_slug'] = invitation.organization.slug
        data['is_expired'] = invitation.is_expired
        return Response(data)

    @action(detail=False, methods=['post'], url_path='accept')
    def accept(self, request):
        serializer = AcceptInvitationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        membership = accept_invitation(
            token=serializer.validated_data['token'],
            user=request.user
        )
        return Response({
            'success': True,
            'message': f"You have joined {membership.organization.name} successfully.",
            'organization': OrganizationSerializer(membership.organization, context={'request': request}).data
        })
