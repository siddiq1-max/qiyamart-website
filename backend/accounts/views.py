from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import permissions, generics, status, viewsets
from rest_framework.permissions import IsAdminUser, IsAuthenticated
from rest_framework_simplejwt.tokens import RefreshToken
from django.db.models import Sum, Count

from .serializers import OTPSerializer, OTPVerifySerializer, UserSerializer, AddressSerializer
from .services import request_otp, verify_otp
from django.contrib.auth import get_user_model
from orders.models import Order
from products.models import Product
from .models import Address
from notifications.services import notify_admins


User = get_user_model()

class RegisterView(APIView):
    def post(self, request):
        name = request.data.get('name')
        phone_number = request.data.get('phone')
        password = request.data.get('password')

        if not phone_number or not password:
            return Response({"detail": "Phone number and password are required."}, status=status.HTTP_400_BAD_REQUEST)

        if User.objects.filter(phone_number=phone_number).exists():
            return Response({"detail": "An account with this phone number already exists."}, status=status.HTTP_400_BAD_REQUEST)

        user = User.objects.create_user(
            username=phone_number,
            phone_number=phone_number,
            password=password,
            first_name=name or ''
        )

        return Response({"detail": "Registration successful. Please verify your phone number or login."}, status=status.HTTP_201_CREATED)


class SendOTPView(APIView):
    """
    Sends a fresh login OTP while enforcing the 60s cooldown, 5/hr request limit and lockouts.
    """
    def post(self, request):
        serializer = OTPSerializer(data=request.data)
        if serializer.is_valid():
            ok, payload, http_status = request_otp(serializer.validated_data['phone_number'])
            return Response(payload, status=http_status)

        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class VerifyOTPView(APIView):
    """
    Verifies the OTP (stored in the database, shared by every server process) and tracks failed
    attempts / account lockouts. Only wrong codes count as failed attempts.
    """
    def post(self, request):
        serializer = OTPVerifySerializer(data=request.data)
        if serializer.is_valid():
            phone = serializer.validated_data['phone_number']
            name = (request.data.get('name') or '').strip()

            ok, payload, http_status = verify_otp(phone, serializer.validated_data['otp'])
            if not ok:
                return Response(payload, status=http_status)

            user, created = User.objects.get_or_create(
                phone_number=phone,
                defaults={
                    'username': phone,
                    'first_name': name,
                    'is_verified': True
                }
            )

            if not created:
                if name and not user.first_name:
                    user.first_name = name
                user.is_verified = True
                user.save()

            if user.is_staff or user.is_superuser:
                user.role = 'ADMIN'
                user.save()

            if created:
                notify_admins(
                    'New Customer Registration',
                    f'{user.first_name or user.phone_number} created a customer account.',
                    'SYSTEM',
                    customer=user,
                )

            refresh = RefreshToken.for_user(user)

            return Response({
                'refresh': str(refresh),
                'access': str(refresh.access_token),
                'user': UserSerializer(user).data,
                'is_new_user': created,
                'is_active': True
            }, status=status.HTTP_200_OK)

        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class AdminDashboardStatsView(APIView):
    permission_classes = [IsAdminUser]

    def get(self, request):
        total_sales = Order.objects.filter(status='DELIVERED').aggregate(Sum('total'))['total__sum'] or 0
        online_sales = Order.objects.filter(status='DELIVERED', order_type='ONLINE').aggregate(Sum('total'))['total__sum'] or 0
        offline_sales = Order.objects.filter(status='DELIVERED', order_type='OFFLINE').aggregate(Sum('total'))['total__sum'] or 0
        total_orders = Order.objects.count()
        total_products = Product.objects.count()
        total_customers = User.objects.filter(is_staff=False).count()

        recent_orders_qs = Order.objects.select_related('user', 'shipping_address').order_by('-created_at')[:10]
        recent_orders = []
        for ord in recent_orders_qs:
            cust_name = ord.offline_customer_name if ord.order_type == 'OFFLINE' else (
                f"{ord.user.first_name} {ord.user.last_name}".strip() if ord.user and (ord.user.first_name or ord.user.last_name) else (ord.user.username if ord.user else "Customer")
            )
            cust_phone = ord.offline_customer_phone if ord.order_type == 'OFFLINE' else (
                getattr(ord.user, 'phone_number', '') or getattr(ord.user, 'phone', '') or ''
            )
            recent_orders.append({
                'id': str(ord.id),
                'order_type': ord.order_type,
                'customer_name': cust_name or ('Walk-in Customer' if ord.order_type == 'OFFLINE' else 'Customer'),
                'phone_number': cust_phone,
                'user__username': ord.user.username if ord.user else '',
                'total': float(ord.total or 0),
                'status': ord.status,
                'delivery_slot': ord.delivery_slot or '',
                'payment_method': ord.payment_method,
                'is_paid': ord.is_paid,
                'created_at': ord.created_at.isoformat() if ord.created_at else None,
            })
        low_stock_products = Product.objects.filter(stock__lte=10, is_active=True).values('id', 'name', 'stock', 'price')

        return Response({
            'total_sales': total_sales,
            'online_sales': online_sales,
            'offline_sales': offline_sales,
            'total_orders': total_orders,
            'total_products': total_products,
            'total_customers': total_customers,
            'recent_orders': list(recent_orders),
            'low_stock_products': list(low_stock_products)
        })

        
class AdminCustomerListView(generics.ListAPIView):
    queryset = User.objects.filter(is_staff=False).order_by('-date_joined')
    serializer_class = UserSerializer
    permission_classes = [permissions.IsAdminUser]

    
class AdminCustomerDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = User.objects.all()
    serializer_class = UserSerializer
    permission_classes = [permissions.IsAdminUser]

    
class AddressViewSet(viewsets.ModelViewSet):
    serializer_class = AddressSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return Address.objects.filter(user=self.request.user).order_by('-created_at')

    def perform_create(self, serializer):
        if serializer.validated_data.get('is_default', False):
            Address.objects.filter(user=self.request.user, is_default=True).update(is_default=False)
        serializer.save(user=self.request.user)


class UserProfileView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        serializer = UserSerializer(request.user)
        return Response(serializer.data, status=status.HTTP_200_OK)

    def patch(self, request):
        serializer = UserSerializer(request.user, data=request.data, partial=True)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data, status=status.HTTP_200_OK)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)