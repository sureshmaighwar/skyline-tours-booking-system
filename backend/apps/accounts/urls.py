from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView

from . import views

urlpatterns = [
    path("register/", views.RegisterView.as_view()),
    path("login/", views.LoginView.as_view()),
    path("logout/", views.LogoutView.as_view()),
    path("token/refresh/", TokenRefreshView.as_view()),
    path("refresh/", TokenRefreshView.as_view()),  # alias: POST /api/auth/refresh
    path("me/", views.MeView.as_view()),
    path("profile/", views.MeView.as_view()),  # alias: GET/PUT /api/auth/profile
    path("change-password/", views.ChangePasswordView.as_view()),
    path("verify-email/", views.VerifyEmailView.as_view()),
    path("forgot-password/", views.PasswordResetRequestView.as_view()),
    path("password-reset/", views.PasswordResetRequestView.as_view()),
    path("reset-password/confirm/", views.PasswordResetConfirmView.as_view()),
    path("reset-password/", views.PasswordResetConfirmView.as_view()),  # POST with token
    path("password-reset/confirm/", views.PasswordResetConfirmView.as_view()),
    path("google/", views.GoogleOAuthView.as_view()),
    path("facebook/", views.FacebookOAuthView.as_view()),
]
