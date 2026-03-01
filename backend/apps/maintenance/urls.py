"""
Maintenance URL configuration.
"""
from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import MaintenanceScheduleViewSet

app_name = "maintenance"
router = DefaultRouter()
router.register(r"", MaintenanceScheduleViewSet, basename="maintenance")

urlpatterns = [
    path("", include(router.urls)),
]
