from rest_framework import status, permissions, generics
from rest_framework.views import APIView
from rest_framework.response import Response
from django.shortcuts import get_object_or_404
from django.db.models import Q

from .models import Review, ReviewImage, ReviewLike
from .serializers import ReviewSerializer, CreateReviewSerializer
from .permissions import CanReviewProductPermission
from notifications.services import notify_admins, notify_user


# ─────────────────────────────────────────────────────────────────────────────
# Customer: Add, List Approved Reviews, My Reviews, Helpful Toggle
# ─────────────────────────────────────────────────────────────────────────────

class ProductReviewListCreateView(APIView):
    def get_permissions(self):
        if self.request.method == 'POST':
            return [permissions.IsAuthenticated(), CanReviewProductPermission()]
        return [permissions.AllowAny()]

    def get(self, request, product_slug):
        """List approved non-deleted reviews for a given product."""
        reviews = Review.objects.filter(
            product__slug=product_slug,
            is_approved=True,
            is_deleted=False
        ).select_related('user', 'product').prefetch_related('images', 'likes')

        # Optional Sorting: newest, oldest, highest_rating, lowest_rating, most_helpful
        sort_by = request.query_params.get('sort', 'newest')
        if sort_by == 'oldest':
            reviews = reviews.order_by('created_at')
        elif sort_by == 'highest_rating':
            reviews = reviews.order_by('-rating', '-created_at')
        elif sort_by == 'lowest_rating':
            reviews = reviews.order_by('rating', '-created_at')
        elif sort_by == 'most_helpful':
            from django.db.models import Count
            reviews = reviews.annotate(num_likes=Count('likes')).order_by('-num_likes', '-created_at')
        else:
            reviews = reviews.order_by('-created_at')

        serializer = ReviewSerializer(reviews, many=True, context={'request': request})
        return Response(serializer.data, status=status.HTTP_200_OK)

    def post(self, request, product_slug=None):
        """Submit a new review (pending admin approval)."""
        serializer = CreateReviewSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        review = serializer.save()

        # Notify Admins about new pending review
        notify_admins(
            title="New Product Review Pending",
            message=f"A new {review.rating}★ review for {review.product.name} is waiting approval.",
            notification_type="SYSTEM"
        )

        return Response(
            {
                'detail': 'Your review has been submitted and is pending admin approval.',
                'review': ReviewSerializer(review, context={'request': request}).data
            },
            status=status.HTTP_201_CREATED
        )


class MyReviewsListView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        """Get all reviews submitted by current customer."""
        reviews = Review.objects.filter(
            user=request.user,
            is_deleted=False
        ).select_related('product').prefetch_related('images', 'likes').order_by('-created_at')

        serializer = ReviewSerializer(reviews, many=True, context={'request': request})
        return Response(serializer.data, status=status.HTTP_200_OK)


class ReviewDetailView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def patch(self, request, pk):
        """Edit customer's own review."""
        review = get_object_or_404(Review, id=pk, user=request.user, is_deleted=False)
        review.title = request.data.get('title', review.title)
        review.comment = request.data.get('comment', review.comment)
        if 'rating' in request.data:
            review.rating = request.data['rating']
        review.is_approved = False  # Require re-approval after edits
        review.save()

        return Response({
            'detail': 'Review updated successfully. Pending admin re-approval.',
            'review': ReviewSerializer(review, context={'request': request}).data
        }, status=status.HTTP_200_OK)

    def delete(self, request, pk):
        """Delete customer's own review."""
        review = get_object_or_404(Review, id=pk, user=request.user)
        review.is_deleted = True
        review.save(update_fields=['is_deleted'])
        return Response({'detail': 'Review deleted successfully.'}, status=status.HTTP_200_OK)


class ToggleReviewHelpfulView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        """Vote or unvote review as helpful."""
        review = get_object_or_404(Review, id=pk, is_approved=True, is_deleted=False)
        like, created = ReviewLike.objects.get_or_create(review=review, user=request.user)

        if not created:
            like.delete()
            return Response({'detail': 'Helpful vote removed.', 'helpful_count': review.likes.count(), 'is_helpful_by_me': False})

        return Response({'detail': 'Marked as helpful.', 'helpful_count': review.likes.count(), 'is_helpful_by_me': True})


# ─────────────────────────────────────────────────────────────────────────────
# Admin APIs: Moderate, Approve, Reject, Delete Reviews
# ─────────────────────────────────────────────────────────────────────────────

class AdminReviewListView(APIView):
    permission_classes = [permissions.IsAdminUser]

    def get(self, request):
        """List reviews filtered by status (pending, approved, rejected, deleted)."""
        status_filter = request.query_params.get('status', 'pending').lower()

        qs = Review.objects.select_related('user', 'product').prefetch_related('images')

        if status_filter == 'pending':
            qs = qs.filter(is_approved=False, is_deleted=False)
        elif status_filter == 'approved':
            qs = qs.filter(is_approved=True, is_deleted=False)
        elif status_filter == 'deleted':
            qs = qs.filter(is_deleted=True)
        else:
            qs = qs.all()

        serializer = ReviewSerializer(qs.order_by('-created_at'), many=True, context={'request': request})
        return Response(serializer.data, status=status.HTTP_200_OK)


class AdminReviewModerateView(APIView):
    permission_classes = [permissions.IsAdminUser]

    def patch(self, request, pk):
        """Approve or Reject review."""
        review = get_object_or_404(Review, id=pk)
        action = request.data.get('action', '').upper()

        if action == 'APPROVE':
            review.is_approved = True
            review.is_deleted = False
            review.save(update_fields=['is_approved', 'is_deleted'])

            # Notify Customer
            notify_user(
                user=review.user,
                title="Review Approved! 🎉",
                message=f"Your review for '{review.product.name}' is now live on Qiyam Mart.",
                notification_type="SYSTEM"
            )
            return Response({'detail': 'Review approved successfully.'})

        elif action == 'REJECT':
            review.is_approved = False
            review.save(update_fields=['is_approved'])
            return Response({'detail': 'Review rejected.'})

        return Response({'detail': 'Invalid action. Use APPROVE or REJECT.'}, status=status.HTTP_400_BAD_REQUEST)

    def delete(self, request, pk):
        """Permanently or soft-delete review by admin."""
        review = get_object_or_404(Review, id=pk)
        review.is_deleted = True
        review.save(update_fields=['is_deleted'])
        return Response({'detail': 'Review deleted by admin.'}, status=status.HTTP_200_OK)