"""
Service-to-service ingest for Booking.com extranet scraper (``booking.com_scraping``).
"""
import secrets

from django.conf import settings
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.bookings.ota_booking_com import ingest_payload


def _authorized(request) -> bool:
    secret = getattr(settings, "BOOKING_COM_INGEST_SECRET", "") or ""
    if not secret.strip():
        return False
    auth = request.headers.get("Authorization") or ""
    if auth.startswith("Bearer "):
        token = auth[7:].strip()
        return secrets.compare_digest(token, secret.strip())
    key = request.headers.get("X-Booking-Com-Ingest-Key") or request.headers.get(
        "X-Api-Key"
    )
    if key:
        return secrets.compare_digest(key.strip(), secret.strip())
    return False


class BookingComIngestView(APIView):
    """
    POST JSON body as produced by ``booking.com_scraping/main.py`` ``send_bookings_to_api``:

    ``{ "source": "booking_scrap", "bookings": [ ... ] }``
    """

    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request, *args, **kwargs):
        if not _authorized(request):
            return Response({"detail": "Unauthorized"}, status=status.HTTP_401_UNAUTHORIZED)
        body = request.data
        if not isinstance(body, dict):
            return Response({"detail": "Expected JSON object"}, status=status.HTTP_400_BAD_REQUEST)
        reconcile = body.get("reconcile")
        if reconcile is None:
            reconcile = getattr(settings, "BOOKING_COM_RECONCILE_ON_INGEST", True)
        try:
            result = ingest_payload(body, reconcile=bool(reconcile))
        except Exception as exc:
            return Response(
                {"detail": str(exc)},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
        return Response(result, status=status.HTTP_200_OK)
