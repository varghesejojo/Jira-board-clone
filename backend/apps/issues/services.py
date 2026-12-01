import re
from django.db import models, transaction
from rest_framework.exceptions import ValidationError, NotFound
from .models import (
    Issue,
    IssueComment,
    IssueAttachment,
    IssueWorklog,
    IssueHistory,
    IssueLink,
)
from apps.projects.models import Project
from apps.workflows.models import WorkflowStatus
from apps.workflows.services import ensure_project_workflow_statuses
from django.contrib.auth import get_user_model

User = get_user_model()

@transaction.atomic
def create_issue(user, project, validated_data):
    """
    Creates an issue with atomic sequence locking (WEB-1, WEB-2),
    assigns default status if omitted, and logs initial audit history.
    """
    # Obtain exclusive lock on Project row to guarantee continuous sequence without collision
    locked_project = Project.objects.select_for_update().get(id=project.id)
    locked_project.current_issue_sequence += 1
    issue_key = f"{locked_project.key}-{locked_project.current_issue_sequence}"
    locked_project.save(update_fields=['current_issue_sequence'])

    # Determine status
    status_obj = validated_data.get('status')
    if not status_obj:
        statuses = ensure_project_workflow_statuses(locked_project)
        status_obj = statuses.filter(is_default=True).first() or statuses.first()

    assignee = validated_data.get('assignee')
    reporter = validated_data.get('reporter') or user

    # Max order index for column positioning
    max_order = Issue.objects.filter(project=locked_project, status=status_obj).aggregate(
        models.Max('order_index')
    )['order_index__max'] or 65535.0

    issue = Issue.objects.create(
        organization=locked_project.organization,
        project=locked_project,
        key=issue_key,
        title=validated_data['title'],
        description=validated_data.get('description', ''),
        issue_type=validated_data.get('issue_type', Issue.IssueType.TASK),
        status=status_obj,
        priority=validated_data.get('priority', Issue.Priority.MEDIUM),
        assignee=assignee,
        reporter=reporter,
        parent=validated_data.get('parent'),
        epic=validated_data.get('epic'),
        sprint=validated_data.get('sprint'),
        story_points=validated_data.get('story_points'),
        estimated_minutes=validated_data.get('estimated_minutes'),
        start_date=validated_data.get('start_date'),
        due_date=validated_data.get('due_date'),
        color=validated_data.get('color', ''),
        labels=validated_data.get('labels', []),
        order_index=max_order + 1000.0
    )

    # Record creation in audit log
    IssueHistory.objects.create(
        issue=issue,
        actor=user,
        field_name='issue',
        old_value=None,
        new_value=f"Created {issue.issue_type.lower()} {issue.key}"
    )

    return issue

@transaction.atomic
def update_issue(issue, user, validated_data):
    """
    Updates issue fields and records precise change history.
    """
    fields_to_track = [
        ('title', 'title'),
        ('description', 'description'),
        ('status', 'status'),
        ('priority', 'priority'),
        ('assignee', 'assignee'),
        ('sprint', 'sprint'),
        ('story_points', 'story_points'),
        ('start_date', 'start_date'),
        ('due_date', 'due_date'),
        ('color', 'color'),
        ('order_index', 'order_index'),
    ]

    for field_attr, field_label in fields_to_track:
        if field_attr in validated_data:
            new_val = validated_data[field_attr]
            old_val = getattr(issue, field_attr)

            if new_val != old_val:
                old_display = str(old_val) if old_val is not None else 'None'
                new_display = str(new_val) if new_val is not None else 'None'

                IssueHistory.objects.create(
                    issue=issue,
                    actor=user,
                    field_name=field_label,
                    old_value=old_display,
                    new_value=new_display
                )
                setattr(issue, field_attr, new_val)

    # Save any other updated fields
    for k, v in validated_data.items():
        setattr(issue, k, v)

    issue.save()

    # Trigger notifications for assignee or status change
    try:
        from apps.notifications.services import notify_issue_assigned, notify_status_changed
        if 'assignee' in validated_data and validated_data['assignee']:
            notify_issue_assigned(issue, user)
        if 'status' in validated_data and validated_data['status']:
            notify_status_changed(issue, user, '', issue.status.name)
    except Exception:
        pass

    return issue

@transaction.atomic
def add_comment(issue, author, content):
    """Adds a comment and detects @mentions."""
    # Find @username or @email
    usernames = re.findall(r'@([a-zA-Z0-9_.+-]+)', content)
    mentioned_users = list(User.objects.filter(
        models.Q(username__in=usernames) | models.Q(email__in=usernames)
    ).values_list('id', flat=True))

    comment = IssueComment.objects.create(
        issue=issue,
        author=author,
        content=content,
        mentions=[str(uid) for uid in mentioned_users]
    )

    IssueHistory.objects.create(
        issue=issue,
        actor=author,
        field_name='comment',
        old_value=None,
        new_value=f"Added comment #{comment.id}"
    )

    if mentioned_users:
        try:
            from apps.notifications.services import notify_mentions
            users = User.objects.filter(id__in=mentioned_users)
            notify_mentions(issue, author, users)
        except Exception:
            pass

    return comment


@transaction.atomic
def update_comment(issue, comment_id, actor, content):
    """Update a comment; only the author may edit."""
    comment = IssueComment.objects.filter(id=comment_id, issue=issue).first()
    if not comment:
        raise NotFound('Comment not found.')
    if comment.author_id != actor.id and not actor.is_superuser:
        raise ValidationError('You can only edit your own comments.')

    old_content = comment.content
    comment.content = content
    usernames = re.findall(r'@([a-zA-Z0-9_.+-]+)', content)
    mentioned_users = list(User.objects.filter(
        models.Q(username__in=usernames) | models.Q(email__in=usernames)
    ).values_list('id', flat=True))
    comment.mentions = [str(uid) for uid in mentioned_users]
    comment.save(update_fields=['content', 'mentions', 'updated_at'])

    IssueHistory.objects.create(
        issue=issue,
        actor=actor,
        field_name='comment',
        old_value=old_content[:200],
        new_value=f'Updated comment #{comment.id}',
    )
    return comment


@transaction.atomic
def delete_comment(issue, comment_id, actor):
    """Delete a comment; only the author may delete."""
    comment = IssueComment.objects.filter(id=comment_id, issue=issue).first()
    if not comment:
        raise NotFound('Comment not found.')
    if comment.author_id != actor.id and not actor.is_superuser:
        raise ValidationError('You can only delete your own comments.')

    IssueHistory.objects.create(
        issue=issue,
        actor=actor,
        field_name='comment',
        old_value=f'Comment #{comment.id}',
        new_value='Deleted',
    )
    comment.delete()


@transaction.atomic
def log_work(issue, author, time_spent_minutes, description='', started_at=None):
    """Logs work against an issue and updates aggregate logged_minutes."""
    worklog = IssueWorklog.objects.create(
        issue=issue,
        author=author,
        time_spent_minutes=time_spent_minutes,
        description=description
    )

    issue.logged_minutes += time_spent_minutes
    issue.save(update_fields=['logged_minutes'])

    IssueHistory.objects.create(
        issue=issue,
        actor=author,
        field_name='worklog',
        old_value=None,
        new_value=f"Logged {time_spent_minutes} minutes"
    )

    return worklog

@transaction.atomic
def link_issues(source_issue, target_issue, link_type, user):
    """Establishes a directional link between two issues."""
    if source_issue == target_issue:
        raise ValidationError('Cannot link an issue to itself.')

    link, created = IssueLink.objects.get_or_create(
        source_issue=source_issue,
        target_issue=target_issue,
        link_type=link_type
    )

    IssueHistory.objects.create(
        issue=source_issue,
        actor=user,
        field_name='link',
        old_value=None,
        new_value=f"{link.link_type} {target_issue.key}"
    )

    return link
