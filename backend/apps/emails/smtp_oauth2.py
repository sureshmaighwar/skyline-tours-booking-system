"""
Gmail / Google Workspace SMTP using XOAUTH2 (refresh token → short-lived access token).

Matches the common pattern:
  smtp.ehlo(); smtp.starttls(); smtp.ehlo();
  smtp.docmd("AUTH", "XOAUTH2 " + base64.b64encode(auth_string.encode("utf-8")).decode("ascii"))

Requires a Google OAuth client (often the same GCP project as social login) with a refresh token
obtained using scope https://mail.google.com/ (or https://www.googleapis.com/auth/gmail.send).
"""

from __future__ import annotations

import base64
import logging
import smtplib
import ssl

from django.conf import settings
from django.core.mail.backends.smtp import EmailBackend
from django.core.mail.utils import DNS_NAME

logger = logging.getLogger(__name__)


def _access_token_from_refresh() -> str:
    from google.auth.transport.requests import Request
    from google.oauth2.credentials import Credentials

    refresh = getattr(settings, "GMAIL_OAUTH_REFRESH_TOKEN", "") or ""
    client_id = getattr(settings, "GMAIL_OAUTH_CLIENT_ID", "") or ""
    client_secret = getattr(settings, "GMAIL_OAUTH_CLIENT_SECRET", "") or ""
    if not (refresh and client_id and client_secret):
        raise ValueError(
            "Gmail OAuth2 SMTP requires GMAIL_OAUTH_REFRESH_TOKEN (or GOOGLE_REFRESH_TOKEN) "
            "and GMAIL_OAUTH_CLIENT_ID / GMAIL_OAUTH_CLIENT_SECRET (or GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET)."
        )
    creds = Credentials(
        token=None,
        refresh_token=refresh,
        token_uri="https://oauth2.googleapis.com/token",
        client_id=client_id,
        client_secret=client_secret,
    )
    creds.refresh(Request())
    if not creds.token:
        raise RuntimeError("Google OAuth refresh succeeded but no access_token was returned.")
    return creds.token


def _xoauth2_auth_string(email: str, access_token: str) -> str:
    return f"user={email}\x01auth=Bearer {access_token}\x01\x01"


class GmailOAuth2SMTPBackend(EmailBackend):
    """
    Django SMTP backend that authenticates with SASL XOAUTH2 instead of a password.

    ``EMAIL_HOST_USER`` (or ``EMAIL_USER``) must be the mailbox that authorized the refresh token.
    """

    def open(self):
        if self.connection:
            return False

        if not self.username:
            if not self.fail_silently:
                raise ValueError("EMAIL_HOST_USER (or EMAIL_USER) is required for Gmail OAuth2 SMTP.")
            return None

        try:
            access_token = _access_token_from_refresh()
        except Exception as e:
            logger.exception("Gmail OAuth2 token refresh failed: %s", e)
            if not self.fail_silently:
                raise
            return None

        connection_params = {"local_hostname": DNS_NAME.get_fqdn()}
        if self.timeout is not None:
            connection_params["timeout"] = self.timeout
        if self.use_ssl:
            connection_params["context"] = self.ssl_context

        try:
            self.connection = self.connection_class(self.host, self.port, **connection_params)
            self.connection.ehlo()
            if not self.use_ssl and self.use_tls:
                self.connection.starttls(context=self.ssl_context)
                self.connection.ehlo()

            auth_string = _xoauth2_auth_string(self.username, access_token)
            blob = base64.b64encode(auth_string.encode("utf-8")).decode("ascii")
            code, response = self.connection.docmd("AUTH", f"XOAUTH2 {blob}")
            if code != 235:
                msg = f"SMTP XOAUTH2 authentication failed: {code} {response!r}"
                logger.error(msg)
                if not self.fail_silently:
                    raise RuntimeError(msg)
                try:
                    self.connection.close()
                except Exception:
                    pass
                self.connection = None
                return None
            return True
        except OSError:
            if not self.fail_silently:
                raise
            return None
