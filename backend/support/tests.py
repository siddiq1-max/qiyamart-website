import io
from PIL import Image
from unittest.mock import patch
from decimal import Decimal
from django.core.files.storage import FileSystemStorage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from .models import SupportTicket, TicketMessage, TicketAttachment
from .serializers import SupportTicketSerializer

User = get_user_model()


class SupportTicketAttachmentTests(APITestCase):
    def setUp(self):
        self.customer = User.objects.create_user(
            username='ticketcustomer',
            phone_number='9876543210',
            email='customer@example.com',
            password='Password123!'
        )
        self.admin = User.objects.create_superuser(
            username='adminuser',
            phone_number='9876543211',
            email='admin@example.com',
            password='AdminPassword123!'
        )

        customer_token = RefreshToken.for_user(self.customer).access_token
        self.customer_auth_header = f"Bearer {customer_token}"

        admin_token = RefreshToken.for_user(self.admin).access_token
        self.admin_auth_header = f"Bearer {admin_token}"

    def _create_test_image(self, name='proof.png', color='red'):
        img_io = io.BytesIO()
        Image.new('RGB', (20, 20), color=color).save(img_io, format='PNG')
        img_io.seek(0)
        return SimpleUploadedFile(name, img_io.read(), content_type='image/png')

    def test_customer_raise_ticket_with_images_and_admin_view(self):
        """Test customer raises a ticket with proof images and admin can view them."""
        with patch('support.models.TicketAttachment.image.field.storage', FileSystemStorage()):
            img1 = self._create_test_image('proof1.png', 'red')
            img2 = self._create_test_image('proof2.png', 'green')

            # 1. Customer creates ticket with images
            response = self.client.post(
                reverse('customer-tickets'),
                {
                    'title': 'Received Damaged Products',
                    'issue_type': 'DAMAGED_PRODUCT',
                    'desired_resolution': 'REFUND',
                    'description': 'Product arrived cracked and leaking.',
                    'uploaded_images': [img1, img2],
                },
                format='multipart',
                HTTP_AUTHORIZATION=self.customer_auth_header
            )

            self.assertEqual(response.status_code, status.HTTP_201_CREATED)
            ticket_id = response.data['id']
            ticket = SupportTicket.objects.get(id=ticket_id)

            # Verify attachments were created in the database
            attachments = TicketAttachment.objects.filter(ticket=ticket)
            self.assertEqual(attachments.count(), 2)

            # Verify initial customer message was created and has the attachments linked
            customer_msg = ticket.messages.filter(sender=self.customer, is_bot=False).first()
            self.assertIsNotNone(customer_msg)
            self.assertEqual(customer_msg.attachments.count(), 2)

            # Verify response data includes attachments
            self.assertEqual(len(response.data['attachments']), 2)
            for att in response.data['attachments']:
                self.assertTrue(att['image'].startswith('http://') or att['image'].startswith('https://'))

            # Verify customer ticket detail returns message with attachments
            detail_resp = self.client.get(
                reverse('customer-ticket-detail', kwargs={'pk': ticket_id}),
                HTTP_AUTHORIZATION=self.customer_auth_header
            )
            self.assertEqual(detail_resp.status_code, status.HTTP_200_OK)
            self.assertEqual(len(detail_resp.data['messages'][0]['attachments']), 2)

            # 2. Admin fetches the ticket details
            admin_resp = self.client.get(
                reverse('admin-ticket-detail', kwargs={'pk': ticket_id}),
                HTTP_AUTHORIZATION=self.admin_auth_header
            )
            self.assertEqual(admin_resp.status_code, status.HTTP_200_OK)
            self.assertEqual(len(admin_resp.data['attachments']), 2)
            self.assertEqual(len(admin_resp.data['messages'][0]['attachments']), 2)

            # 3. Admin fetches ticket list and verifies attachment presence
            list_resp = self.client.get(
                reverse('admin-ticket-list'),
                HTTP_AUTHORIZATION=self.admin_auth_header
            )
            self.assertEqual(list_resp.status_code, status.HTTP_200_OK)
            results = list_resp.data if isinstance(list_resp.data, list) else list_resp.data.get('results', [])
            matching = [t for t in results if str(t['id']) == str(ticket_id)]
            self.assertEqual(len(matching), 1)
            self.assertEqual(len(matching[0]['attachments']), 2)

    def test_message_with_attachment(self):
        """Test sending message with image attachment."""
        with patch('support.models.TicketAttachment.image.field.storage', FileSystemStorage()):
            ticket = SupportTicket.objects.create(
                customer=self.customer,
                title='Question regarding order',
                issue_type='OTHER'
            )

            msg_img = self._create_test_image('msg_proof.png', 'blue')
            response = self.client.post(
                reverse('ticket-message-send', kwargs={'pk': ticket.id}),
                {
                    'message': 'Here is another proof photo',
                    'uploaded_images': msg_img
                },
                format='multipart',
                HTTP_AUTHORIZATION=self.customer_auth_header
            )

            self.assertEqual(response.status_code, status.HTTP_201_CREATED)
            self.assertEqual(len(response.data['attachments']), 1)
