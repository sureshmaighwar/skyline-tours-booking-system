"""
Contact app API views: POST contact form, GET FAQs.
"""
import logging

from django.db import DatabaseError, OperationalError, ProgrammingError
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.throttling import PublicRateThrottle

from .models import ContactSubmission, FAQ
from .serializers import ContactSubmissionSerializer, FAQSerializer
from .services import notify_admin_new_contact, notify_guest_contact_received

logger = logging.getLogger(__name__)


class ContactSubmitView(APIView):
    """
    POST /api/contact/
    Accepts multipart/form-data or JSON: name, email, phone (optional), subject, message, attachment (optional, max 5MB).
    """

    permission_classes = [AllowAny]
    throttle_classes = [PublicRateThrottle]

    def post(self, request):
        # Support both form data (with file) and JSON
        if request.content_type and "multipart/form-data" in request.content_type:
            data = request.data
        else:
            data = request.data

        serializer = ContactSubmissionSerializer(data=data)
        serializer.is_valid(raise_exception=True)
        instance = serializer.save()

        logger.info(
            "Contact submission from %s subject=%s",
            serializer.validated_data.get("email"),
            serializer.validated_data.get("subject"),
        )
        try:
            notify_admin_new_contact(instance)
        except Exception:
            logger.warning("Contact admin notification failed", exc_info=True)
        try:
            notify_guest_contact_received(instance)
        except Exception:
            logger.warning("Contact guest acknowledgement failed", exc_info=True)

        return Response(
            {"message": "Thank you for your message. We will get back to you soon."},
            status=status.HTTP_201_CREATED,
        )


class FAQListView(APIView):
    """
    GET /api/faqs/
    Returns active FAQs ordered by order, id. No auth required.
    """

    permission_classes = [AllowAny]
    throttle_classes = [PublicRateThrottle]

    def get(self, request):
        try:
            qs = FAQ.objects.filter(is_active=True)
            serializer = FAQSerializer(qs, many=True)
            return Response(serializer.data)
        except (OperationalError, ProgrammingError, DatabaseError) as e:
            logger.warning("FAQ list unavailable (table or DB error): %s", e)
            return Response([])
