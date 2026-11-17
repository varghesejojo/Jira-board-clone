from django.contrib.auth import get_user_model, authenticate
from django.db import transaction
from django.utils.text import slugify
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework.exceptions import ValidationError, AuthenticationFailed
from apps.organizations.models import Organization, OrganizationMembership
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
