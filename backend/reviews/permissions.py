from rest_framework import permissions
from orders.models import Order, OrderItem
from .models import Review


class CanReviewProductPermission(permissions.BasePermission):
    """
    Ensures user has purchased the product in an order with status 'DELIVERED'
    and has not already submitted a review for it.
    """
    message = "You can only review products from delivered orders that you haven't reviewed yet."

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False

        if request.method == 'POST':
            product_id = request.data.get('product')
            if not product_id:
                return True  # Let serializer handle required validation

            # 1. Check if user already submitted a review
            if Review.objects.filter(user=request.user, product_id=product_id).exists():
                self.message = "You have already reviewed this product."
                return False

            # 2. Check if user has a DELIVERED order containing this product
            has_delivered_purchase = OrderItem.objects.filter(
                order__user=request.user,
                order__status='DELIVERED',
                product_id=product_id
            ).exists()

            if not has_delivered_purchase:
                self.message = "Only customers with a delivered purchase for this product can write a review."
                return False

        return True