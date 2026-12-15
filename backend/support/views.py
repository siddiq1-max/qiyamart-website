from rest_framework import status, permissions, generics
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from django.shortcuts import get_object_or_404
from django.utils import timezone
from datetime import timedelta

from .models import SupportTicket, TicketMessage, TicketAttachment
from .serializers import SupportTicketSerializer, TicketMessageSerializer
from .services import process_admin_refund, trigger_bot_reply
from notifications.services import notify_user


class CustomerTicketListCreateView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request):
        """List customer's own support tickets."""
        tickets = SupportTicket.objects.filter(customer=request.user).prefetch_related('attachments', 'messages')
        serializer = SupportTicketSerializer(tickets, many=True, context={'request': request})
        return Response(serializer.data, status=status.HTTP_200_OK)

    def post(self, request):
        """Raise a new ticket."""
        serializer = SupportTicketSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        ticket = serializer.save()
        return Response(SupportTicketSerializer(ticket, context={'request': request}).data, status=status.HTTP_201_CREATED)


class CustomerTicketDetailView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        """Get details & chat log of a ticket."""
        ticket = get_object_or_404(
            SupportTicket.objects.prefetch_related('attachments', 'messages__attachments'),
            id=pk,
            customer=request.user
        )
        serializer = SupportTicketSerializer(ticket, context={'request': request})
        return Response(serializer.data, status=status.HTTP_200_OK)


class SendTicketMessageView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request, pk):
        """Send chat message in ticket and auto-reply if sent by customer."""
        ticket = get_object_or_404(SupportTicket, id=pk)

        # Restrict to ticket customer or admin staff
        if not request.user.is_staff and ticket.customer != request.user:
            return Response({'detail': 'Not authorized.'}, status=status.HTTP_403_FORBIDDEN)

        message_text = request.data.get('message', '').strip()
        if not message_text and not request.FILES:
            return Response({'detail': 'Message content or attachment is required.'}, status=status.HTTP_400_BAD_REQUEST)

        # 🛡️ Deduplication Protection: Prevent identical messages within 4 seconds (double-click prevention)
        recent_duplicate = TicketMessage.objects.filter(
            ticket=ticket,
            sender=request.user,
            message=message_text,
            created_at__gte=timezone.now() - timedelta(seconds=4)
        ).order_by('-created_at').first()

        if recent_duplicate:
            # If files were provided, verify attachment counts match
            num_incoming_files = sum(len(request.FILES.getlist(k)) for k in request.FILES)
            if recent_duplicate.attachments.count() == num_incoming_files:
                return Response(TicketMessageSerializer(recent_duplicate, context={'request': request}).data, status=status.HTTP_200_OK)

        # 1. Create the user's message
        msg = TicketMessage.objects.create(
            ticket=ticket,
            sender=request.user,
            message=message_text,
            is_internal_note=request.data.get('is_internal_note', False) if request.user.is_staff else False
        )

        # 2. Upload attachments if present
        for key in request.FILES:
            for file in request.FILES.getlist(key):
                TicketAttachment.objects.create(ticket=ticket, message=msg, image=file)

        # 3. Status updates & Automatic Bot Reply logic
        if request.user.is_staff:
            ticket.status = 'WAITING_CUSTOMER'
            notify_user(
                user=ticket.customer,
                title="Support Ticket Updated",
                message=f"New reply from Support on Ticket #{ticket.ticket_number}.",
                notification_type="SYSTEM",
                order=ticket.order
            )
        else:
            ticket.status = 'IN_PROGRESS'
            # 🤖 Trigger automated bot response if message came from the customer
            if message_text:
                trigger_bot_reply(ticket, message_text)

        ticket.save(update_fields=['status'])

        return Response(TicketMessageSerializer(msg, context={'request': request}).data, status=status.HTTP_201_CREATED)

# ─────────────────────────────────────────────────────────────────────────────
# Admin APIs
# ─────────────────────────────────────────────────────────────────────────────

class AdminTicketListView(generics.ListAPIView):
    permission_classes = [permissions.IsAdminUser]
    serializer_class = SupportTicketSerializer

    def get_queryset(self):
        status_filter = self.request.query_params.get('status')
        qs = SupportTicket.objects.select_related('customer', 'order', 'product').prefetch_related('attachments')
        if status_filter:
            qs = qs.filter(status=status_filter.upper())
        return qs.order_by('-created_at')


class AdminTicketDetailUpdateView(APIView):
    permission_classes = [permissions.IsAdminUser]

    def get(self, request, pk):
        ticket = get_object_or_404(SupportTicket.objects.prefetch_related('attachments', 'messages__attachments'), id=pk)
        return Response(SupportTicketSerializer(ticket, context={'request': request}).data, status=status.HTTP_200_OK)

    def patch(self, request, pk):
        """Update ticket status, priority, or execute instant refund."""
        ticket = get_object_or_404(SupportTicket, id=pk)

        # Refund Execution
        if 'refund_amount' in request.data:
            try:
                process_admin_refund(ticket, request.data['refund_amount'], request.user)
            except Exception as e:
                return Response({'detail': str(e)}, status=status.HTTP_400_BAD_REQUEST)

        if 'status' in request.data:
            ticket.status = request.data['status']
        if 'priority' in request.data:
            ticket.priority = request.data['priority']

        ticket.save()
        return Response(SupportTicketSerializer(ticket, context={'request': request}).data, status=status.HTTP_200_OK)
