from django.urls import path
from . import views

urlpatterns = [
    path("", views.ContactSubmitView.as_view()),
]
