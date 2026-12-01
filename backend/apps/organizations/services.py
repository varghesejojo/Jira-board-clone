import secrets
import string
from django.conf import settings
from django.core.mail import send_mail
from django.db import transaction
from django.utils.text import slugify
from rest_framework.exceptions import ValidationError, PermissionDenied, NotFound
from .models import Organization, OrganizationMembership, OrganizationInvitation
from django.contrib.auth import get_user_model

User = get_user_model()


def send_org_invite_email(invitation, temp_password: str | None = None) -> None:
    """Send invitation / welcome email (captured by Mailpit in local demo)."""
    frontend_base = getattr(settings, 'FRONTEND_URL', 'http://localhost:5173').rstrip('/')
    accept_url = f"{frontend_base}/invite/accept?token={invitation.token}"
    lines = [
        f"You have been invited to join {invitation.organization.name} on Jira Clone.",
        "",
        f"Accept invitation: {accept_url}",
    ]
    if temp_password:
        lines.extend([
            "",
            f"An account was created for you.",
            f"Email: {invitation.email}",
            f"Temporary password: {temp_password}",
            "Please sign in and change your password.",
        ])
    send_mail(
        subject=f"Invitation to {invitation.organization.name}",
        message="\n".join(lines),
        from_email=getattr(settings, 'DEFAULT_FROM_EMAIL', 'noreply@jira-clone.local'),
        recipient_list=[invitation.email],
        fail_silently=False,
    )


def generate_temporary_password(length: int = 16) -> str:
    """Generate a random temporary password that passes Django validators."""
    alphabet = string.ascii_letters + string.digits + '!@#$%'
    while True:
        password = ''.join(secrets.choice(alphabet) for _ in range(length))
        if (
            any(c.islower() for c in password)
            and any(c.isupper() for c in password)
            and any(c.isdigit() for c in password)
        ):
            return password

@transaction.atomic
def create_organization(user, validated_data):
    """Creates a new organization and assigns the creator as ORG_ADMIN."""
    name = validated_data['name'].strip()
    base_slug = slugify(name) or 'org'
    slug = base_slug
    counter = 1
    while Organization.objects.filter(slug=slug).exists():
        slug = f"{base_slug}-{counter}"
        counter += 1

    org = Organization.objects.create(
        name=name,
        slug=slug,
        description=validated_data.get('description', ''),
        website=validated_data.get('website'),
        billing_email=validated_data.get('billing_email', user.email)
    )

    OrganizationMembership.objects.create(
        organization=org,
        user=user,
        role=OrganizationMembership.OrgRole.ORG_ADMIN
    )
    return org

@transaction.atomic
def invite_member(organization, invited_by, email, role):
    """Invites a user by email to join an organization."""
    email = email.lower()

    # Check if user is already an active member
    existing_user = User.objects.filter(email__iexact=email).first()
    if existing_user and OrganizationMembership.objects.filter(
        organization=organization,
        user=existing_user,
        is_active=True
    ).exists():
        raise ValidationError({'email': 'This user is already a member of this organization.'})

    # Check for pending invitation
    existing_invite = OrganizationInvitation.objects.filter(
        organization=organization,
        email=email,
        status=OrganizationInvitation.Status.PENDING
    ).first()

    if existing_invite:
        if not existing_invite.is_expired:
            raise ValidationError({'email': 'An active invitation has already been sent to this email.'})
        existing_invite.status = OrganizationInvitation.Status.EXPIRED
        existing_invite.save()

    invitation = OrganizationInvitation.objects.create(
        organization=organization,
        email=email,
        role=role,
        invited_by=invited_by
    )
    invitation_id = invitation.id
    transaction.on_commit(
        lambda: send_org_invite_email(OrganizationInvitation.objects.get(id=invitation_id))
    )
    return invitation

@transaction.atomic
def accept_invitation(token, user):
    """Accepts an organization invitation and provisions membership."""
    invitation = OrganizationInvitation.objects.filter(token=token).first()
    if not invitation:
        raise NotFound('Invitation not found.')

    if invitation.status == OrganizationInvitation.Status.ACCEPTED:
        existing_membership = OrganizationMembership.objects.filter(
            organization=organization,
            user__email__iexact=invitation.email,
            is_active=True
        ).first()
        if existing_membership:
            return existing_membership

    if invitation.status not in (OrganizationInvitation.Status.PENDING, OrganizationInvitation.Status.ACCEPTED):
        raise ValidationError(f'Invitation is already {invitation.status.lower()}.')

    if invitation.is_expired:
        invitation.status = OrganizationInvitation.Status.EXPIRED
        invitation.save()
        raise ValidationError('This invitation has expired.')

    if user.email.lower() != invitation.email.lower():
        raise ValidationError('This invitation was sent to a different email address.')

    membership, created = OrganizationMembership.objects.get_or_create(
        organization=invitation.organization,
        user=user,
        defaults={
            'role': invitation.role,
            'is_active': True,
            'invited_by': invitation.invited_by
        }
    )
    if not created and not membership.is_active:
        membership.is_active = True
        membership.role = invitation.role
        membership.save()

    invitation.status = OrganizationInvitation.Status.ACCEPTED
    invitation.save()
    return membership

@transaction.atomic
def direct_approve_invitation(organization, invitation_id, actor):
    """
    Directly approves a pending invitation by the organization admin.
    If the invited user exists, activates their membership.
    If the user does not exist yet, auto-provisions their account so
    they can immediately participate in the organization.
    """
    invitation = OrganizationInvitation.objects.filter(
        id=invitation_id,
        organization=organization
    ).first()
    if not invitation:
        raise NotFound('Invitation not found.')

    if invitation.status == OrganizationInvitation.Status.ACCEPTED:
        existing_membership = OrganizationMembership.objects.filter(
            organization=organization,
            user__email__iexact=invitation.email,
            is_active=True
        ).first()
        if existing_membership:
            return existing_membership, False, None

    if invitation.status not in (OrganizationInvitation.Status.PENDING, OrganizationInvitation.Status.ACCEPTED):
        raise ValidationError(f'Invitation is already {invitation.status.lower()}.')

    user_created = False
    temp_password = None
    target_user = User.objects.filter(email__iexact=invitation.email).first()
    if not target_user:
        base_name = invitation.email.split('@')[0]
        clean_uname = "".join(c for c in base_name if c.isalnum() or c in ('_', '-')) or 'user'
        username = clean_uname
        counter = 1
        while User.objects.filter(username=username).exists():
            username = f"{clean_uname}_{counter}"
            counter += 1
        temp_password = generate_temporary_password()
        target_user = User.objects.create_user(
            username=username,
            email=invitation.email.lower(),
            password=temp_password,
            first_name=clean_uname.capitalize(),
            last_name=''
        )
        user_created = True

    membership, created = OrganizationMembership.objects.get_or_create(
        organization=organization,
        user=target_user,
        defaults={
            'role': invitation.role,
            'is_active': True,
            'invited_by': actor
        }
    )
    if not created and not membership.is_active:
        membership.is_active = True
        membership.role = invitation.role
        membership.save()
    elif not created:
        membership.role = invitation.role
        membership.save()

    invitation.status = OrganizationInvitation.Status.ACCEPTED
    invitation.save()
    invitation_id = invitation.id
    password_for_email = temp_password
    transaction.on_commit(
        lambda: send_org_invite_email(
            OrganizationInvitation.objects.get(id=invitation_id),
            temp_password=password_for_email,
        )
    )
    return membership, user_created, temp_password

@transaction.atomic
def cancel_invitation(organization, invitation_id, actor):
    """Cancels or revokes an active invitation."""
    invitation = OrganizationInvitation.objects.filter(
        id=invitation_id,
        organization=organization
    ).first()
    if not invitation:
        raise NotFound('Invitation not found.')

    invitation.status = OrganizationInvitation.Status.REVOKED
    invitation.save()
    return invitation

@transaction.atomic
def update_member_role(organization, membership_id, new_role, actor):
    """Updates a member's role within an organization."""
    membership = OrganizationMembership.objects.filter(
        id=membership_id,
        organization=organization
    ).first()
    if not membership:
        raise NotFound('Member not found.')

    # Prevent demoting the last ORG_ADMIN
    if (membership.role == OrganizationMembership.OrgRole.ORG_ADMIN and
        new_role != OrganizationMembership.OrgRole.ORG_ADMIN):
        admin_count = OrganizationMembership.objects.filter(
            organization=organization,
            role=OrganizationMembership.OrgRole.ORG_ADMIN,
            is_active=True
        ).count()
        if admin_count <= 1:
            raise ValidationError('Organization must have at least one active Admin.')

    membership.role = new_role
    membership.save()
    return membership

@transaction.atomic
def remove_member(organization, membership_id, actor):
    """Removes or deactivates an organization member."""
    membership = OrganizationMembership.objects.filter(
        id=membership_id,
        organization=organization
    ).first()
    if not membership:
        raise NotFound('Member not found.')

    # Prevent removing the last admin
    if membership.role == OrganizationMembership.OrgRole.ORG_ADMIN:
        admin_count = OrganizationMembership.objects.filter(
            organization=organization,
            role=OrganizationMembership.OrgRole.ORG_ADMIN,
            is_active=True
        ).count()
        if admin_count <= 1:
            raise ValidationError('Cannot remove the last active Admin.')

    membership.is_active = False
    membership.save()
