from channels.layers import get_channel_layer
from asgiref.sync import async_to_sync
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import permissions, status, views
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.db import models, transaction
from django.db.models import Q

from .models import DeliveryAgent, DeliveryAssignment
from .serializers import DeliveryAgentSerializer, DeliveryAssignmentSerializer
from orders.models import Order
from orders.serializers import OrderSerializer
from accounts.serializers import AddressSerializer



class DeliveryRegisterView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        user = request.user
        data = request.data

        required_fields = [
            'full_name',
            'phone_number',
            'driving_license_number',
            'vehicle_type',
            'vehicle_number'
        ]

        for field in required_fields:
            if not data.get(field):
                return Response(
                    {'detail': f'Field "{field.replace("_", " ").title()}" is required.'},
                    status=status.HTTP_400_BAD_REQUEST
                )

        agent, created = DeliveryAgent.objects.get_or_create(
            user=user,
            defaults={
                'full_name': data.get('full_name', ''),
                'phone_number': data.get('phone_number', ''),
                'emergency_contact': data.get('emergency_contact', ''),
                'city': data.get('city', 'Kozhikode'),
                'driving_license_number': data.get('driving_license_number', ''),
                'vehicle_type': data.get('vehicle_type', 'BIKE').upper(),
                'vehicle_number': data.get('vehicle_number', ''),
                'is_available': False,
                'is_approved': False
            }
        )

        if not created:
            agent.full_name = data.get('full_name', agent.full_name)
            agent.phone_number = data.get('phone_number', agent.phone_number)
            agent.emergency_contact = data.get('emergency_contact', agent.emergency_contact)
            agent.city = data.get('city', agent.city)
            agent.driving_license_number = data.get(
                'driving_license_number',
                agent.driving_license_number
            )
            agent.vehicle_type = data.get(
                'vehicle_type',
                agent.vehicle_type
            ).upper()
            agent.vehicle_number = data.get(
                'vehicle_number',
                agent.vehicle_number
            )
            agent.save()

        return Response({
            'message': 'Successfully registered as Delivery Partner',
            'agent': DeliveryAgentSerializer(agent).data
        }, status=status.HTTP_200_OK)


class DeliveryProfileView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        try:
            agent = DeliveryAgent.objects.get(user=request.user)

            return Response(
                DeliveryAgentSerializer(agent).data,
                status=status.HTTP_200_OK
            )

        except DeliveryAgent.DoesNotExist:
            return Response(
                {'detail': 'Delivery agent profile not found.'},
                status=status.HTTP_404_NOT_FOUND
            )

    def post(self, request):
        """
        Native background-location upload endpoint.
        Accepts GPS coordinates only and only while this agent has an
        OUT_FOR_DELIVERY assignment. Existing PATCH behavior is unchanged.
        """
        try:
            agent = DeliveryAgent.objects.get(user=request.user)
        except DeliveryAgent.DoesNotExist:
            return Response(
                {'detail': 'Delivery agent profile not found.'},
                status=status.HTTP_404_NOT_FOUND
            )

        if not DeliveryAssignment.objects.filter(
            agent=agent,
            order__status='OUT_FOR_DELIVERY'
        ).exists():
            return Response(
                {'detail': 'No active out-for-delivery order. GPS upload stopped.'},
                status=status.HTTP_403_FORBIDDEN
            )

        try:
            # Capgo native uploads send latitude/longitude; existing clients
            # may send current_lat/current_lng. Support both formats.
            latitude = float(
                request.data.get('current_lat', request.data.get('latitude'))
            )
            longitude = float(
                request.data.get('current_lng', request.data.get('longitude'))
            )

            if not (-90 <= latitude <= 90):
                raise ValueError('Invalid latitude')
            if not (-180 <= longitude <= 180):
                raise ValueError('Invalid longitude')
        except (TypeError, ValueError):
            return Response(
                {'detail': 'Valid latitude and longitude coordinates are required.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        agent.current_lat = latitude
        agent.current_lng = longitude
        agent.save(update_fields=['current_lat', 'current_lng'])

        assignments = DeliveryAssignment.objects.filter(
            agent=agent,
            order__status='OUT_FOR_DELIVERY'
        ).select_related('order')

        channel_layer = get_channel_layer()
        if channel_layer:
            for assignment in assignments:
                eta = '-- mins'
                if assignment.estimated_delivery_time:
                    remaining = (
                        assignment.estimated_delivery_time - timezone.now()
                    ).total_seconds()
                    eta = f"{max(0, int((remaining + 59) // 60))} mins"

                async_to_sync(channel_layer.group_send)(
                    f'order_track_{assignment.order_id}',
                    {
                        'type': 'delivery_location_update',
                        'status': assignment.order.status,
                        'latitude': latitude,
                        'longitude': longitude,
                        'eta': eta,
                    }
                )

        return Response(
            {'detail': 'Background GPS location received.'},
            status=status.HTTP_200_OK
        )

    def patch(self, request):
        try:
            agent = DeliveryAgent.objects.get(user=request.user)

            if 'is_available' in request.data:
                agent.is_available = request.data['is_available']

            if 'vehicle_type' in request.data:
                agent.vehicle_type = request.data['vehicle_type']

            location_updated = (
                'current_lat' in request.data
                and 'current_lng' in request.data
            )

            if location_updated:
                try:
                    latitude = float(request.data['current_lat'])
                    longitude = float(request.data['current_lng'])

                    if not (-90 <= latitude <= 90):
                        raise ValueError("Invalid latitude")

                    if not (-180 <= longitude <= 180):
                        raise ValueError("Invalid longitude")

                    agent.current_lat = latitude
                    agent.current_lng = longitude

                except (TypeError, ValueError):
                    return Response(
                        {'detail': 'Invalid GPS coordinates.'},
                        status=status.HTTP_400_BAD_REQUEST
                    )

            agent.save()

            # Broadcast GPS coordinates to this agent's active orders.
            if location_updated:
                assignments = DeliveryAssignment.objects.filter(
                    agent=agent,
                    order__status='OUT_FOR_DELIVERY'
                ).select_related('order')

                channel_layer = get_channel_layer()

                if channel_layer:
                    for assignment in assignments:
                        eta = '-- mins'

                        if assignment.estimated_delivery_time:
                            remaining = (
                                assignment.estimated_delivery_time
                                - timezone.now()
                            ).total_seconds()

                            eta = (
                                f"{max(0, int((remaining + 59) // 60))} mins"
                            )

                        async_to_sync(channel_layer.group_send)(
                            f'order_track_{assignment.order_id}',
                            {
                                'type': 'delivery_location_update',
                                'status': assignment.order.status,
                                'latitude': float(agent.current_lat),
                                'longitude': float(agent.current_lng),
                                'eta': eta,
                            }
                        )

            return Response(
                DeliveryAgentSerializer(agent).data,
                status=status.HTTP_200_OK
            )

        except DeliveryAgent.DoesNotExist:
            return Response(
                {'detail': 'Delivery agent profile not found.'},
                status=status.HTTP_404_NOT_FOUND
            )


class DeliveryOrderListView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        # Retrieve the current delivery agent profile safely
        try:
            agent = getattr(request.user, 'delivery_profile', None) or DeliveryAgent.objects.get(user=request.user)
        except (AttributeError, DeliveryAgent.DoesNotExist):
            return Response({'detail': 'Delivery profile not found.'}, status=status.HTTP_404_NOT_FOUND)

        all_orders = Order.objects.prefetch_related('items__product').select_related(
            'user', 'shipping_address', 'delivery_details__agent'
        )

        # 1. Available orders: CONFIRMED and NOT yet assigned to any agent
        available = all_orders.filter(
            status='CONFIRMED',
            delivery_details__agent__isnull=True
        )

        # 2. My Active orders: PACKING or OUT_FOR_DELIVERY assigned ONLY to THIS agent
        my_active = all_orders.filter(
            status__in=['PACKING', 'OUT_FOR_DELIVERY'],
            delivery_details__agent=agent
        )

        # 3. My Completed orders: DELIVERED by THIS agent
        my_completed = all_orders.filter(
            status='DELIVERED',
            delivery_details__agent=agent
        )

        # 4. My Cancelled orders: CANCELLED while assigned to THIS agent
        my_cancelled = all_orders.filter(
            status='CANCELLED',
            delivery_details__agent=agent
        ).order_by('-created_at')

        def serialize(qs):
            return [
                {
                    'id': str(o.id),
                    'status': o.status,
                    'total': str(o.total),
                    'delivery_address': o.delivery_address,
                    'delivery_slot': o.delivery_slot or 'Instant (10-15 mins)',
                    'slot_delivery_charge': str(o.slot_delivery_charge or '0.00'),
                    'address_detail': AddressSerializer(o.shipping_address).data if hasattr(o, 'shipping_address') and o.shipping_address else None,
                    'customer_name': (
                        f"{o.user.first_name} {o.user.last_name}".strip() or o.user.username
                        if o.user else 'Customer'
                    ),
                    'phone_number': getattr(o.user, 'phone_number', '') or getattr(o.user, 'phone', ''),
                    'created_at': o.created_at.isoformat(),
                    'delivery_details': {
                        'agent': {
                            'id': o.delivery_details.agent.id,
                            'full_name': o.delivery_details.agent.full_name,
                            'phone_number': o.delivery_details.agent.phone_number,
                            'vehicle_type': o.delivery_details.agent.vehicle_type,
                            'vehicle_number': o.delivery_details.agent.vehicle_number,
                            'emergency_contact': o.delivery_details.agent.emergency_contact,
                            'current_lat': o.delivery_details.agent.current_lat,
                            'current_lng': o.delivery_details.agent.current_lng,
                        } if hasattr(o, 'delivery_details') and o.delivery_details and o.delivery_details.agent else None
                    },
                    'items': [
                        {
                            'id': str(item.id),
                            'product_name': item.product.name if item.product else 'Product',
                            'quantity': item.quantity,
                            'price_at_purchase': str(item.price_at_purchase),
                            'variant_weight': item.variant_weight,
                            'image': request.build_absolute_uri(item.product.image.url) if item.product and item.product.image else None,
                        }
                        for item in o.items.all()
                    ]
                }
                for o in qs
            ]

        return Response({
            'available_orders': serialize(available),
            'my_active_orders': serialize(my_active),
            'my_completed_orders': serialize(my_completed),
            'my_cancelled_orders': serialize(my_cancelled),
        })

class ClaimDeliveryOrderView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, order_id):
        try:
            agent = DeliveryAgent.objects.get(user=request.user)
        except DeliveryAgent.DoesNotExist:
            return Response({'detail': 'Not registered as a delivery partner.'}, status=status.HTTP_403_FORBIDDEN)

        try:
            order = Order.objects.get(id=order_id)
        except Order.DoesNotExist:
            return Response({'detail': 'Order not found.'}, status=status.HTTP_404_NOT_FOUND)

        assignment, _ = DeliveryAssignment.objects.get_or_create(order=order)
        assignment.agent = agent
        assignment.pickup_time = timezone.now()
        assignment.save()

        order.status = 'OUT_FOR_DELIVERY'
        order.save()

        return Response({
            'message': f'Order #{str(order.id)[:8]} claimed for delivery!',
            'order': OrderSerializer(order).data
        }, status=status.HTTP_200_OK)


class UpdateDeliveryStatusView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, order_id):
        try:
            agent = DeliveryAgent.objects.get(user=request.user)
        except DeliveryAgent.DoesNotExist:
            return Response({'detail': 'Not registered as a delivery partner.'}, status=status.HTTP_403_FORBIDDEN)

        try:
            order = Order.objects.get(id=order_id)
        except Order.DoesNotExist:
            return Response({'detail': 'Order not found.'}, status=status.HTTP_404_NOT_FOUND)

        new_status = request.data.get('status', 'DELIVERED').upper()
        if new_status not in ['OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED']:
            return Response({'detail': 'Invalid delivery status.'}, status=status.HTTP_400_BAD_REQUEST)

        order.status = new_status
        order.save()

        if hasattr(order, 'delivery_details') and order.delivery_details:
            assignment = order.delivery_details
            if new_status == 'DELIVERED':
                assignment.actual_delivery_time = timezone.now()
                assignment.save()

        return Response({
            'message': f'Order status updated to {new_status}',
            'order': OrderSerializer(order).data
        }, status=status.HTTP_200_OK)


class ClaimOrderView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        with transaction.atomic():
            order = get_object_or_404(Order, pk=pk, status='CONFIRMED')
            
            delivery_profile = getattr(request.user, 'delivery_profile', None) or DeliveryAgent.objects.filter(user=request.user).first()
            if not delivery_profile:
                return Response(
                    {'detail': 'You do not have an active delivery profile.'}, 
                    status=status.HTTP_400_BAD_REQUEST
                )

            # Assign delivery agent
            assignment, created = DeliveryAssignment.objects.get_or_create(
                order=order,
                defaults={'agent': delivery_profile}
            )
            assignment.agent = delivery_profile
            assignment.pickup_time = timezone.now()
            assignment.save()

            # Set status to PACKING
            order.status = 'PACKING'
            order.save(update_fields=['status'])

            return Response({
                'detail': 'Order claimed successfully. Status updated to PACKING.',
                'status': order.status
            }, status=status.HTTP_200_OK)


class OutForDeliveryView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        # 1. Ensure order is in PACKING state
        order = get_object_or_404(Order, pk=pk, status='PACKING')
        
        # 2. Update status to OUT_FOR_DELIVERY
        order.status = 'OUT_FOR_DELIVERY'
        order.save(update_fields=['status'])

        return Response({
            'detail': 'Package collected! Order is now Out for Delivery.',
            'status': order.status
        }, status=status.HTTP_200_OK)


class VerifyOtpAndDeliverView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        # Status MUST be OUT_FOR_DELIVERY before verifying OTP
        order = get_object_or_404(Order, pk=pk, status='OUT_FOR_DELIVERY')
        entered_otp = request.data.get('otp')

        if not entered_otp or str(order.delivery_otp) != str(entered_otp).strip():
            return Response({'detail': 'Invalid OTP provided.'}, status=status.HTTP_400_BAD_REQUEST)

        order.status = 'DELIVERED'
        order.save()
        return Response({'detail': 'OTP verified! Status changed to DELIVERED.'}, status=status.HTTP_200_OK)


# ─────────────────────────────────────────────────────────────────────────────
# Admin: list all delivery agent applications
# GET /delivery/admin/applicants/
# ─────────────────────────────────────────────────────────────────────────────

class AdminDeliveryApplicantsView(APIView):
    permission_classes = [permissions.IsAdminUser]

    def get(self, request):
        agents = DeliveryAgent.objects.select_related('user').order_by('-user__date_joined')
        return Response(DeliveryAgentSerializer(agents, many=True).data)


# ─────────────────────────────────────────────────────────────────────────────
# Admin: approve or reject a delivery agent application
# POST /delivery/admin/applicants/<agent_id>/approve/
# Body: { "action": "APPROVE" | "REJECT", "reason": "optional" }
# ─────────────────────────────────────────────────────────────────────────────

class AdminApproveDeliveryAgentView(APIView):
    permission_classes = [permissions.IsAdminUser]

    def post(self, request, agent_id):
        try:
            agent = DeliveryAgent.objects.select_related('user').get(id=agent_id)
        except DeliveryAgent.DoesNotExist:
            return Response({'detail': 'Agent not found.'}, status=status.HTTP_404_NOT_FOUND)

        action = request.data.get('action', '').upper()

        if action == 'APPROVE':
            agent.is_approved = True
            agent.rejection_reason = ''
            from django.utils import timezone as tz
            agent.approved_at = tz.now()
            agent.is_available = True
            agent.save(update_fields=['is_approved', 'rejection_reason', 'approved_at', 'is_available'])
            # Grant DELIVERY role now that admin approved
            agent.user.role = 'DELIVERY'
            agent.user.save(update_fields=['role'])
            return Response({'detail': f'{agent.full_name} approved as delivery partner.'})

        elif action == 'REJECT':
            reason = request.data.get('reason', 'Application rejected by admin.')
            agent.is_approved = False
            agent.rejection_reason = reason
            agent.is_available = False
            agent.save(update_fields=['is_approved', 'rejection_reason', 'is_available'])
            # Revert role to CUSTOMER
            agent.user.role = 'CUSTOMER'
            agent.user.save(update_fields=['role'])
            return Response({'detail': f'{agent.full_name} application rejected.'})

        return Response(
            {'detail': 'Invalid action. Use APPROVE or REJECT.'},
            status=status.HTTP_400_BAD_REQUEST
        )
