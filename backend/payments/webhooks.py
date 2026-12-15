"""PayU callback/reconciliation helpers.

PayU Hosted Checkout redirects to the callback endpoints exposed by payments.urls.
The callback implementation verifies the transaction with PayU before fulfilling an
order or crediting the wallet. This module is retained for backwards compatibility.
"""

from .views import PayUCallbackView

__all__ = ['PayUCallbackView']
