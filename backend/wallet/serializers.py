from rest_framework import serializers
from decimal import Decimal

from .models import Wallet, WalletTransaction

class WalletTransactionSerializer(serializers.ModelSerializer):
    type = serializers.CharField(source='transaction_type', read_only=True)

    class Meta:
        model = WalletTransaction
        fields = ['id', 'amount', 'type', 'description', 'order', 'status', 'created_at']

class WalletSerializer(serializers.ModelSerializer):
    transactions = WalletTransactionSerializer(many=True, read_only=True)

    class Meta:
        model = Wallet
        fields = ['id', 'balance', 'locked_balance', 'is_active', 'transactions']

class AdminWalletCreditSerializer(serializers.Serializer):
    user_id = serializers.IntegerField(required=True)
    amount = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal('0.01'))
    transaction_type = serializers.ChoiceField(choices=['CASHBACK', 'REFUND', 'ADMIN_CREDIT', 'TOPUP'])
    description = serializers.CharField(max_length=255, required=False, default="Admin Credit")
    order_id = serializers.UUIDField(required=False, allow_null=True)