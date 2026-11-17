from .models import WorkflowStatus, Board, BoardColumn

DEFAULT_WORKFLOW_DEFINITIONS = [
    {'name': 'Backlog', 'category': WorkflowStatus.Category.TODO, 'color': '#6B778C', 'order_index': 0, 'is_default': False},
    {'name': 'To Do', 'category': WorkflowStatus.Category.TODO, 'color': '#42526E', 'order_index': 1, 'is_default': True},
    {'name': 'In Progress', 'category': WorkflowStatus.Category.IN_PROGRESS, 'color': '#0052CC', 'order_index': 2, 'is_default': False},
    {'name': 'In Review', 'category': WorkflowStatus.Category.IN_PROGRESS, 'color': '#5243AA', 'order_index': 3, 'is_default': False},
    {'name': 'Testing', 'category': WorkflowStatus.Category.IN_PROGRESS, 'color': '#FFAB00', 'order_index': 4, 'is_default': False},
    {'name': 'Done', 'category': WorkflowStatus.Category.DONE, 'color': '#00875A', 'order_index': 5, 'is_default': False},
]

DEFAULT_WIP_LIMITS = {
    'In Progress': 5,
    'In Review': 3,
    'Testing': 3,
}

def ensure_project_workflow_statuses(project):
    """
    Ensures a project has default workflow statuses provisioned.
    Returns queryset of workflow statuses for the project.
    """
    existing = WorkflowStatus.objects.filter(project=project)
    if existing.exists():
        return existing

    created_statuses = []
    for item in DEFAULT_WORKFLOW_DEFINITIONS:
        s = WorkflowStatus.objects.create(
            organization=project.organization,
            project=project,
            name=item['name'],
            category=item['category'],
            color=item['color'],
            order_index=item['order_index'],
            is_default=item['is_default']
        )
        created_statuses.append(s)

    return WorkflowStatus.objects.filter(project=project)


def ensure_project_boards(project):
    """
    Ensures a project has at least one default board provisioned with columns.
    Returns the default board.
    """
    boards = Board.objects.filter(project=project)
    if boards.exists():
        return boards.first()

    # Ensure workflow statuses first
    statuses = ensure_project_workflow_statuses(project)

    board_type = Board.BoardType.SCRUM if project.project_type == 'SCRUM' else Board.BoardType.KANBAN
    board_name = f"{project.name} Board"

    board = Board.objects.create(
        organization=project.organization,
        project=project,
        name=board_name,
        board_type=board_type,
        is_default=True,
        config={'theme': 'default', 'card_size': 'medium'}
    )

    # Create board columns mapped to statuses
    for idx, st in enumerate(statuses.order_by('order_index')):
        wip_limit = DEFAULT_WIP_LIMITS.get(st.name, None)
        BoardColumn.objects.create(
            board=board,
            name=st.name,
            status=st,
            order_index=idx,
            wip_limit=wip_limit
        )

    return board
