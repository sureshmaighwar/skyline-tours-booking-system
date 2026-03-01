"""
URL configuration for door locks API.
"""
from django.urls import path
from . import views

urlpatterns = [
    path("", views.DoorLockViewSet.as_view({"get": "list"}), name="lock-list"),
    path("<uuid:room_id>/unlock/", views.LockUnlockView.as_view()),
    path("<uuid:room_id>/lock/", views.LockLockView.as_view()),
    path("<uuid:room_id>/status/", views.LockStatusView.as_view()),
    path("<uuid:room_id>/card/", views.LockCardRegisterView.as_view()),
    path("<uuid:room_id>/card/<str:card_id>/", views.LockCardDeleteView.as_view()),
    path("<uuid:room_id>/access-logs/", views.LockAccessLogsView.as_view()),
    path("<uuid:room_id>/generate-code/", views.LockGenerateCodeView.as_view()),
]
