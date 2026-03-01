"""
Security headers middleware: CSP, X-Frame-Options, X-Content-Type-Options, X-XSS-Protection, HSTS, Referrer-Policy.
Applied to all responses; strict in production, relaxed in DEBUG.
"""
from django.utils.deprecation import MiddlewareMixin
from django.conf import settings


class SecurityHeadersMiddleware(MiddlewareMixin):
    """
    Add security-related headers to every response.
    In DEBUG, CSP is report-only and HSTS is skipped to allow HTTP.
    """

    def process_response(self, request, response):
        if "X-Frame-Options" not in response:
            response["X-Frame-Options"] = "DENY"
        if "X-Content-Type-Options" not in response:
            response["X-Content-Type-Options"] = "nosniff"
        if "X-XSS-Protection" not in response:
            response["X-XSS-Protection"] = "1; mode=block"
        if "Referrer-Policy" not in response:
            response["Referrer-Policy"] = getattr(
                settings, "SECURITY_REFERRER_POLICY", "strict-origin-when-cross-origin"
            )
        if not getattr(settings, "DEBUG", True):
            if "Strict-Transport-Security" not in response:
                max_age = getattr(settings, "SECURE_HSTS_SECONDS", 31536000)
                hsts = f"max-age={max_age}"
                if getattr(settings, "SECURE_HSTS_INCLUDE_SUBDOMAINS", False):
                    hsts += "; includeSubDomains"
                if getattr(settings, "SECURE_HSTS_PRELOAD", False):
                    hsts += "; preload"
                response["Strict-Transport-Security"] = hsts
        csp = getattr(settings, "CSP_HEADER", None)
        if csp and "Content-Security-Policy" not in response:
            if getattr(settings, "DEBUG", True):
                response["Content-Security-Policy-Report-Only"] = csp
            else:
                response["Content-Security-Policy"] = csp
        return response
