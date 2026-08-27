"""
URL configuration for Skyline Tours Room Booking System.
"""

from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static

from config.views import health, metrics
from apps.bookings.integrations_views import BookingComIngestView, BookingComScraperReportView

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health/", health),
    path("api/integrations/booking-com/ingest/", BookingComIngestView.as_view()),
    path("api/integrations/booking-com/report/", BookingComScraperReportView.as_view()),
    path("metrics/", metrics),
    path("api/auth/", include("apps.accounts.urls")),
    path("oauth/", include("social_django.urls", namespace="social")),
    path("accounts/", include("allauth.urls")),
    path("api/rooms/", include("apps.rooms.urls")),
    path("api/reservations/", include("apps.bookings.urls")),
    path("api/locks/", include("apps.door_locks.urls")),
    path("api/transactions/", include("apps.payments.urls")),
    path("api/maintenance/", include("apps.maintenance.urls")),
    path("api/admin/", include("apps.admin.urls")),
    path("api/integrations/cardlock/", include("apps.door_locks.integrations_urls")),
    path("api/contact/", include("apps.contact.urls")),
    path("api/faqs/", include("apps.contact.faq_urls")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
    urlpatterns += static(settings.STATIC_URL, document_root=settings.STATIC_ROOT)
