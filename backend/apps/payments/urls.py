"""
Payments / transactions URL configuration — mount at /api/transactions/
"""
from django.urls import path, include
from rest_framework.routers import DefaultRouter

from .views import (
    PaymentViewSet,
    PaymentWebhookView,
    TransactionLogViewSet,
    TransactionTypeViewSet,
    TransactionSourceViewSet,
    create_payment,
)

router = DefaultRouter()
router.register(r"logs", TransactionLogViewSet, basename="transactionlog")
router.register(r"types", TransactionTypeViewSet, basename="transactiontype")
router.register(r"sources", TransactionSourceViewSet, basename="transactionsource")
router.register(r"payments", PaymentViewSet, basename="payment")

urlpatterns = [
    path("create/", create_payment, name="create_payment"),
    path("", include(router.urls)),
    path("webhook/", PaymentWebhookView.as_view(), name="webhook"),
]
