"""
Maintenance API — MaintenanceScheduleViewSet.
"""
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated

from apps.core.permissions import RoleBasedPermission
from rest_framework.response import Response

from .models import MaintenanceSchedule, MaintenanceStatus
from .serializers import MaintenanceScheduleSerializer, MaintenanceScheduleCreateUpdateSerializer


def api_response(success=True, data=None, message=None, status_code=200):
    payload = {"success": success, "data": data}
    if message is not None:
        payload["message"] = message
    return Response(payload, status=status_code)


class MaintenanceScheduleViewSet(viewsets.ModelViewSet):
    """CRUD + complete + cancel."""

    permission_classes = [IsAuthenticated, RoleBasedPermission]
    rbac_resource = "maintenance"
    lookup_field = "pk"
    lookup_url_kwarg = "pk"

    def get_queryset(self):
        return MaintenanceSchedule.objects.select_related("room", "scheduled_by").order_by("-start_datetime")

    def get_serializer_class(self):
        if self.action in ("create", "update", "partial_update"):
            return MaintenanceScheduleCreateUpdateSerializer
        return MaintenanceScheduleSerializer

    def perform_create(self, serializer):
        serializer.save(scheduled_by=self.request.user)

    def list(self, request, *args, **kwargs):
        r = super().list(request, *args, **kwargs)
        return api_response(success=True, data=r.data, message="OK", status_code=r.status_code)

    def retrieve(self, request, *args, **kwargs):
        r = super().retrieve(request, *args, **kwargs)
        return api_response(success=True, data=r.data, message="OK", status_code=r.status_code)

    def create(self, request, *args, **kwargs):
        ser = self.get_serializer(data=request.data)
        ser.is_valid(raise_exception=True)
        self.perform_create(ser)
        return api_response(
            success=True,
            data=MaintenanceScheduleSerializer(ser.instance).data,
            message="Maintenance scheduled.",
            status_code=status.HTTP_201_CREATED,
        )

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        ser = self.get_serializer(instance, data=request.data, partial=partial)
        ser.is_valid(raise_exception=True)
        ser.save()
        return api_response(
            success=True,
            data=MaintenanceScheduleSerializer(ser.instance).data,
            message="Maintenance updated.",
            status_code=200,
        )

    def partial_update(self, request, *args, **kwargs):
        kwargs["partial"] = True
        return self.update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        instance.delete()
        return api_response(success=True, data=None, message="Deleted.", status_code=200)

    @action(detail=True, methods=["post"], url_path="complete")
    def complete(self, request, pk=None):
        obj = self.get_object()
        if obj.status not in (MaintenanceStatus.SCHEDULED, MaintenanceStatus.IN_PROGRESS):
            return api_response(
                success=False,
                data=None,
                message="Only scheduled or in-progress maintenance can be completed.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        obj.status = MaintenanceStatus.COMPLETED
        obj.save(update_fields=["status"])
        return api_response(
            success=True,
            data=MaintenanceScheduleSerializer(obj).data,
            message="Maintenance completed.",
            status_code=200,
        )

    @action(detail=True, methods=["post"], url_path="cancel")
    def cancel(self, request, pk=None):
        obj = self.get_object()
        if obj.status == MaintenanceStatus.CANCELLED:
            return api_response(success=False, data=None, message="Already cancelled.", status_code=status.HTTP_400_BAD_REQUEST)
        obj.status = MaintenanceStatus.CANCELLED
        obj.save(update_fields=["status"])
        return api_response(
            success=True,
            data=MaintenanceScheduleSerializer(obj).data,
            message="Maintenance cancelled.",
            status_code=200,
        )
