from datetime import date, datetime, timedelta
from django.db.models import Count, Sum, Q, F, Avg
from django.utils import timezone
from apps.projects.models import Project
from apps.issues.models import Issue, IssueHistory
from apps.sprints.models import Sprint
from apps.workflows.models import WorkflowStatus
from apps.teams.models import Team

def get_dashboard_analytics(organization, user, project_id=None, team_id=None, date_range='30d'):
    """
    Computes high-level executive dashboard metrics, distributions,
    upcoming deadlines, and project progress matrix.
    """
    now = timezone.now()
    today = now.date()

    # Base queries scoped by organization
    projects_qs = Project.objects.filter(organization=organization)
    issues_qs = Issue.objects.filter(organization=organization)

    if project_id:
        projects_qs = projects_qs.filter(id=project_id)
        issues_qs = issues_qs.filter(project_id=project_id)

    if team_id:
        # Filter issues where assignee belongs to the given team
        issues_qs = issues_qs.filter(assignee__team_memberships__team_id=team_id)

    # Date range filtering on issues
    if date_range == '7d':
        since = now - timedelta(days=7)
        issues_qs = issues_qs.filter(created_at__gte=since)
    elif date_range == '30d':
        since = now - timedelta(days=30)
        issues_qs = issues_qs.filter(created_at__gte=since)
    elif date_range == '90d':
        since = now - timedelta(days=90)
        issues_qs = issues_qs.filter(created_at__gte=since)
    elif date_range == 'year':
        since = now - timedelta(days=365)
        issues_qs = issues_qs.filter(created_at__gte=since)

    # Total projects count
    total_projects = projects_qs.count()

    # Issue counts by status category
    total_tasks = issues_qs.count()
    completed_tasks = issues_qs.filter(status__category=WorkflowStatus.Category.DONE).count()
    in_progress_tasks = issues_qs.filter(status__category=WorkflowStatus.Category.IN_PROGRESS).count()
    todo_tasks = issues_qs.filter(status__category=WorkflowStatus.Category.TODO).count()

    # Overdue tasks: non-done issues with due_date strictly before today
    overdue_tasks = issues_qs.filter(
        due_date__lt=today
    ).exclude(status__category=WorkflowStatus.Category.DONE).count()

    # Assigned to current requesting user
    assigned_to_me = issues_qs.filter(
        assignee=user
    ).exclude(status__category=WorkflowStatus.Category.DONE).count()

    # Completion rate
    completion_rate = round((completed_tasks / total_tasks * 100), 1) if total_tasks > 0 else 0.0

    # Total story points
    points_agg = issues_qs.aggregate(
        total_points=Sum('story_points'),
        completed_points=Sum('story_points', filter=Q(status__category=WorkflowStatus.Category.DONE))
    )
    total_story_points = points_agg['total_points'] or 0
    completed_story_points = points_agg['completed_points'] or 0

    # Priority distribution
    priority_counts = issues_qs.values('priority').annotate(count=Count('id')).order_by('-count')
    priority_distribution = [
        {'priority': p['priority'], 'count': p['count']}
        for p in priority_counts
    ]

    # Issue type distribution
    type_counts = issues_qs.values('issue_type').annotate(count=Count('id')).order_by('-count')
    type_distribution = [
        {'type': t['issue_type'], 'count': t['count']}
        for t in type_counts
    ]

    # Status distribution
    status_counts = issues_qs.values('status__name', 'status__category').annotate(count=Count('id')).order_by('status__category', '-count')
    status_distribution = [
        {'status': s['status__name'], 'category': s['status__category'], 'count': s['count']}
        for s in status_counts if s['status__name']
    ]

    # Upcoming deadlines (top 5 upcoming open tasks)
    upcoming_issues = issues_qs.filter(
        due_date__gte=today
    ).exclude(
        status__category=WorkflowStatus.Category.DONE
    ).select_related('project', 'assignee', 'status').order_by('due_date')[:5]

    upcoming_deadlines = [
        {
            'id': str(issue.id),
            'key': issue.key,
            'title': issue.title,
            'due_date': issue.due_date.isoformat(),
            'priority': issue.priority,
            'project_name': issue.project.name,
            'project_key': issue.project.key,
            'status_name': issue.status.name if issue.status else '',
            'assignee_name': f"{issue.assignee.first_name} {issue.assignee.last_name}".strip() or issue.assignee.email if issue.assignee else 'Unassigned',
        }
        for issue in upcoming_issues
    ]

    # Project progress matrix
    all_org_projects = Project.objects.filter(organization=organization).select_related('lead')
    project_progress = []
    for proj in all_org_projects:
        proj_issues = Issue.objects.filter(project=proj)
        p_total = proj_issues.count()
        p_completed = proj_issues.filter(status__category=WorkflowStatus.Category.DONE).count()
        p_in_prog = proj_issues.filter(status__category=WorkflowStatus.Category.IN_PROGRESS).count()
        p_pct = round((p_completed / p_total * 100), 1) if p_total > 0 else 0.0

        project_progress.append({
            'id': str(proj.id),
            'name': proj.name,
            'key': proj.key,
            'project_type': proj.project_type,
            'lead_name': f"{proj.lead.first_name} {proj.lead.last_name}".strip() or proj.lead.email if proj.lead else 'Unassigned',
            'total_issues': p_total,
            'completed_issues': p_completed,
            'in_progress_issues': p_in_prog,
            'progress_percentage': p_pct,
        })

    # Recent activities (latest 8)
    recent_history = IssueHistory.objects.filter(
        issue__organization=organization
    ).select_related('issue', 'actor').order_by('-created_at')[:8]

    recent_activities = [
        {
            'id': str(h.id),
            'issue_id': str(h.issue_id),
            'issue_key': h.issue.key,
            'actor_name': f"{h.actor.first_name} {h.actor.last_name}".strip() or h.actor.email if h.actor else 'System',
            'field_name': h.field_name,
            'old_value': h.old_value,
            'new_value': h.new_value,
            'created_at': h.created_at.isoformat(),
        }
        for h in recent_history
    ]

    return {
        'summary': {
            'total_projects': total_projects,
            'total_tasks': total_tasks,
            'completed_tasks': completed_tasks,
            'in_progress_tasks': in_progress_tasks,
            'todo_tasks': todo_tasks,
            'overdue_tasks': overdue_tasks,
            'assigned_to_me': assigned_to_me,
            'completion_rate': completion_rate,
            'total_story_points': total_story_points,
            'completed_story_points': completed_story_points,
        },
        'priority_distribution': priority_distribution,
        'type_distribution': type_distribution,
        'status_distribution': status_distribution,
        'upcoming_deadlines': upcoming_deadlines,
        'project_progress': project_progress,
        'recent_activities': recent_activities,
    }


def get_project_reports(project, sprint_id=None):
    """
    Computes in-depth Agile reports:
    1. Sprint Burndown (ideal vs actual points day-by-day)
    2. Sprint Velocity (past completed/committed sprint history)
    3. Team Workload (issue & story points distribution per member)
    4. Lead & Cycle Time resolution metrics
    """
    now = timezone.now()
    today = now.date()

    # Determine sprint for burndown
    sprint = None
    if sprint_id:
        sprint = Sprint.objects.filter(project=project, id=sprint_id).first()
    if not sprint:
        # Default to active sprint or latest planned/completed
        sprint = Sprint.objects.filter(
            project=project,
            status=Sprint.Status.ACTIVE
        ).first() or Sprint.objects.filter(project=project).order_by('-created_at').first()

    # 1. Burndown Chart Data
    burndown_data = []
    if sprint and sprint.start_date and sprint.end_date:
        sprint_start = sprint.start_date.date() if hasattr(sprint.start_date, 'date') else sprint.start_date
        sprint_end = sprint.end_date.date() if hasattr(sprint.end_date, 'date') else sprint.end_date

        if sprint_end < sprint_start:
            sprint_end = sprint_start + timedelta(days=14)

        duration_days = max((sprint_end - sprint_start).days, 1)

        sprint_issues = Issue.objects.filter(sprint=sprint)
        total_sprint_points = sprint_issues.aggregate(pts=Sum('story_points'))['pts'] or 0

        # Construct daily trajectory
        daily_ideal_burn = total_sprint_points / duration_days if duration_days > 0 else 0

        current_day = sprint_start
        day_idx = 0
        while current_day <= sprint_end:
            ideal_remaining = max(round(total_sprint_points - (daily_ideal_burn * day_idx), 1), 0.0)

            # Compute actual remaining points up to current_day
            if current_day <= today:
                # Points of issues completed on or before current_day
                completed_by_day = Issue.objects.filter(
                    sprint=sprint,
                    status__category=WorkflowStatus.Category.DONE,
                    updated_at__date__lte=current_day
                ).aggregate(pts=Sum('story_points'))['pts'] or 0
                actual_remaining = max(total_sprint_points - completed_by_day, 0)
            else:
                actual_remaining = None

            burndown_data.append({
                'day': current_day.strftime('%b %d'),
                'date': current_day.isoformat(),
                'ideal': ideal_remaining,
                'actual': actual_remaining,
            })
            current_day += timedelta(days=1)
            day_idx += 1

    # 2. Velocity Chart Data (past 5 sprints)
    recent_sprints = Sprint.objects.filter(
        project=project
    ).order_by('-created_at')[:5]

    velocity_data = []
    for sp in reversed(list(recent_sprints)):
        sp_issues = Issue.objects.filter(sprint=sp)
        agg = sp_issues.aggregate(
            committed=Sum('story_points'),
            completed=Sum('story_points', filter=Q(status__category=WorkflowStatus.Category.DONE))
        )
        velocity_data.append({
            'sprint_id': str(sp.id),
            'sprint_name': sp.name,
            'status': sp.status,
            'committed': agg['committed'] or 0,
            'completed': agg['completed'] or 0,
        })

    # 3. Team Workload & Allocation
    from apps.projects.models import ProjectMembership
    memberships = ProjectMembership.objects.filter(project=project).select_related('user')
    workload_data = []

    for mem in memberships:
        u = mem.user
        member_issues = Issue.objects.filter(project=project, assignee=u)
        m_total = member_issues.count()
        m_completed = member_issues.filter(status__category=WorkflowStatus.Category.DONE).count()
        m_in_prog = member_issues.filter(status__category=WorkflowStatus.Category.IN_PROGRESS).count()
        m_todo = member_issues.filter(status__category=WorkflowStatus.Category.TODO).count()
        m_points = member_issues.aggregate(pts=Sum('story_points'))['pts'] or 0

        workload_data.append({
            'user_id': str(u.id),
            'name': f"{u.first_name} {u.last_name}".strip() or u.email,
            'role': mem.role,
            'total_issues': m_total,
            'completed_issues': m_completed,
            'in_progress_issues': m_in_prog,
            'todo_issues': m_todo,
            'story_points': m_points,
        })

    # Add unassigned bucket if any
    unassigned_issues = Issue.objects.filter(project=project, assignee__isnull=True)
    if unassigned_issues.exists():
        u_total = unassigned_issues.count()
        u_pts = unassigned_issues.aggregate(pts=Sum('story_points'))['pts'] or 0
        workload_data.append({
            'user_id': 'unassigned',
            'name': 'Unassigned',
            'role': 'NONE',
            'total_issues': u_total,
            'completed_issues': unassigned_issues.filter(status__category=WorkflowStatus.Category.DONE).count(),
            'in_progress_issues': unassigned_issues.filter(status__category=WorkflowStatus.Category.IN_PROGRESS).count(),
            'todo_issues': unassigned_issues.filter(status__category=WorkflowStatus.Category.TODO).count(),
            'story_points': u_pts,
        })

    # 4. Lead & Cycle Time Metrics
    done_issues = Issue.objects.filter(
        project=project,
        status__category=WorkflowStatus.Category.DONE
    )
    resolution_times_days = []
    for di in done_issues:
        diff = (di.updated_at - di.created_at).total_seconds() / 86400.0
        resolution_times_days.append(diff)

    avg_lead_time_days = round(sum(resolution_times_days) / len(resolution_times_days), 1) if resolution_times_days else 0.0

    return {
        'project': {
            'id': str(project.id),
            'name': project.name,
            'key': project.key,
        },
        'sprint': {
            'id': str(sprint.id) if sprint else None,
            'name': sprint.name if sprint else 'No Sprints Available',
            'status': sprint.status if sprint else None,
        } if sprint else None,
        'burndown': burndown_data,
        'velocity': velocity_data,
        'workload': workload_data,
        'resolution_metrics': {
            'avg_lead_time_days': avg_lead_time_days,
            'completed_issues_sample': len(resolution_times_days),
        }
    }
