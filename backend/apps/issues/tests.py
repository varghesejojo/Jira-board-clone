from django.test import TestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from rest_framework import status
from apps.organizations.models import Organization, OrganizationMembership
from apps.projects.models import Project, ProjectMembership
from apps.workflows.models import WorkflowStatus
from apps.workflows.services import ensure_project_workflow_statuses
from apps.issues.models import Issue, IssueComment, IssueWorklog, IssueHistory, IssueLink

User = get_user_model()

class IssueManagementTests(TestCase):
    def setUp(self):
        self.client = APIClient()

        # Create user & organization
        self.user = User.objects.create_user(
            username='alexsmith',
            email='alex@enterprise.com',
            password='TestPassword123!',
            first_name='Alex',
            last_name='Smith'
        )
        self.org = Organization.objects.create(name='Globex Corp', slug='globex')
        OrganizationMembership.objects.create(
            organization=self.org,
            user=self.user,
            role=OrganizationMembership.OrgRole.ORG_ADMIN
        )

        # Create project
        self.project = Project.objects.create(
            organization=self.org,
            name='Web Application',
            key='WEB',
            lead=self.user
        )
        ProjectMembership.objects.create(
            project=self.project,
            user=self.user,
            role=ProjectMembership.Role.PROJECT_MANAGER
        )
        ensure_project_workflow_statuses(self.project)

        # Authenticate client
        res = self.client.post('/api/v1/auth/login/', {'email': 'alex@enterprise.com', 'password': 'TestPassword123!'})
        self.token = res.data['tokens']['access']
        self.client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {self.token}',
            HTTP_X_ORGANIZATION_ID=str(self.org.id)
        )

    def test_atomic_issue_key_generation(self):
        # Create first issue
        res1 = self.client.post('/api/v1/issues/', {
            'project_id': str(self.project.id),
            'title': 'Setup OAuth authentication',
            'issue_type': 'STORY',
            'priority': 'HIGH',
            'story_points': 5
        }, format='json')
        self.assertEqual(res1.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res1.data['issue']['key'], 'WEB-1')

        # Create second issue
        res2 = self.client.post('/api/v1/issues/', {
            'project_id': str(self.project.id),
            'title': 'Fix navbar responsiveness',
            'issue_type': 'BUG',
            'priority': 'MEDIUM'
        }, format='json')
        self.assertEqual(res2.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res2.data['issue']['key'], 'WEB-2')

        # Verify DB counter
        self.project.refresh_from_db()
        self.assertEqual(self.project.current_issue_sequence, 2)

    def test_issue_status_transition_and_history(self):
        # Create issue
        create_res = self.client.post('/api/v1/issues/', {
            'project_id': str(self.project.id),
            'title': 'Database indexing audit',
            'issue_type': 'TASK'
        }, format='json')
        issue_id = create_res.data['issue']['id']

        # Get 'In Progress' status
        in_progress_status = WorkflowStatus.objects.get(project=self.project, name='In Progress')

        # Update status
        patch_res = self.client.patch(f'/api/v1/issues/{issue_id}/', {
            'status_id': str(in_progress_status.id),
            'priority': 'HIGHEST'
        }, format='json')
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_res.data['issue']['status']['name'], 'In Progress')
        self.assertEqual(patch_res.data['issue']['priority'], 'HIGHEST')

        # Verify audit history
        history_res = self.client.get(f'/api/v1/issues/{issue_id}/history/')
        self.assertEqual(history_res.status_code, status.HTTP_200_OK)
        fields_changed = [h['field_name'] for h in history_res.data]
        self.assertIn('status', fields_changed)
        self.assertIn('priority', fields_changed)

    def test_issue_comment_and_worklog(self):
        # Create issue
        create_res = self.client.post('/api/v1/issues/', {
            'project_id': str(self.project.id),
            'title': 'Implement Stripe webhooks',
            'estimated_minutes': 120
        }, format='json')
        issue_id = create_res.data['issue']['id']

        # Add comment
        comment_res = self.client.post(f'/api/v1/issues/{issue_id}/comments/', {
            'content': 'Investigating signature verification error with @alexsmith'
        }, format='json')
        self.assertEqual(comment_res.status_code, status.HTTP_201_CREATED)
        self.assertIn('Investigating signature', comment_res.data['comment']['content'])
        comment_id = comment_res.data['comment']['id']

        # Edit comment
        edit_res = self.client.patch(f'/api/v1/issues/{issue_id}/comments/{comment_id}/', {
            'content': 'Updated investigation notes'
        }, format='json')
        self.assertEqual(edit_res.status_code, status.HTTP_200_OK)
        self.assertEqual(edit_res.data['comment']['content'], 'Updated investigation notes')

        # Delete comment
        del_res = self.client.delete(f'/api/v1/issues/{issue_id}/comments/{comment_id}/')
        self.assertEqual(del_res.status_code, status.HTTP_200_OK)

        # Log work
        worklog_res = self.client.post(f'/api/v1/issues/{issue_id}/worklogs/', {
            'time_spent_minutes': 45,
            'description': 'Wrote HMAC verification helper'
        }, format='json')
        self.assertEqual(worklog_res.status_code, status.HTTP_201_CREATED)

        # Verify aggregate logged minutes on issue
        issue = Issue.objects.get(id=issue_id)
        self.assertEqual(issue.logged_minutes, 45)

    def test_epic_management_and_progress(self):
        # 1. Create Epic
        epic_res = self.client.post('/api/v1/issues/', {
            'project_id': str(self.project.id),
            'title': 'User Authentication & RBAC Epic',
            'issue_type': 'EPIC',
            'priority': 'HIGH',
            'color': '#8B5CF6',
            'start_date': '2026-01-01',
            'due_date': '2026-03-31'
        }, format='json')
        self.assertEqual(epic_res.status_code, status.HTTP_201_CREATED)
        epic_id = epic_res.data['issue']['id']

        # 2. Create child story 1 (Done)
        done_status = WorkflowStatus.objects.get(project=self.project, name='Done')
        story1_res = self.client.post('/api/v1/issues/', {
            'project_id': str(self.project.id),
            'title': 'JWT Login Implementation',
            'issue_type': 'STORY',
            'epic_id': epic_id,
            'status_id': str(done_status.id),
            'story_points': 5
        }, format='json')
        self.assertEqual(story1_res.status_code, status.HTTP_201_CREATED)

        # 3. Create child story 2 (To Do)
        todo_status = WorkflowStatus.objects.get(project=self.project, name='To Do')
        story2_res = self.client.post('/api/v1/issues/', {
            'project_id': str(self.project.id),
            'title': 'MFA Multi-Factor Auth',
            'issue_type': 'STORY',
            'epic_id': epic_id,
            'status_id': str(todo_status.id),
            'story_points': 8
        }, format='json')
        self.assertEqual(story2_res.status_code, status.HTTP_201_CREATED)

        # 4. Fetch epics endpoint
        epics_res = self.client.get(f'/api/v1/issues/epics/?project_id={self.project.id}')
        self.assertEqual(epics_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(epics_res.data), 1)
        epic_data = epics_res.data[0]
        self.assertEqual(epic_data['total_issues'], 2)
        self.assertEqual(epic_data['completed_issues'], 1)
        self.assertEqual(epic_data['progress_percentage'], 50.0)
        self.assertEqual(epic_data['total_story_points'], 13.0)
        self.assertEqual(epic_data['completed_story_points'], 5.0)
        self.assertEqual(len(epic_data['child_issues']), 2)

    def test_timeline_and_calendar_endpoints(self):
        # Create an issue with start and due dates
        create_res = self.client.post('/api/v1/issues/', {
            'project_id': str(self.project.id),
            'title': 'Infra Terraform setup',
            'issue_type': 'TASK',
            'start_date': '2026-02-01',
            'due_date': '2026-02-15'
        }, format='json')
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)

        # Timeline endpoint
        timeline_res = self.client.get(f'/api/v1/issues/timeline/?project_id={self.project.id}')
        self.assertEqual(timeline_res.status_code, status.HTTP_200_OK)
        self.assertTrue(len(timeline_res.data) >= 1)

        # Calendar endpoint
        cal_res = self.client.get(f'/api/v1/issues/calendar/?project_id={self.project.id}&start_date=2026-02-01&end_date=2026-02-28')
        self.assertEqual(cal_res.status_code, status.HTTP_200_OK)
        self.assertTrue(len(cal_res.data) >= 1)
