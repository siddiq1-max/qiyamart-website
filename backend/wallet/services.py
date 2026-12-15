from django.db import transaction
from decimal import Decimal
from .models import Wallet, WalletTransaction

def process_wallet_credit(user, amount, transaction_type, description, order=None):
    """
    Handles credits to the wallet (Cashback, Refund, Admin Credit, Add Money).
    """
    amount_decimal = Decimal(str(amount))
    if amount_decimal <= 0:
        raise ValueError("Amount must be greater than 0.")

    with transaction.atomic():
        wallet, _ = Wallet.objects.select_for_update().get_or_create(user=user)
        wallet.balance += amount_decimal
        wallet.save()

        tx = WalletTransaction.objects.create(
            wallet=wallet,
            order=order,
            amount=amount_decimal,
            transaction_type=transaction_type,
            description=description,
            status='SUCCESS'
        )

        # Dispatch wallet notification
        from notifications.services import notify_user
        if transaction_type == 'REFUND':
            notify_user(
                user,
                'Refund Processed',
                f'₹{amount_decimal:.2f} was credited to your wallet for Order #{str(order.id)[:8] if order else "N/A"}.',
                'REFUND',
                order=order,
                amount=amount_decimal,
                balance=wallet.balance,
            )
        else:
            notify_user(
                user,
                'Wallet Credited',
                f'₹{amount_decimal:.2f} has been credited to your Qiyam Mart wallet.',
                'WALLET',
                order=order,
                amount=amount_decimal,
                balance=wallet.balance,
            )

        return wallet, tx

def pay_via_wallet(user, amount, order):
    """
    Deducts balance from customer's wallet for order checkout.
    """
    amount_decimal = Decimal(str(amount))
    if amount_decimal <= 0:
        raise ValueError("Amount must be greater than 0.")

    with transaction.atomic():
        wallet, _ = Wallet.objects.select_for_update().get_or_create(user=user)
        
        if wallet.balance < amount_decimal:
            raise ValueError("Insufficient wallet balance.")

        wallet.balance -= amount_decimal
        wallet.save()

        tx = WalletTransaction.objects.create(
            wallet=wallet,
            order=order,
            amount=amount_decimal,
            transaction_type='DEBIT',
            description=f"Order Payment #{str(order.id)[:8]}",
            status='SUCCESS'
        )
        return wallet, tx