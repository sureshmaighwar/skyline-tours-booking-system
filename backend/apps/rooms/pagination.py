"""
Pagination for rooms app - 12 per page; page-number and cursor-based.
"""
from rest_framework.pagination import PageNumberPagination, CursorPagination


class RoomPagination(PageNumberPagination):
    page_size = 12
    page_size_query_param = "page_size"
    max_page_size = 100


class RoomCursorPagination(CursorPagination):
    """Cursor-based pagination for rooms; stable ordering by id."""
    page_size = 12
    page_size_query_param = "page_size"
    max_page_size = 100
    ordering = "id"
