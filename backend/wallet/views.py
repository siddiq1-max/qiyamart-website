from django.contrib.auth import get_user_model
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated, IsAdminUser

from .models import Wallet, WalletTransaction
from .serializers import WalletSerializer, WalletTransactionSerializer, AdminWalletCreditSerializer
from .services import process_wallet_credit

User = get_user_model()


class WalletDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        wallet, _ = Wallet.objects.get_or_create(user=request.user)
        serializer = WalletSerializer(wallet)
        return Response(serializer.data)


class AdminWalletCreditView(APIView):
    permission_classes = [IsAdminUser]

    def post(self, request):
        serializer = AdminWalletCreditSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        data = serializer.validated_data
        try:
            target_user = User.objects.get(id=data['user_id'])
        except User.DoesNotExist:
            return Response({'detail': 'User not found.'}, status=status.HTTP_404_NOT_FOUND)

        wallet, tx = process_wallet_credit(
            user=target_user,
            amount=data['amount'],
            transaction_type=data['transaction_type'],
            description=data.get('description', 'Admin Credit'),
            order=data.get('order_id')
        )

        return Response({
            'message': f"Successfully credited ₹{data['amount']} to {target_user.username}'s wallet.",
            'new_balance': wallet.balance,
            'transaction_id': tx.id
        }, status=status.HTTP_200_OK)


class AdminWalletTransactionsListView(APIView):
    permission_classes = [IsAdminUser]

    def get(self, request):
        transactions = WalletTransaction.objects.all().select_related('wallet__user')
        serializer = WalletTransactionSerializer(transactions, many=True)
        return Response(serializer.data)
