"""
Pagination for rooms app - 12 per page; page-number and cursor-based.
"""
from rest_framework.pagination import CursorPagination, PageNumberPagination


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


class RoomReviewsPagination(PageNumberPagination):
    """Paginated public reviews for a single room."""
    page_size = 10
    page_size_query_param = "page_size"
    max_page_size = 50
