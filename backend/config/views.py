"""
Health and metrics endpoints for deployment and monitoring.
No auth required for /api/health/ and /metrics/ (allow in Nginx/firewall as needed).
"""

import time
from django.http import JsonResponse, HttpResponse
from django.db import connection
from django.conf import settings
from django.views.decorators.http import require_GET
from django.views.decorators.csrf import csrf_exempt


@require_GET
@csrf_exempt
def health(request):
    """Health check for load balancers and Kubernetes. Returns 200 if app and DB are OK."""
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
        db_ok = True
    except Exception:
        db_ok = False

    status = 200 if db_ok else 503
    payload = {
        "status": "ok" if db_ok else "degraded",
        "database": "ok" if db_ok else "error",
        "timestamp": time.time(),
    }
    return JsonResponse(payload, status=status)


@require_GET
@csrf_exempt
def metrics(request):
    """Prometheus-style metrics (plain text). Optional: protect with Nginx auth or IP allowlist."""
    lines = []
    # Application info
    lines.append("# HELP skyline_app_info Application version info")
    lines.append("# TYPE skyline_app_info gauge")
    lines.append('skyline_app_info{version="2.2"} 1')
    # Django debug
    lines.append("# HELP skyline_debug Django DEBUG flag")
    lines.append("# TYPE skyline_debug gauge")
    lines.append("skyline_debug %d" % (1 if getattr(settings, "DEBUG", False) else 0))
    return HttpResponse("\n".join(lines) + "\n", content_type="text/plain; charset=utf-8")
