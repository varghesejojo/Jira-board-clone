from django.contrib.auth import get_user_model, authenticate
from django.core.mail import send_mail
from django.conf import settings
from django.db import transaction
from django.utils import timezone
from django.utils.text import slugify
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework.exceptions import ValidationError, AuthenticationFailed
from apps.organizations.models import Organization, OrganizationMembership
from .models import PasswordResetToken
import uuid

User = get_user_model()

def generate_tokens_for_user(user):
    """Generates JWT access and refresh token pair with custom claims."""
    refresh = RefreshToken.for_user(user)
    refresh['email'] = user.email
    refresh['username'] = user.username
    return {
        'access': str(refresh.access_token),
        'refresh': str(refresh),
    }

@transaction.atomic
def register_user(validated_data):
    """
    Registers a new user, hashes their password, and creates their
    initial organization if provided.
    """
    email = validated_data['email'].lower()
    first_name = validated_data['first_name']
    last_name = validated_data['last_name']
    password = validated_data['password']
    organization_name = validated_data.get('organization_name', '').strip()

    # Generate a unique username from email
    base_username = email.split('@')[0]
    username = base_username
    counter = 1
    while User.objects.filter(username=username).exists():
        username = f"{base_username}{counter}"
        counter += 1

    user = User.objects.create_user(
        username=username,
        email=email,
        first_name=first_name,
        last_name=last_name,
        password=password,
        is_verified=True # Auto-verify default user in development
    )

    created_org = None
    if organization_name:
        base_slug = slugify(organization_name) or 'org'
        org_slug = base_slug
        c = 1
        while Organization.objects.filter(slug=org_slug).exists():
            org_slug = f"{base_slug}-{c}"
            c += 1

        created_org = Organization.objects.create(
            name=organization_name,
            slug=org_slug,
            billing_email=email
        )
        OrganizationMembership.objects.create(
            organization=created_org,
            user=user,
            role=OrganizationMembership.OrgRole.ORG_ADMIN
        )

    tokens = generate_tokens_for_user(user)
    return user, tokens, created_org

def authenticate_user(email, password):
    """Authenticates user via email and password."""
    user = authenticate(username=email.lower(), password=password)
    if not user:
        # Also try matching username
        try:
            user_obj = User.objects.get(email__iexact=email)
            if user_obj.check_password(password):
                user = user_obj
        except User.DoesNotExist:
            pass

    if not user:
        raise AuthenticationFailed("Invalid email or password.")

    if not user.is_active:
        raise AuthenticationFailed("User account is disabled.")

    return user

def change_password(user, old_password, new_password):
    """Changes password for authenticated user."""
    if not user.check_password(old_password):
        raise ValidationError({'old_password': 'Old password does not match.'})
    user.set_password(new_password)
    user.save()


def request_password_reset(email: str) -> None:
    """
    Create a password reset token and email a reset link.
    Always returns without revealing whether the email exists.
    """
    user = User.objects.filter(email__iexact=email.strip().lower()).first()
    if not user or not user.is_active:
        return

    PasswordResetToken.objects.filter(user=user, used_at__isnull=True).update(
        used_at=timezone.now()
    )
    reset = PasswordResetToken.objects.create(user=user)

    frontend_base = getattr(settings, 'FRONTEND_URL', 'http://localhost:5173').rstrip('/')
    reset_url = f"{frontend_base}/reset-password?token={reset.token}"

    send_mail(
        subject='Reset your Jira Clone password',
        message=(
            f'Hi {user.first_name or user.username},\n\n'
            f'Use this link to reset your password (expires in 1 hour):\n{reset_url}\n\n'
            f'If you did not request this, you can ignore this email.\n'
        ),
        from_email=getattr(settings, 'DEFAULT_FROM_EMAIL', 'noreply@jira-clone.local'),
        recipient_list=[user.email],
        fail_silently=False,
    )


@transaction.atomic
def reset_password_with_token(token: str, new_password: str) -> None:
    """Validate a reset token and set a new password."""
    try:
        token_uuid = uuid.UUID(str(token))
    except (ValueError, TypeError):
        raise ValidationError({'token': 'Invalid or expired reset token.'})

    reset = (
        PasswordResetToken.objects.select_related('user')
        .filter(token=token_uuid, used_at__isnull=True)
        .first()
    )
    if not reset or not reset.is_valid:
        raise ValidationError({'token': 'Invalid or expired reset token.'})

    user = reset.user
    user.set_password(new_password)
    user.save(update_fields=['password'])
    reset.used_at = timezone.now()
    reset.save(update_fields=['used_at', 'updated_at'])
