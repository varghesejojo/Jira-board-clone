from django.urls import path
from .views import DashboardAnalyticsView, ProjectReportsView

app_name = 'analytics'

urlpatterns = [
    path('dashboard/', DashboardAnalyticsView.as_view(), name='dashboard'),
    path('reports/', ProjectReportsView.as_view(), name='reports'),
]
