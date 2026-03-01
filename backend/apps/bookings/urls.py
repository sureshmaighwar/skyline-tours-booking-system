from django.urls import path, include
from rest_framework.routers import DefaultRouter
from . import views

router = DefaultRouter()
router.register(r"holds", views.BookingHoldViewSet, basename="bookinghold")
router.register(r"reviews", views.ReviewViewSet, basename="review")
router.register(r"", views.BookingViewSet, basename="booking")

urlpatterns = [
    path("", include(router.urls)),
]
