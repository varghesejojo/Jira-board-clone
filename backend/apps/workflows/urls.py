from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import WorkflowStatusViewSet, BoardViewSet, BoardColumnViewSet

router = DefaultRouter()
router.register(r'statuses', WorkflowStatusViewSet, basename='workflow-status')
router.register(r'boards', BoardViewSet, basename='workflow-board')
router.register(r'board-columns', BoardColumnViewSet, basename='board-column')

urlpatterns = [
    path('', include(router.urls)),
]
