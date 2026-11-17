from django.test import TestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from rest_framework import status
from apps.organizations.models import Organization, OrganizationMembership
from apps.projects.models import Project, ProjectMembership
from apps.teams.models import Team, TeamMembership

User = get_user_model()

class ProjectAndTeamTests(TestCase):
    def setUp(self):
        self.client = APIClient()

        # Create user and organization
        self.user = User.objects.create_user(
            username='projectlead',
            email='lead@atlassian-clone.com',
            password='SecurePassword123!',
            first_name='Marcus',
            last_name='Aurelius'
        )
        self.org = Organization.objects.create(name='Rome Enterprise', slug='rome-ent')
        OrganizationMembership.objects.create(
            organization=self.org,
            user=self.user,
            role=OrganizationMembership.OrgRole.ORG_ADMIN
        )

        # Login and set credentials
        res = self.client.post('/api/v1/auth/login/', {
            'email': 'lead@atlassian-clone.com',
            'password': 'SecurePassword123!'
        })
        self.token = res.data['tokens']['access']
        self.client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {self.token}',
            HTTP_X_ORGANIZATION_ID=str(self.org.id)
        )

    def test_create_project_with_custom_key(self):
        data = {
            'name': 'Core Platform',
            'key': 'CORE',
            'project_type': 'SCRUM',
            'description': 'Main backend services',
            'priority': 'HIGH'
        }
        response = self.client.post('/api/v1/projects/', data, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['project']['key'], 'CORE')
        self.assertEqual(response.data['project']['name'], 'Core Platform')

        # Check DB
        project = Project.objects.get(key='CORE', organization=self.org)
        self.assertEqual(project.lead, self.user)
        self.assertTrue(ProjectMembership.objects.filter(
            project=project,
            user=self.user,
            role=ProjectMembership.Role.PROJECT_MANAGER
        ).exists())

    def test_create_project_with_auto_generated_key(self):
        data = {
            'name': 'Mobile Application Frontend',
            'project_type': 'KANBAN',
            'priority': 'MEDIUM'
        }
        response = self.client.post('/api/v1/projects/', data, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        key = response.data['project']['key']
        self.assertTrue(len(key) >= 2)
        self.assertTrue(key.isupper())

    def test_team_creation_and_membership(self):
        team_res = self.client.post('/api/v1/teams/', {
            'name': 'DevOps Engineers',
            'description': 'Infrastructure and deployment pipelines'
        }, format='json')
        self.assertEqual(team_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(team_res.data['team']['name'], 'DevOps Engineers')

        team = Team.objects.get(name='DevOps Engineers', organization=self.org)
        self.assertEqual(team.lead, self.user)
        self.assertTrue(TeamMembership.objects.filter(team=team, user=self.user).exists())

    def test_multi_tenant_project_isolation(self):
        # Create Project in Org A
        self.client.post('/api/v1/projects/', {'name': 'Secret Alpha', 'key': 'ALPHA'}, format='json')

        # Create Org B with different user
        user2 = User.objects.create_user(
            username='outsider',
            email='outsider@competitor.com',
            password='Password123!'
        )
        org2 = Organization.objects.create(name='Competitor Inc', slug='competitor')
        OrganizationMembership.objects.create(
            organization=org2,
            user=user2,
            role=OrganizationMembership.OrgRole.ORG_ADMIN
        )

        res2 = self.client.post('/api/v1/auth/login/', {'email': 'outsider@competitor.com', 'password': 'Password123!'})
        token2 = res2.data['tokens']['access']

        # Query projects from Org B context
        self.client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {token2}',
            HTTP_X_ORGANIZATION_ID=str(org2.id)
        )
        list_res = self.client.get('/api/v1/projects/')
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)

        # Confirm Org A project is completely invisible to Org B
        project_keys = [p['key'] for p in list_res.data.get('results', list_res.data)]
        self.assertNotIn('ALPHA', project_keys)
