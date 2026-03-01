"""
Maintenance API - MaintenanceScheduleViewSet.
"""
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import MaintenanceSchedule, MaintenanceStatus
from .serializers import MaintenanceScheduleSerializer, MaintenanceScheduleCreateUpdateSerializer


class MaintenanceScheduleViewSet(viewsets.ModelViewSet):
    """
    CRUD for maintenance schedules. List can be filtered by room, status, date range.
    """
    permission_classes = [IsAuthenticated]
    lookup_field = "uuid"
    lookup_url_kwarg = "uuid"

    def get_queryset(self):
        return MaintenanceSchedule.objects.select_related("room", "scheduled_by").order_by("-start_datetime")

    def get_serializer_class(self):
        if self.action in ("create", "update", "partial_update"):
            return MaintenanceScheduleCreateUpdateSerializer
        return MaintenanceScheduleSerializer

    def perform_create(self, serializer):
        serializer.save(scheduled_by=self.request.user)

    @action(detail=True, methods=["post"], url_path="start")
    def start_maintenance(self, request, uuid=None):
        """Set status to in_progress."""
        obj = self.get_object()
        if obj.status != MaintenanceStatus.SCHEDULED:
            return Response({"detail": "Only scheduled maintenance can be started."}, status=status.HTTP_400_BAD_REQUEST)
        obj.status = MaintenanceStatus.IN_PROGRESS
        obj.save(update_fields=["status", "updated_at"])
        return Response(MaintenanceScheduleSerializer(obj).data)

    @action(detail=True, methods=["post"], url_path="complete")
    def complete_maintenance(self, request, uuid=None):
        """Set status to completed."""
        obj = self.get_object()
        if obj.status not in (MaintenanceStatus.SCHEDULED, MaintenanceStatus.IN_PROGRESS):
            return Response({"detail": "Only scheduled or in-progress maintenance can be completed."}, status=status.HTTP_400_BAD_REQUEST)
        obj.status = MaintenanceStatus.COMPLETED
        obj.save(update_fields=["status", "updated_at"])
        return Response(MaintenanceScheduleSerializer(obj).data)

    @action(detail=True, methods=["post"], url_path="cancel")
    def cancel_maintenance(self, request, uuid=None):
        """Set status to cancelled."""
        obj = self.get_object()
        if obj.status == MaintenanceStatus.CANCELLED:
            return Response({"detail": "Already cancelled."}, status=status.HTTP_400_BAD_REQUEST)
        obj.status = MaintenanceStatus.CANCELLED
        obj.save(update_fields=["status", "updated_at"])
        return Response(MaintenanceScheduleSerializer(obj).data)
