"""
URL configuration for door locks API — /api/locks/
"""
from django.urls import path, include
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register(r"", views.DoorLockViewSet, basename="lock")

urlpatterns = [
    path("", include(router.urls)),
]
