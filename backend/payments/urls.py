from django.urls import path
from .views import (
    CashfreeOrderInitiateView,
    CashfreeWalletTopUpInitiateView,
    CashfreeReturnView,
    CashfreeWebhookView,
    PayUOrderInitiateView,
    PayUWalletTopUpInitiateView,
    PayUCallbackView,
)

urlpatterns = [
    # Cashfree Payments (Primary)
    path('cashfree/order/initiate/', CashfreeOrderInitiateView.as_view(), name='cashfree-order-initiate'),
    path('cashfree/wallet/initiate/', CashfreeWalletTopUpInitiateView.as_view(), name='cashfree-wallet-initiate'),
    path('cashfree/return/', CashfreeReturnView.as_view(), name='cashfree-return'),
    path('cashfree/webhook/', CashfreeWebhookView.as_view(), name='cashfree-webhook'),

    # Generic aliases
    path('order/initiate/', CashfreeOrderInitiateView.as_view(), name='payment-order-initiate'),
    path('wallet/initiate/', CashfreeWalletTopUpInitiateView.as_view(), name='payment-wallet-initiate'),
    path('return/', CashfreeReturnView.as_view(), name='payment-return'),
    path('webhook/', CashfreeWebhookView.as_view(), name='payment-webhook'),

    # Legacy PayU compatibility
    path('payu/order/initiate/', PayUOrderInitiateView.as_view(), name='payu-order-initiate'),
    path('payu/wallet/initiate/', PayUWalletTopUpInitiateView.as_view(), name='payu-wallet-initiate'),
    path('payu/c/<str:outcome>/', PayUCallbackView.as_view(), name='payu-callback'),
]
