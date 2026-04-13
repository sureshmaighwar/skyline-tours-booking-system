"""django-filter for transactions_log (prompt_08)."""
from django.utils.dateparse import parse_date, parse_datetime

from django_filters import rest_framework as filters

from .models import TransactionLog


class TransactionLogFilter(filters.FilterSet):
    date_start = filters.CharFilter(method="filter_date_start")
    date_end = filters.CharFilter(method="filter_date_end")

    class Meta:
        model = TransactionLog
        fields = [
            "reservation_id",
            "transaction_type",
            "transaction_source",
            "transaction_status",
        ]

    def filter_date_start(self, queryset, name, value):
        if not (value or "").strip():
            return queryset
        dt = parse_datetime(value.strip())
        if dt is not None:
            return queryset.filter(creation_date__gte=dt)
        d = parse_date(value.strip())
        if d is not None:
            return queryset.filter(creation_date__date__gte=d)
        return queryset

    def filter_date_end(self, queryset, name, value):
        if not (value or "").strip():
            return queryset
        dt = parse_datetime(value.strip())
        if dt is not None:
            return queryset.filter(creation_date__lte=dt)
        d = parse_date(value.strip())
        if d is not None:
            return queryset.filter(creation_date__date__lte=d)
        return queryset
