from django.test import TestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from rest_framework import status
from apps.organizations.models import Organization, OrganizationMembership
from apps.projects.models import Project, ProjectMembership
from apps.workflows.models import WorkflowStatus
from apps.workflows.services import ensure_project_workflow_statuses
from apps.sprints.models import Sprint
from apps.issues.models import Issue

User = get_user_model()

class SprintManagementTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(
            username='scrummaster',
            email='master@enterprise.com',
            password='TestPassword123!'
        )
        self.org = Organization.objects.create(name='Sprint Org', slug='sprint-org')
        OrganizationMembership.objects.create(
            organization=self.org,
            user=self.user,
            role=OrganizationMembership.OrgRole.ORG_ADMIN
        )
        self.project = Project.objects.create(
            organization=self.org,
            name='Mobile App',
            key='MOB',
            lead=self.user,
            project_type='SCRUM'
        )
        ProjectMembership.objects.create(
            project=self.project,
            user=self.user,
            role=ProjectMembership.Role.PROJECT_MANAGER
        )
        ensure_project_workflow_statuses(self.project)

        # Login
        res = self.client.post('/api/v1/auth/login/', {'email': 'master@enterprise.com', 'password': 'TestPassword123!'})
        token = res.data['tokens']['access']
        self.client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {token}',
            HTTP_X_ORGANIZATION_ID=str(self.org.id)
        )

    def test_create_start_complete_sprint_with_issue_rollover(self):
        # 1. Create sprint
        create_res = self.client.post('/api/v1/sprints/', {
            'project_id': str(self.project.id),
            'name': 'Sprint 1',
            'goal': 'Deliver MVP Login and Registration'
        }, format='json')
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        sprint_id = create_res.data['id']
        self.assertEqual(create_res.data['status'], 'PLANNING')
        self.assertEqual(create_res.data['sequence'], 1)

        # 2. Create issues in sprint
        todo_status = WorkflowStatus.objects.get(project=self.project, name='To Do')
        done_status = WorkflowStatus.objects.get(project=self.project, name='Done')
        sprint = Sprint.objects.get(id=sprint_id)

        issue1 = Issue.objects.create(
            organization=self.org,
            project=self.project,
            key='MOB-1',
            title='Incomplete task',
            status=todo_status,
            sprint=sprint,
            reporter=self.user,
            story_points=5
        )
        issue2 = Issue.objects.create(
            organization=self.org,
            project=self.project,
            key='MOB-2',
            title='Finished task',
            status=done_status,
            sprint=sprint,
            reporter=self.user,
            story_points=3
        )

        # Verify story points aggregation
        get_res = self.client.get(f'/api/v1/sprints/{sprint_id}/')
        self.assertEqual(get_res.data['total_issues'], 2)
        self.assertEqual(get_res.data['total_story_points'], 8.0)
        self.assertEqual(get_res.data['todo_story_points'], 5.0)
        self.assertEqual(get_res.data['done_story_points'], 3.0)

        # 3. Start Sprint
        start_res = self.client.post(f'/api/v1/sprints/{sprint_id}/start/', format='json')
        self.assertEqual(start_res.status_code, status.HTTP_200_OK)
        sprint.refresh_from_db()
        self.assertEqual(sprint.status, Sprint.Status.ACTIVE)

        # 4. Complete Sprint (issue1 should move back to backlog sprint=None)
        comp_res = self.client.post(f'/api/v1/sprints/{sprint_id}/complete/', format='json')
        self.assertEqual(comp_res.status_code, status.HTTP_200_OK)
        sprint.refresh_from_db()
        self.assertEqual(sprint.status, Sprint.Status.COMPLETED)

        issue1.refresh_from_db()
        issue2.refresh_from_db()
        self.assertIsNone(issue1.sprint)  # Rolled over to backlog!
        self.assertEqual(issue2.sprint, sprint)  # Done task remains in sprint history!

    def test_issue_reorder_and_bulk_reorder(self):
        todo_status = WorkflowStatus.objects.get(project=self.project, name='To Do')
        in_prog_status = WorkflowStatus.objects.get(project=self.project, name='In Progress')

        issue = Issue.objects.create(
            organization=self.org,
            project=self.project,
            key='MOB-3',
            title='Draggable task',
            status=todo_status,
            reporter=self.user,
            order_index=100.0
        )

        # Drag and drop reorder to In Progress with order_index 250.5
        reorder_res = self.client.patch(f'/api/v1/issues/{issue.id}/reorder/', {
            'status_id': str(in_prog_status.id),
            'order_index': 250.5
        }, format='json')
        self.assertEqual(reorder_res.status_code, status.HTTP_200_OK)
        issue.refresh_from_db()
        self.assertEqual(issue.status, in_prog_status)
        self.assertEqual(issue.order_index, 250.5)

        # Bulk reorder
        bulk_res = self.client.post('/api/v1/issues/bulk-reorder/', {
            'items': [
                {'id': str(issue.id), 'order_index': 500.0}
            ]
        }, format='json')
        self.assertEqual(bulk_res.status_code, status.HTTP_200_OK)
        issue.refresh_from_db()
        self.assertEqual(issue.order_index, 500.0)
