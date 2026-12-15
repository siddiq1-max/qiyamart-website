# discounts/views.py
from rest_framework import generics, permissions
from .models import Coupon
from .serializers import CouponSerializer

class CouponListCreateView(generics.ListCreateAPIView):
    queryset = Coupon.objects.all().order_by('-created_at')
    serializer_class = CouponSerializer
    permission_classes = [permissions.IsAdminUser]
    
    def get_permissions(self):
        # Allow any authenticated user to GET (list coupons)
        if self.request.method == 'GET':
            return [permissions.IsAuthenticated()]
        # Require admin permissions to POST/create coupons
        return [permissions.IsAdminUser()]

class CouponDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = Coupon.objects.all()
    serializer_class = CouponSerializer
    permission_classes = [permissions.IsAdminUser]