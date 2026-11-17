from django.test import TestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from rest_framework import status
from apps.organizations.models import Organization, OrganizationMembership, OrganizationInvitation

User = get_user_model()

class AuthenticationAndOrganizationTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_user_registration_with_organization(self):
        data = {
            'first_name': 'Sarah',
            'last_name': 'Connor',
            'email': 'sarah@skynet-resistance.com',
            'password': 'SecurePassword123!',
            'organization_name': 'Cyberdyne Systems'
        }
        response = self.client.post('/api/v1/auth/register/', data, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(response.data['success'])
        self.assertEqual(response.data['user']['email'], 'sarah@skynet-resistance.com')
        self.assertEqual(response.data['organization']['name'], 'Cyberdyne Systems')
        self.assertIn('access', response.data['tokens'])
        self.assertIn('refresh', response.data['tokens'])

        # Verify DB records
        user = User.objects.get(email='sarah@skynet-resistance.com')
        org = Organization.objects.get(name='Cyberdyne Systems')
        membership = OrganizationMembership.objects.get(user=user, organization=org)
        self.assertEqual(membership.role, OrganizationMembership.OrgRole.ORG_ADMIN)

    def test_user_login(self):
        User.objects.create_user(
            username='johndoe',
            email='john@example.com',
            password='TestPassword123!',
            first_name='John',
            last_name='Doe'
        )
        response = self.client.post('/api/v1/auth/login/', {
            'email': 'john@example.com',
            'password': 'TestPassword123!'
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('tokens', response.data)
        self.assertEqual(response.data['user']['email'], 'john@example.com')

    def test_member_invitation_flow(self):
        # Register owner
        owner_res = self.client.post('/api/v1/auth/register/', {
            'first_name': 'Alice',
            'last_name': 'Smith',
            'email': 'alice@company.com',
            'password': 'ComplexPassword123!',
            'organization_name': 'Acme Corp'
        }, format='json')
        token = owner_res.data['tokens']['access']
        org_id = owner_res.data['organization']['id']

        # Authenticate client
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')

        # Invite Bob
        invite_res = self.client.post(f'/api/v1/organizations/{org_id}/members/', {
            'email': 'bob@company.com',
            'role': OrganizationMembership.OrgRole.MEMBER
        }, format='json')
        self.assertEqual(invite_res.status_code, status.HTTP_201_CREATED)
        invite_token = invite_res.data['invitation']['token']

        # Register Bob
        self.client.credentials() # Clear credentials
        bob_res = self.client.post('/api/v1/auth/register/', {
            'first_name': 'Bob',
            'last_name': 'Jones',
            'email': 'bob@company.com',
            'password': 'BobPassword123!'
        }, format='json')
        bob_token = bob_res.data['tokens']['access']

        # Bob accepts invite
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {bob_token}')
        accept_res = self.client.post('/api/v1/organizations/invitations/accept/', {
            'token': invite_token
        }, format='json')
        self.assertEqual(accept_res.status_code, status.HTTP_200_OK)

        # Verify Bob is member of Acme Corp
        bob_user = User.objects.get(email='bob@company.com')
        self.assertTrue(OrganizationMembership.objects.filter(
            organization_id=org_id,
            user=bob_user,
            role=OrganizationMembership.OrgRole.MEMBER
        ).exists())
