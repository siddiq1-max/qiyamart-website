from django.urls import path
from .views import (
    ProductReviewListCreateView,
    MyReviewsListView,
    ReviewDetailView,
    ToggleReviewHelpfulView,
    AdminReviewListView,
    AdminReviewModerateView,
)

urlpatterns = [
    # Customer endpoints
    path('products/<slug:product_slug>/', ProductReviewListCreateView.as_view(), name='product-reviews'),
    path('my/', MyReviewsListView.as_view(), name='my-reviews'),
    path('<uuid:pk>/', ReviewDetailView.as_view(), name='review-detail'),
    path('<uuid:pk>/helpful/', ToggleReviewHelpfulView.as_view(), name='review-helpful'),

    # Admin endpoints
    path('admin/', AdminReviewListView.as_view(), name='admin-reviews-list'),
    path('admin/<uuid:pk>/', AdminReviewModerateView.as_view(), name='admin-review-moderate'),
]