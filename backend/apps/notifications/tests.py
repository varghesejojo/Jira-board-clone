from django.test import TestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from rest_framework import status
from apps.organizations.models import Organization, OrganizationMembership
from apps.projects.models import Project, ProjectMembership
from apps.workflows.models import WorkflowStatus
from apps.workflows.services import ensure_project_workflow_statuses
from apps.issues.models import Issue, IssueComment
from apps.issues.services import add_comment, update_issue
from apps.notifications.models import Notification
from apps.notifications.services import create_notification
from apps.authentication.middleware import get_user_from_token_sync
from rest_framework_simplejwt.tokens import RefreshToken

User = get_user_model()

class NotificationAndRealtimeTests(TestCase):
    def setUp(self):
        self.client = APIClient()

        # Users
        self.alice = User.objects.create_user(
            username='alice',
            email='alice@enterprise.com',
            password='TestPassword123!',
            first_name='Alice',
            last_name='Cooper'
        )
        self.bob = User.objects.create_user(
            username='bob',
            email='bob@enterprise.com',
            password='TestPassword123!',
            first_name='Bob',
            last_name='Jones'
        )

        # Organization & Project
        self.org = Organization.objects.create(name='Acme Corp', slug='acme')
        OrganizationMembership.objects.create(organization=self.org, user=self.alice, role='ORG_ADMIN')
        OrganizationMembership.objects.create(organization=self.org, user=self.bob, role='MEMBER')

        self.project = Project.objects.create(
            organization=self.org,
            name='Backend Platform',
            key='BE',
            lead=self.alice
        )
        ProjectMembership.objects.create(project=self.project, user=self.alice, role='PROJECT_MANAGER')
        ProjectMembership.objects.create(project=self.project, user=self.bob, role='DEVELOPER')
        ensure_project_workflow_statuses(self.project)

        # Login Bob
        res = self.client.post('/api/v1/auth/login/', {'email': 'bob@enterprise.com', 'password': 'TestPassword123!'})
        self.bob_token = res.data['tokens']['access']
        self.client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {self.bob_token}',
            HTTP_X_ORGANIZATION_ID=str(self.org.id)
        )

    def test_notification_creation_and_mark_read(self):
        # 1. Dispatch notification to Bob
        notif = create_notification(
            recipient=self.bob,
            actor=self.alice,
            notification_type=Notification.NotificationType.ISSUE_ASSIGNED,
            title='Assigned to BE-10',
            message='Alice assigned you to BE-10: Database migration'
        )
        self.assertIsNotNone(notif)

        # 2. Check unread count
        unread_res = self.client.get('/api/v1/notifications/unread-count/')
        self.assertEqual(unread_res.status_code, status.HTTP_200_OK)
        self.assertEqual(unread_res.data['unread_count'], 1)

        # 3. List notifications
        list_res = self.client.get('/api/v1/notifications/')
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        results = list_res.data['results'] if 'results' in list_res.data else list_res.data
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]['title'], 'Assigned to BE-10')
        self.assertFalse(results[0]['is_read'])

        # 4. Mark read
        mark_res = self.client.post(f'/api/v1/notifications/{notif.id}/mark-read/')
        self.assertEqual(mark_res.status_code, status.HTTP_200_OK)
        self.assertTrue(mark_res.data['is_read'])

        # 5. Check unread count is now 0
        unread_res2 = self.client.get('/api/v1/notifications/unread-count/')
        self.assertEqual(unread_res2.data['unread_count'], 0)

    def test_mention_triggers_notification(self):
        todo_status = WorkflowStatus.objects.get(project=self.project, name='To Do')
        issue = Issue.objects.create(
            organization=self.org,
            project=self.project,
            key='BE-1',
            title='Fix auth bug',
            status=todo_status,
            reporter=self.alice
        )

        # Alice mentions @bob in a comment
        add_comment(issue, self.alice, "Hey @bob please review this security fix.")

        # Bob should have received a notification
        bob_notifs = Notification.objects.filter(recipient=self.bob)
        self.assertEqual(bob_notifs.count(), 1)
        self.assertEqual(bob_notifs.first().notification_type, Notification.NotificationType.ISSUE_MENTIONED)

    def test_project_activity_stream(self):
        todo_status = WorkflowStatus.objects.get(project=self.project, name='To Do')
        in_prog_status = WorkflowStatus.objects.get(project=self.project, name='In Progress')
        issue = Issue.objects.create(
            organization=self.org,
            project=self.project,
            key='BE-2',
            title='Refactor cache layer',
            status=todo_status,
            reporter=self.bob
        )

        # Mutate status
        update_issue(issue, self.bob, {'status': in_prog_status})

        # Fetch activity stream
        res = self.client.get(f'/api/v1/issues/activity/?project_id={self.project.id}')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        activities = res.data
        self.assertTrue(len(activities) >= 1)
        status_activity = next((a for a in activities if a['field_name'] == 'status'), None)
        self.assertIsNotNone(status_activity)
        self.assertIn('In Progress', status_activity['new_value'])
        self.assertEqual(status_activity['issue_key'], 'BE-2')

    def test_websocket_jwt_auth(self):
        refresh = RefreshToken.for_user(self.alice)
        token = str(refresh.access_token)
        user = get_user_from_token_sync(token)
        self.assertEqual(user.email, 'alice@enterprise.com')
