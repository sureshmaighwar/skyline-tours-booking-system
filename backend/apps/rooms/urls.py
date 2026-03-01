"""
URL configuration for rooms API.
"""
from django.urls import path, include
from rest_framework.routers import DefaultRouter
from . import views

router = DefaultRouter()
router.register(r"types", views.RoomTypeViewSet, basename="roomtype")
router.register(r"amenities", views.AmenityViewSet, basename="amenity")
router.register(r"", views.RoomViewSet, basename="room")

urlpatterns = [
    path("", include(router.urls)),
]
