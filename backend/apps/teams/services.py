from django.db import transaction
from rest_framework.exceptions import ValidationError, NotFound
from .models import Team, TeamMembership
from apps.organizations.models import OrganizationMembership

@transaction.atomic
def create_team(user, organization, validated_data):
    """Creates a new team scoped to the organization."""
    name = validated_data['name'].strip()
    if Team.objects.filter(organization=organization, name__iexact=name).exists():
        raise ValidationError({'name': f"A team named '{name}' already exists in this organization."})

    lead = validated_data.get('lead') or user
    team = Team.objects.create(
        organization=organization,
        name=name,
        description=validated_data.get('description', ''),
        lead=lead
    )

    # Assign lead as LEAD member
    TeamMembership.objects.create(
        team=team,
        user=lead,
        role=TeamMembership.Role.LEAD
    )

    if user != lead:
        TeamMembership.objects.create(
            team=team,
            user=user,
            role=TeamMembership.Role.MEMBER
        )

    return team

@transaction.atomic
def add_team_member(team, user, role):
    """Adds a member to the team."""
    is_org_member = OrganizationMembership.objects.filter(
        organization=team.organization,
        user=user,
        is_active=True
    ).exists()
    if not is_org_member:
        raise ValidationError('User must belong to this organization before joining a team.')

    membership, created = TeamMembership.objects.get_or_create(
        team=team,
        user=user,
        defaults={'role': role}
    )
    if not created:
        membership.role = role
        membership.save()
    return membership

@transaction.atomic
def remove_team_member(team, membership_id):
    """Removes a member from the team."""
    membership = TeamMembership.objects.filter(id=membership_id, team=team).first()
    if not membership:
        raise NotFound('Team member not found.')
    membership.delete()
