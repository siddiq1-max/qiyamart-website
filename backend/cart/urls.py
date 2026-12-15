from django.urls import path
from .views import CartSummaryView, UpdateCartItemView

urlpatterns = [
    path('', CartSummaryView.as_view(), name='cart-summary'),
    path('update/', UpdateCartItemView.as_view(), name='cart-update'),
]