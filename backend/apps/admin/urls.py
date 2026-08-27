"""
Admin dashboard URL configuration - all under /api/admin/.
"""
from django.urls import path, include
from rest_framework.routers import DefaultRouter

from apps.door_locks.admin_views import AdminCardLockSyncEventViewSet, AdminDoorLockViewSet

from . import views

router = DefaultRouter()
router.register(r"stats", views.AdminDashboardViewSet, basename="admin-stats")
router.register(r"bookings", views.AdminBookingViewSet, basename="admin-bookings")
router.register(r"reservations", views.AdminBookingViewSet, basename="admin-reservations")
router.register(r"user-types", views.AdminUserTypeViewSet, basename="admin-user-types")
router.register(r"room-types", views.AdminRoomTypeViewSet, basename="admin-room-types")
router.register(r"amenities", views.AdminAmenityViewSet, basename="admin-amenities")
router.register(r"buildings", views.AdminBuildingViewSet, basename="admin-buildings")
router.register(r"floors", views.AdminFloorViewSet, basename="admin-floors")
router.register(r"room-platforms", views.AdminRoomPlatformViewSet, basename="admin-room-platforms")
router.register(r"rooms", views.AdminRoomViewSet, basename="admin-rooms")
router.register(
    r"ota-room-mappings",
    views.AdminOtaRoomMappingViewSet,
    basename="admin-ota-room-mappings",
)
router.register(r"customers", views.AdminCustomerViewSet, basename="admin-customers")
router.register(r"employees", views.AdminEmployeeViewSet, basename="admin-employees")
router.register(r"reports", views.AdminReportViewSet, basename="admin-reports")
router.register(r"system-health", views.AdminSystemHealthViewSet, basename="admin-system-health")
router.register(r"settings", views.AdminSettingsViewSet, basename="admin-settings")
router.register(
    r"communications",
    views.AdminCommunicationsViewSet,
    basename="admin-communications",
)
router.register(r"door-locks", AdminDoorLockViewSet, basename="admin-door-locks")
router.register(
    r"cardlock-sync-events",
    AdminCardLockSyncEventViewSet,
    basename="admin-cardlock-sync-events",
)

# Register before router.urls: the detail route `reservations/<id>/` otherwise matches
# `reservations/export/` with id="export" and returns 404.
_booking_export_view = views.AdminBookingViewSet.as_view({"get": "export"})
_booking_import_preview_view = views.AdminBookingViewSet.as_view({"post": "import_booking_com_preview"})
_booking_import_commit_view = views.AdminBookingViewSet.as_view({"post": "import_booking_com_commit"})

urlpatterns = [
    path("reservations/export/", _booking_export_view, name="admin-reservations-export"),
    path(
        "reservations/import-booking-com-preview/",
        _booking_import_preview_view,
        name="admin-reservations-import-booking-preview",
    ),
    path(
        "reservations/import-booking-com-commit/",
        _booking_import_commit_view,
        name="admin-reservations-import-booking-commit",
    ),
    path("", include(router.urls)),
]
