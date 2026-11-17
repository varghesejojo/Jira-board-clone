from datetime import date, timedelta
from django.test import TestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from rest_framework import status
from apps.organizations.models import Organization, OrganizationMembership
from apps.projects.models import Project, ProjectMembership
from apps.workflows.models import WorkflowStatus
from apps.workflows.services import ensure_project_workflow_statuses
from apps.issues.models import Issue
from apps.sprints.models import Sprint

User = get_user_model()

class AnalyticsAndReportingTests(TestCase):
    def setUp(self):
        self.client = APIClient()

        # Users
        self.alice = User.objects.create_user(
            username='alice_analytics',
            email='alice_analytics@enterprise.com',
            password='TestPassword123!',
            first_name='Alice',
            last_name='Smith'
        )
        self.bob = User.objects.create_user(
            username='bob_analytics',
            email='bob_analytics@enterprise.com',
            password='TestPassword123!',
            first_name='Bob',
            last_name='Jones'
        )

        # Organization & Project
        self.org = Organization.objects.create(name='DataCorp', slug='datacorp')
        OrganizationMembership.objects.create(organization=self.org, user=self.alice, role='ORG_ADMIN')
        OrganizationMembership.objects.create(organization=self.org, user=self.bob, role='MEMBER')

        self.project = Project.objects.create(
            organization=self.org,
            name='Analytics Platform',
            key='AP',
            lead=self.alice
        )
        ProjectMembership.objects.create(project=self.project, user=self.alice, role='PROJECT_MANAGER')
        ProjectMembership.objects.create(project=self.project, user=self.bob, role='DEVELOPER')

        statuses = ensure_project_workflow_statuses(self.project)
        self.todo_status = statuses.get(category=WorkflowStatus.Category.TODO, name='To Do')
        self.in_prog_status = statuses.get(category=WorkflowStatus.Category.IN_PROGRESS, name='In Progress')
        self.done_status = statuses.get(category=WorkflowStatus.Category.DONE, name='Done')

        # Create Sprint
        today = date.today()
        self.sprint = Sprint.objects.create(
            organization=self.org,
            project=self.project,
            name='Sprint 1 - Launch',
            status=Sprint.Status.ACTIVE,
            start_date=today - timedelta(days=5),
            end_date=today + timedelta(days=9),
            goal='Deliver initial dashboard'
        )

        # Create sample issues
        self.issue1 = Issue.objects.create(
            organization=self.org,
            project=self.project,
            key='AP-1',
            title='Setup data pipelines',
            status=self.done_status,
            priority=Issue.Priority.HIGH,
            assignee=self.alice,
            reporter=self.alice,
            sprint=self.sprint,
            story_points=5,
            due_date=today + timedelta(days=2)
        )
        self.issue2 = Issue.objects.create(
            organization=self.org,
            project=self.project,
            key='AP-2',
            title='Build charts',
            status=self.in_prog_status,
            priority=Issue.Priority.HIGHEST,
            assignee=self.bob,
            reporter=self.alice,
            sprint=self.sprint,
            story_points=8,
            due_date=today + timedelta(days=4)
        )
        self.issue3 = Issue.objects.create(
            organization=self.org,
            project=self.project,
            key='AP-3',
            title='Legacy overdue bug',
            status=self.todo_status,
            priority=Issue.Priority.MEDIUM,
            assignee=self.alice,
            reporter=self.alice,
            story_points=3,
            due_date=today - timedelta(days=3)  # Overdue
        )

        # Authenticate Alice
        res = self.client.post('/api/v1/auth/login/', {
            'email': 'alice_analytics@enterprise.com',
            'password': 'TestPassword123!'
        })
        self.token = res.data['tokens']['access']
        self.client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {self.token}',
            HTTP_X_ORGANIZATION_ID=str(self.org.id)
        )

    def test_dashboard_analytics_summary(self):
        res = self.client.get('/api/v1/analytics/dashboard/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        summary = res.data['summary']
        self.assertEqual(summary['total_projects'], 1)
        self.assertEqual(summary['total_tasks'], 3)
        self.assertEqual(summary['completed_tasks'], 1)
        self.assertEqual(summary['in_progress_tasks'], 1)
        self.assertEqual(summary['todo_tasks'], 1)
        self.assertEqual(summary['overdue_tasks'], 1)
        self.assertEqual(summary['total_story_points'], 16)
        self.assertEqual(summary['completed_story_points'], 5)

        # Distributions
        self.assertTrue(len(res.data['priority_distribution']) >= 2)
        self.assertTrue(len(res.data['project_progress']) == 1)
        self.assertEqual(res.data['project_progress'][0]['key'], 'AP')

        # Upcoming Deadlines
        self.assertTrue(len(res.data['upcoming_deadlines']) >= 1)

    def test_project_reports_burndown_and_velocity(self):
        res = self.client.get(f'/api/v1/analytics/reports/?project_id={self.project.id}&sprint_id={self.sprint.id}')
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        # Burndown
        burndown = res.data['burndown']
        self.assertTrue(len(burndown) > 0)
        self.assertIn('ideal', burndown[0])
        self.assertIn('actual', burndown[0])

        # Velocity
        velocity = res.data['velocity']
        self.assertTrue(len(velocity) == 1)
        self.assertEqual(velocity[0]['sprint_name'], 'Sprint 1 - Launch')
        self.assertEqual(velocity[0]['committed'], 13)
        self.assertEqual(velocity[0]['completed'], 5)

        # Workload
        workload = res.data['workload']
        self.assertTrue(len(workload) >= 2)
        alice_work = next(w for w in workload if 'Alice' in w['name'])
        self.assertEqual(alice_work['total_issues'], 2)
        self.assertEqual(alice_work['story_points'], 8)

    def test_analytics_cross_tenant_isolation(self):
        # Create unrelated organization
        other_user = User.objects.create_user(
            username='stranger',
            email='stranger@rival.com',
            password='TestPassword123!'
        )
        other_org = Organization.objects.create(name='Rival Corp', slug='rival')
        OrganizationMembership.objects.create(organization=other_org, user=other_user, role='ORG_ADMIN')

        stranger_client = APIClient()
        login_res = stranger_client.post('/api/v1/auth/login/', {
            'email': 'stranger@rival.com',
            'password': 'TestPassword123!'
        })
        s_token = login_res.data['tokens']['access']
        stranger_client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {s_token}',
            HTTP_X_ORGANIZATION_ID=str(self.org.id)  # Attempting to access DataCorp
        )

        res = stranger_client.get('/api/v1/analytics/dashboard/')
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)
