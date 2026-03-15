"""
Admin dashboard URL configuration - all under /api/admin/.
"""
from django.urls import path, include
from rest_framework.routers import DefaultRouter
from . import views

router = DefaultRouter()
router.register(r"stats", views.AdminDashboardViewSet, basename="admin-stats")
router.register(r"bookings", views.AdminBookingViewSet, basename="admin-bookings")
router.register(r"rooms", views.AdminRoomViewSet, basename="admin-rooms")
router.register(r"customers", views.AdminCustomerViewSet, basename="admin-customers")
router.register(r"employees", views.AdminEmployeeViewSet, basename="admin-employees")
router.register(r"reports", views.AdminReportViewSet, basename="admin-reports")
router.register(r"system-health", views.AdminSystemHealthViewSet, basename="admin-system-health")
router.register(r"settings", views.AdminSettingsViewSet, basename="admin-settings")

urlpatterns = [
    path("", include(router.urls)),
]
