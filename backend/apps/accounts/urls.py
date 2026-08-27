from django.urls import path

from . import views
from .jwt_views import TokenRefreshView

urlpatterns = [
    path("register/", views.RegisterView.as_view(), name="register"),
    path("login/", views.LoginView.as_view(), name="login"),
    path("logout/", views.LogoutView.as_view(), name="logout"),
    path("token/refresh/", TokenRefreshView.as_view(), name="token_refresh"),
    path("refresh/", TokenRefreshView.as_view(), name="token_refresh_alias"),
    path("me/", views.MeView.as_view(), name="me"),
    path("profile/", views.MeView.as_view(), name="profile"),
    path("change-password/", views.ChangePasswordView.as_view(), name="change_password"),
    path("verify-email/", views.VerifyEmailView.as_view(), name="verify_email"),
    path(
        "resend-verification/",
        views.ResendVerificationView.as_view(),
        name="resend_verification",
    ),
    path("forgot-password/", views.PasswordResetRequestView.as_view(), name="forgot_password"),
    path("password-reset/", views.PasswordResetRequestView.as_view(), name="password_reset"),
    path(
        "reset-password/confirm/",
        views.PasswordResetConfirmView.as_view(),
        name="reset_password_confirm",
    ),
    path("reset-password/", views.PasswordResetConfirmView.as_view(), name="reset_password"),
    path(
        "password-reset/confirm/",
        views.PasswordResetConfirmView.as_view(),
        name="password_reset_confirm",
    ),
    path("google/", views.GoogleOAuthView.as_view(), name="google_oauth"),
    path("facebook/", views.FacebookOAuthView.as_view(), name="facebook_oauth"),
]
