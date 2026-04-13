"""
URL configuration for reservations API — /api/reservations/
"""
from django.urls import path, include
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register(r"holds", views.ReservationHoldViewSet, basename="reservation-hold")
router.register(r"reviews", views.ReviewViewSet, basename="review")
router.register(r"", views.ReservationViewSet, basename="reservation")

urlpatterns = [
    path("create/", views.create_reservation, name="create_reservation"),
    path("<int:pk>/cancel/", views.cancel_reservation, name="cancel_reservation"),
    path("", include(router.urls)),
]
