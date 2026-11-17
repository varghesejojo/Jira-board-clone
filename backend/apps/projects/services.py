import re
from django.db import transaction
from rest_framework.exceptions import ValidationError, NotFound
from .models import Project, ProjectMembership
from apps.organizations.models import OrganizationMembership

def generate_project_key(name: str, organization) -> str:
    """
    Auto-generates a unique 2-4 uppercase letter project key from the name.
    Example: 'Mobile Application' -> 'MA' or 'MOB'
    """
    # Clean words
    words = re.findall(r'[a-zA-Z0-9]+', name)
    if not words:
        base_key = 'PROJ'
    elif len(words) == 1:
        base_key = words[0][:4].upper()
    else:
        # Take first letters of first 3 words
        base_key = ''.join([w[0] for w in words[:4]]).upper()

    if len(base_key) < 2:
        base_key = (base_key + 'X')[:2]

    key = base_key
    counter = 1
    while Project.objects.filter(organization=organization, key=key).exists():
        key = f"{base_key[:3]}{counter}"
        counter += 1

    return key

@transaction.atomic
def create_project(user, organization, validated_data):
    """
    Creates a new project scoped to the organization,
    assigns the lead, and creates the initial ProjectManager membership.
    """
    name = validated_data['name'].strip()
    key = validated_data.get('key', '').strip().upper()
    if not key:
        key = generate_project_key(name, organization)
    else:
        # Validate alphanumeric key format
        if not re.match(r'^[A-Z0-9]{2,10}$', key):
            raise ValidationError({'key': 'Project key must be 2-10 uppercase alphanumeric characters.'})
        if Project.objects.filter(organization=organization, key=key).exists():
            raise ValidationError({'key': f"Project key '{key}' already exists in this organization."})

    lead = validated_data.get('lead') or user

    project = Project.objects.create(
        organization=organization,
        name=name,
        key=key,
        project_type=validated_data.get('project_type', Project.ProjectType.SCRUM),
        description=validated_data.get('description', ''),
        lead=lead,
        priority=validated_data.get('priority', Project.Priority.MEDIUM),
        start_date=validated_data.get('start_date'),
        end_date=validated_data.get('end_date'),
        avatar_url=validated_data.get('avatar_url')
    )

    # Assign creator as Project Manager
    ProjectMembership.objects.create(
        project=project,
        user=user,
        role=ProjectMembership.Role.PROJECT_MANAGER,
        is_starred=True
    )

    # If lead is different from user, also add lead
    if lead != user:
        ProjectMembership.objects.get_or_create(
            project=project,
            user=lead,
            defaults={'role': ProjectMembership.Role.PROJECT_MANAGER}
        )

    return project

@transaction.atomic
def add_project_member(project, user, role):
    """Adds or updates a member in a project."""
    # Ensure user is part of the organization
    is_org_member = OrganizationMembership.objects.filter(
        organization=project.organization,
        user=user,
        is_active=True
    ).exists()
    if not is_org_member:
        raise ValidationError('User must be an active member of this organization before joining a project.')

    membership, created = ProjectMembership.objects.get_or_create(
        project=project,
        user=user,
        defaults={'role': role}
    )
    if not created:
        membership.role = role
        membership.save()
    return membership

@transaction.atomic
def update_project_member_role(project, membership_id, new_role):
    """Updates the project-level role of a member."""
    membership = ProjectMembership.objects.filter(id=membership_id, project=project).first()
    if not membership:
        raise NotFound('Project member not found.')
    membership.role = new_role
    membership.save()
    return membership

@transaction.atomic
def remove_project_member(project, membership_id):
    """Removes a member from a project."""
    membership = ProjectMembership.objects.filter(id=membership_id, project=project).first()
    if not membership:
        raise NotFound('Project member not found.')
    membership.delete()
