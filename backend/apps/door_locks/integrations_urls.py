from django.urls import path

from .integrations_views import CardLockIngestView

urlpatterns = [
    path("events/", CardLockIngestView.as_view(), name="cardlock-ingest-events"),
]
