from django.urls import path
from .views import WalletDetailView, AdminWalletCreditView, AdminWalletTransactionsListView
from payments.views import CashfreeWalletTopUpInitiateView

urlpatterns = [
    path('', WalletDetailView.as_view(), name='wallet-detail'),
    # Online wallet top-up powered by Cashfree
    path('topup/init/', CashfreeWalletTopUpInitiateView.as_view(), name='wallet-topup-init'),
    path('admin/credit/', AdminWalletCreditView.as_view(), name='admin-wallet-credit'),
    path('admin/transactions/', AdminWalletTransactionsListView.as_view(), name='admin-wallet-transactions'),
]
