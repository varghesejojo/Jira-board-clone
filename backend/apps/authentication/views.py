from rest_framework import status, views, permissions
from rest_framework.response import Response
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenRefreshView
from drf_spectacular.utils import extend_schema

from .serializers import (
    UserSerializer,
    RegisterSerializer,
    LoginSerializer,
    ChangePasswordSerializer,
    ForgotPasswordSerializer,
    ResetPasswordSerializer,
    UpdateProfileSerializer,
)
from .services import (
    register_user,
    authenticate_user,
    generate_tokens_for_user,
    change_password,
    request_password_reset,
    reset_password_with_token,
)
from apps.organizations.models import OrganizationMembership

class RegisterView(views.APIView):
    permission_classes = [permissions.AllowAny]

    @extend_schema(request=RegisterSerializer, responses={201: UserSerializer})
    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user, tokens, org = register_user(serializer.validated_data)

        user_data = UserSerializer(user).data
        org_data = None
        if org:
            org_data = {
                'id': str(org.id),
                'name': org.name,
                'slug': org.slug,
                'role': OrganizationMembership.OrgRole.ORG_ADMIN
            }

        return Response({
            'success': True,
            'message': 'Registration successful.',
            'user': user_data,
            'organization': org_data,
            'tokens': tokens,
        }, status=status.HTTP_201_CREATED)


class LoginView(views.APIView):
    permission_classes = [permissions.AllowAny]

    @extend_schema(request=LoginSerializer)
    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        user = authenticate_user(
            email=serializer.validated_data['email'],
            password=serializer.validated_data['password']
        )
        tokens = generate_tokens_for_user(user)

        # Retrieve user organizations
        memberships = OrganizationMembership.objects.filter(
            user=user,
            is_active=True
        ).select_related('organization')

        organizations = [
            {
                'id': str(m.organization.id),
                'name': m.organization.name,
                'slug': m.organization.slug,
                'role': m.role,
                'user_role': m.role,
                'logo_url': m.organization.logo_url,
            }
            for m in memberships
        ]

        return Response({
            'success': True,
            'user': UserSerializer(user).data,
            'organizations': organizations,
            'tokens': tokens,
        })


class LogoutView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        try:
            refresh_token = request.data.get('refresh')
            if refresh_token:
                token = RefreshToken(refresh_token)
                token.blacklist()
            return Response({'success': True, 'message': 'Successfully logged out.'})
        except Exception:
            return Response({'success': True, 'message': 'Logged out.'})


class MeView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(responses={200: UserSerializer})
    def get(self, request):
        memberships = OrganizationMembership.objects.filter(
            user=request.user,
            is_active=True
        ).select_related('organization')

        organizations = [
            {
                'id': str(m.organization.id),
                'name': m.organization.name,
                'slug': m.organization.slug,
                'role': m.role,
                'user_role': m.role,
                'logo_url': m.organization.logo_url,
            }
            for m in memberships
        ]

        return Response({
            'user': UserSerializer(request.user).data,
            'organizations': organizations,
        })

    @extend_schema(request=UpdateProfileSerializer, responses={200: UserSerializer})
    def patch(self, request):
        serializer = UpdateProfileSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response({
            'success': True,
            'user': UserSerializer(request.user).data,
            'message': 'Profile updated successfully.'
        })


class ChangePasswordView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(request=ChangePasswordSerializer)
    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        change_password(
            user=request.user,
            old_password=serializer.validated_data['old_password'],
            new_password=serializer.validated_data['new_password']
        )
        return Response({
            'success': True,
            'message': 'Password changed successfully.'
        })


class ForgotPasswordView(views.APIView):
    permission_classes = [permissions.AllowAny]

    @extend_schema(request=ForgotPasswordSerializer)
    def post(self, request):
        serializer = ForgotPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        request_password_reset(serializer.validated_data['email'])
        return Response({
            'success': True,
            'message': 'If an account exists with this email, password reset instructions have been sent.'
        })


class ResetPasswordView(views.APIView):
    permission_classes = [permissions.AllowAny]

    @extend_schema(request=ResetPasswordSerializer)
    def post(self, request):
        serializer = ResetPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        reset_password_with_token(
            token=serializer.validated_data['token'],
            new_password=serializer.validated_data['new_password'],
        )
        return Response({
            'success': True,
            'message': 'Password has been reset successfully.'
        })
