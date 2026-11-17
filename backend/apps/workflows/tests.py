from django.test import TestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from rest_framework import status
from apps.organizations.models import Organization, OrganizationMembership
from apps.projects.models import Project, ProjectMembership
from apps.workflows.models import WorkflowStatus, Board, BoardColumn
from apps.workflows.services import ensure_project_boards

User = get_user_model()

class WorkflowBoardTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(
            username='sarahboard',
            email='sarah@enterprise.com',
            password='TestPassword123!'
        )
        self.org = Organization.objects.create(name='Acme Corp', slug='acme')
        OrganizationMembership.objects.create(
            organization=self.org,
            user=self.user,
            role=OrganizationMembership.OrgRole.ORG_ADMIN
        )
        self.project = Project.objects.create(
            organization=self.org,
            name='Cloud Platform',
            key='CP',
            lead=self.user
        )
        ProjectMembership.objects.create(
            project=self.project,
            user=self.user,
            role=ProjectMembership.Role.PROJECT_MANAGER
        )
        # Login
        res = self.client.post('/api/v1/auth/login/', {'email': 'sarah@enterprise.com', 'password': 'TestPassword123!'})
        token = res.data['tokens']['access']
        self.client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {token}',
            HTTP_X_ORGANIZATION_ID=str(self.org.id)
        )

    def test_auto_provision_board_and_columns(self):
        # Fetch boards for project (should auto-provision)
        res = self.client.get(f'/api/v1/workflows/boards/?project_id={self.project.id}')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        boards = res.data['results'] if 'results' in res.data else res.data
        self.assertTrue(len(boards) >= 1)
        board = boards[0]
        self.assertEqual(board['name'], 'Cloud Platform Board')
        self.assertTrue(len(board['columns']) >= 5)

        # Check column WIP limits
        col_in_progress = next((c for c in board['columns'] if c['name'] == 'In Progress'), None)
        self.assertIsNotNone(col_in_progress)
        self.assertEqual(col_in_progress['wip_limit'], 5)

    def test_update_column_wip_limit(self):
        board = ensure_project_boards(self.project)
        col = board.columns.first()

        res = self.client.patch(
            f'/api/v1/workflows/board-columns/{col.id}/',
            {'wip_limit': 8, 'name': 'Updated Column'},
            format='json'
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        col.refresh_from_db()
        self.assertEqual(col.wip_limit, 8)
        self.assertEqual(col.name, 'Updated Column')
