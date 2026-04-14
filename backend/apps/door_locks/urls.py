"""
URL configuration for door locks API — /api/locks/
"""
from django.urls import path, include
from rest_framework.routers import DefaultRouter

from . import admin_api, views

router = DefaultRouter()
router.register(r"", views.DoorLockViewSet, basename="lock")

urlpatterns = [
    path("admin/stats/", admin_api.door_lock_stats, name="lock-admin-stats"),
    path(
        "admin/sync-now/",
        admin_api.sync_door_locks_now,
        name="lock-admin-sync-now",
    ),
    path(
        "admin/sync-async/",
        admin_api.sync_door_locks_async,
        name="lock-admin-sync-async",
    ),
    path(
        "admin/<int:lock_id>/access-logs/",
        admin_api.door_lock_access_logs,
        name="lock-admin-access-logs",
    ),
    path("", include(router.urls)),
]
