"""
URL configuration for rooms API.
"""
from django.urls import path, include, re_path
from rest_framework.routers import DefaultRouter
from . import views

router = DefaultRouter()
router.register(r"types", views.RoomTypeViewSet, basename="roomtype")
router.register(r"amenities", views.AmenityViewSet, basename="amenity")
router.register(r"platforms", views.PlatformViewSet, basename="platform")
router.register(r"room-platforms", views.RoomPlatformViewSet, basename="room-platform")
router.register(r"images", views.RoomImageViewSet, basename="room-image")
router.register(r"", views.RoomViewSet, basename="room")

urlpatterns = [
    path("create/", views.create_room, name="create_room"),
    path("<int:pk>/update/", views.update_room, name="update_room"),
    path("<int:pk>/delete/", views.delete_room, name="delete_room"),
    re_path(
        r"^(?P<room_id>[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}|[0-9]+)/reviews/$",
        views.room_public_reviews,
        name="room-public-reviews",
    ),
    path("", include(router.urls)),
]
