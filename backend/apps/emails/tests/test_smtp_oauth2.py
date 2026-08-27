"""Gmail XOAUTH2 SMTP helper tests (no network)."""

from apps.emails.smtp_oauth2 import _xoauth2_auth_string


def test_xoauth2_auth_string_sasl_format():
    s = _xoauth2_auth_string("info@example.com", "ya29.access")
    assert s.startswith("user=info@example.com")
    assert s.endswith("\x01\x01")
    assert "\x01auth=Bearer ya29.access\x01" in s
