from datetime import date, timedelta
from django.test import TestCase
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient
from rest_framework import status
from apps.organizations.models import Organization, OrganizationMembership, OrganizationInvitation
from apps.projects.models import Project, ProjectMembership
from apps.workflows.models import WorkflowStatus
from apps.workflows.services import ensure_project_workflow_statuses
from apps.issues.models import Issue, IssueAttachment
from apps.issues.services import create_issue, add_comment, log_work
from apps.sprints.models import Sprint

User = get_user_model()

class EnterpriseE2EAndSecurityTests(TestCase):
    """
    End-to-End Enterprise Integration & Security Audit Suite.
    Validates complete lifecycle workflows, cross-tenant isolation, RBAC,
    and file upload security gates.
    """
    def setUp(self):
        self.client = APIClient()

        # 1. Register Org Admin
        self.admin_user = User.objects.create_user(
            username='e2e_admin',
            email='admin@acme-corp.com',
            password='SecureAdminPassword123!',
            first_name='Admin',
            last_name='User'
        )

        # 2. Register Developer
        self.dev_user = User.objects.create_user(
            username='e2e_dev',
            email='dev@acme-corp.com',
            password='SecureDevPassword123!',
            first_name='Dev',
            last_name='Coder'
        )

        # 3. Create Org A
        self.org_a = Organization.objects.create(name='Acme Corp', slug='acme-corp')
        OrganizationMembership.objects.create(organization=self.org_a, user=self.admin_user, role='ORG_ADMIN')
        OrganizationMembership.objects.create(organization=self.org_a, user=self.dev_user, role='MEMBER')

        # 4. Authenticate Admin
        login_res = self.client.post('/api/v1/auth/login/', {
            'email': 'admin@acme-corp.com',
            'password': 'SecureAdminPassword123!'
        })
        self.admin_token = login_res.data['tokens']['access']
        self.client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {self.admin_token}',
            HTTP_X_ORGANIZATION_ID=str(self.org_a.id)
        )

    def test_complete_saas_lifecycle(self):
        # Step 1: Create Project
        proj_res = self.client.post('/api/v1/projects/', {
            'name': 'Cloud Infrastructure',
            'key': 'CLOUD',
            'project_type': 'SCRUM',
            'description': 'Main cloud modernization project'
        })
        self.assertEqual(proj_res.status_code, status.HTTP_201_CREATED)
        project_id = proj_res.data['project']['id']
        project = Project.objects.get(id=project_id)
        ensure_project_workflow_statuses(project)

        # Step 2: Add Developer to Project
        add_mem_res = self.client.post(f'/api/v1/projects/{project_id}/members/', {
            'user_id': str(self.dev_user.id),
            'role': 'DEVELOPER'
        })
        self.assertEqual(add_mem_res.status_code, status.HTTP_201_CREATED)

        # Step 3: Create Issues (Story, Bug, Epic)
        story_res = self.client.post('/api/v1/issues/', {
            'project_id': project_id,
            'title': 'Deploy Kubernetes cluster',
            'issue_type': 'STORY',
            'priority': 'HIGH',
            'story_points': 8,
            'assignee_id': str(self.dev_user.id)
        })
        self.assertEqual(story_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(story_res.data['issue']['key'], 'CLOUD-1')
        story_id = story_res.data['issue']['id']

        bug_res = self.client.post('/api/v1/issues/', {
            'project_id': project_id,
            'title': 'Fix memory leak on worker nodes',
            'issue_type': 'BUG',
            'priority': 'HIGHEST',
            'story_points': 5,
            'assignee_id': str(self.dev_user.id)
        })
        self.assertEqual(bug_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(bug_res.data['issue']['key'], 'CLOUD-2')
        bug_id = bug_res.data['issue']['id']

        # Step 4: Create and Plan Sprint
        today = date.today()
        sprint_res = self.client.post('/api/v1/sprints/', {
            'project_id': project_id,
            'name': 'Sprint 1',
            'goal': 'K8s deployment',
            'start_date': (today).isoformat(),
            'end_date': (today + timedelta(days=14)).isoformat()
        })
        self.assertEqual(sprint_res.status_code, status.HTTP_201_CREATED)
        sprint_id = sprint_res.data['id']

        # Assign both issues to Sprint 1
        self.client.patch(f'/api/v1/issues/{story_id}/reorder/', {'sprint_id': sprint_id})
        self.client.patch(f'/api/v1/issues/{bug_id}/reorder/', {'sprint_id': sprint_id})

        # Step 5: Start Sprint 1
        start_res = self.client.post(f'/api/v1/sprints/{sprint_id}/start/')
        self.assertEqual(start_res.status_code, status.HTTP_200_OK)

        # Step 6: Move Story to DONE and log work
        done_status = WorkflowStatus.objects.get(project=project, name='Done')
        self.client.patch(f'/api/v1/issues/{story_id}/reorder/', {'status_id': str(done_status.id)})
        worklog_res = self.client.post(f'/api/v1/issues/{story_id}/worklogs/', {
            'time_spent_minutes': 180,
            'description': 'Provisioned Terraform EKS infrastructure'
        })
        self.assertEqual(worklog_res.status_code, status.HTTP_201_CREATED)

        # Add comment with mention
        comment_res = self.client.post(f'/api/v1/issues/{story_id}/comments/', {
            'content': 'Great job @e2e_dev on this deployment!'
        })
        self.assertEqual(comment_res.status_code, status.HTTP_201_CREATED)

        # Step 7: Complete Sprint 1 -> Open Bug CLOUD-2 should roll over to Backlog
        complete_res = self.client.post(f'/api/v1/sprints/{sprint_id}/complete/')
        self.assertEqual(complete_res.status_code, status.HTTP_200_OK)

        # Verify CLOUD-2 sprint is now None (rolled over)
        bug_issue = Issue.objects.get(id=bug_id)
        self.assertIsNone(bug_issue.sprint)

        # Step 8: Verify Dashboard Analytics & Reports reflect completed lifecycle
        dash_res = self.client.get(f'/api/v1/analytics/dashboard/?project_id={project_id}')
        self.assertEqual(dash_res.status_code, status.HTTP_200_OK)
        self.assertEqual(dash_res.data['summary']['total_tasks'], 2)
        self.assertEqual(dash_res.data['summary']['completed_tasks'], 1)

        reports_res = self.client.get(f'/api/v1/analytics/reports/?project_id={project_id}&sprint_id={sprint_id}')
        self.assertEqual(reports_res.status_code, status.HTTP_200_OK)
        self.assertTrue(len(reports_res.data['velocity']) >= 1)

    def test_file_upload_security_validation(self):
        # Create an issue
        project = Project.objects.create(organization=self.org_a, name='Security Proj', key='SEC', lead=self.admin_user)
        ensure_project_workflow_statuses(project)
        todo_status = WorkflowStatus.objects.get(project=project, name='To Do')
        issue = Issue.objects.create(
            organization=self.org_a,
            project=project,
            key='SEC-1',
            title='Security audit task',
            status=todo_status,
            reporter=self.admin_user
        )

        # 1. Attempt upload of malicious executable -> should be blocked
        malicious_file = SimpleUploadedFile("payload.exe", b"MZexecutabledata", content_type="application/x-msdownload")
        res_malicious = self.client.post(
            f'/api/v1/issues/{issue.id}/attachments/',
            {'file': malicious_file},
            format='multipart'
        )
        self.assertEqual(res_malicious.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('forbidden', res_malicious.data['detail'])

        # 2. Attempt upload of script -> should be blocked
        script_file = SimpleUploadedFile("script.sh", b"#!/bin/bash\nrm -rf /", content_type="application/x-sh")
        res_script = self.client.post(
            f'/api/v1/issues/{issue.id}/attachments/',
            {'file': script_file},
            format='multipart'
        )
        self.assertEqual(res_script.status_code, status.HTTP_400_BAD_REQUEST)

        # 3. Valid safe file (PNG or PDF) -> should succeed
        safe_file = SimpleUploadedFile("architecture.png", b"\x89PNG\r\n\x1a\nfakeimage", content_type="image/png")
        res_safe = self.client.post(
            f'/api/v1/issues/{issue.id}/attachments/',
            {'file': safe_file},
            format='multipart'
        )
        self.assertEqual(res_safe.status_code, status.HTTP_201_CREATED)
        self.assertTrue(res_safe.data['success'])

    def test_strict_cross_tenant_isolation(self):
        # Create Org B with different user
        org_b_user = User.objects.create_user(
            username='rival_user',
            email='rival@other-corp.com',
            password='RivalPassword123!'
        )
        org_b = Organization.objects.create(name='Other Corp', slug='other-corp')
        OrganizationMembership.objects.create(organization=org_b, user=org_b_user, role='ORG_ADMIN')

        project_b = Project.objects.create(organization=org_b, name='Secret B', key='SEC_B', lead=org_b_user)
        ensure_project_workflow_statuses(project_b)
        todo_status_b = WorkflowStatus.objects.get(project=project_b, name='To Do')
        issue_b = Issue.objects.create(
            organization=org_b,
            project=project_b,
            key='SEC_B-1',
            title='Confidential Org B task',
            status=todo_status_b,
            reporter=org_b_user
        )

        # Admin of Org A tries to access Org B's issue
        res_issue = self.client.get(f'/api/v1/issues/{issue_b.id}/')
        self.assertEqual(res_issue.status_code, status.HTTP_404_NOT_FOUND)

        # Admin of Org A attempts to spoof X-Organization-ID header to Org B
        self.client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {self.admin_token}',
            HTTP_X_ORGANIZATION_ID=str(org_b.id)
        )
        res_spoof = self.client.get('/api/v1/projects/')
        # Empty queryset or filtered to memberships
        for p in res_spoof.data.get('results', res_spoof.data):
            self.assertNotEqual(p['id'], str(project_b.id))
