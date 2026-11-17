from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static
from drf_spectacular.views import (
    SpectacularAPIView,
    SpectacularRedocView,
    SpectacularSwaggerView,
)

api_v1_patterns = [
    path('auth/', include('apps.authentication.urls')),
    path('organizations/', include('apps.organizations.urls')),
    path('teams/', include('apps.teams.urls')),
    path('projects/', include('apps.projects.urls')),
    path('workflows/', include('apps.workflows.urls')),
    path('issues/', include('apps.issues.urls')),
    path('sprints/', include('apps.sprints.urls')),
    path('notifications/', include('apps.notifications.urls')),
    path('analytics/', include('apps.analytics.urls')),
]

urlpatterns = [
    path('admin/', admin.site.urls),
    # API schema & docs
    path('api/schema/', SpectacularAPIView.as_view(), name='schema'),
    path('api/docs/swagger/', SpectacularSwaggerView.as_view(url_name='schema'), name='swagger-ui'),
    path('api/docs/redoc/', SpectacularRedocView.as_view(url_name='schema'), name='redoc'),
    # Versioned API routes
    path('api/v1/', include((api_v1_patterns, 'v1'))),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
