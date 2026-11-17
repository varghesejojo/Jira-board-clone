from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import OrganizationViewSet, InvitationViewSet

app_name = 'organizations'

router = DefaultRouter()
router.register(r'', OrganizationViewSet, basename='organization')

urlpatterns = [
    path('invitations/info/', InvitationViewSet.as_view({'get': 'info'}), name='invitation_info'),
    path('invitations/accept/', InvitationViewSet.as_view({'post': 'accept'}), name='accept_invitation'),
    path('', include(router.urls)),
]
