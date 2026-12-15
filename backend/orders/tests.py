from decimal import Decimal
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework import status

from accounts.models import User
from products.models import Product, Category, calculate_unit_multiplier
from orders.models import Order, OrderItem


class OfflineOrderAndAnalyticsTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin = User.objects.create_superuser(
            phone_number='+919999999991',
            password='adminpassword123'
        )
        self.regular_user = User.objects.create_user(
            phone_number='+919999999992',
            password='userpassword123'
        )
        self.category = Category.objects.create(name='Groceries', slug='groceries-test')

        # Product with stock = 0 to test out-of-stock billing
        self.prod_zero_stock = Product.objects.create(
            name='Basmati Rice Loose',
            slug='basmati-rice-loose',
            price=Decimal('60.00'),
            stock=Decimal('0.00'),
            stock_unit='kg',
            weight='1kg',
            category=self.category,
        )

        # Product with positive stock and variants
        self.prod_oil = Product.objects.create(
            name='Sunflower Oil',
            slug='sunflower-oil',
            price=Decimal('150.00'),
            stock=Decimal('10.00'),
            stock_unit='L',
            weight='1L',
            category=self.category,
        )

        # Product sold by pcs
        self.prod_biscuit = Product.objects.create(
            name='Biscuit Pack',
            slug='biscuit-pack',
            price=Decimal('20.00'),
            stock=Decimal('50.00'),
            stock_unit='pcs',
            weight='1 pc',
            category=self.category,
        )

    def test_unit_multiplier_calculation(self):
        # 100g on a kg product -> 0.1
        self.assertAlmostEqual(calculate_unit_multiplier('100g', 'kg'), 0.1)
        # 500g on a kg product -> 0.5
        self.assertAlmostEqual(calculate_unit_multiplier('500g', 'kg'), 0.5)
        # 500ml on a L product -> 0.5
        self.assertAlmostEqual(calculate_unit_multiplier('500ml', 'L'), 0.5)
        # 5 pcs on pcs product -> 5.0
        self.assertAlmostEqual(calculate_unit_multiplier('5 pcs', 'pcs'), 5.0)

    def test_admin_can_bill_out_of_stock_product(self):
        """
        Verify that out-of-stock product can be billed and stock counts down into negative.
        """
        self.client.force_authenticate(user=self.admin)
        payload = {
            'customer_name': 'Offline Walk-in',
            'customer_phone': '9847111222',
            'payment_method': 'CASH',
            'discount_amount': 2.00,
            'items': [
                {
                    'product_id': str(self.prod_zero_stock.id),
                    'variant_weight': '100g',
                    'quantity': 2,
                    'price': 6.00,
                    'unit_multiplier': 0.1,
                }
            ]
        }

        response = self.client.post('/api/v1/orders/admin/offline-create/', payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['order_type'], 'OFFLINE')
        self.assertEqual(response.data['customer_name'], 'Offline Walk-in')
        self.assertEqual(response.data['status'], 'DELIVERED')
        self.assertTrue(response.data['is_paid'])
        # Subtotal: 6.00 * 2 = 12.00, Discount: 2.00 -> Total: 10.00
        self.assertEqual(Decimal(str(response.data['total'])), Decimal('10.00'))

        # Stock check: started at 0, sold 2 x 0.1kg = 0.2kg -> new stock = -0.2kg
        self.prod_zero_stock.refresh_from_db()
        self.assertEqual(self.prod_zero_stock.stock, Decimal('-0.20'))

    def test_admin_offline_billing_volume_and_pcs_countdown(self):
        """
        Verify stock countdown for liquid (500ml) and pieces (5 pcs).
        """
        self.client.force_authenticate(user=self.admin)
        payload = {
            'customer_name': 'Counter Customer',
            'customer_phone': '',
            'payment_method': 'UPI',
            'items': [
                {
                    'product_id': str(self.prod_oil.id),
                    'variant_weight': '500ml',
                    'quantity': 1,
                    'price': 75.00,
                    'unit_multiplier': 0.5,
                },
                {
                    'product_id': str(self.prod_biscuit.id),
                    'variant_weight': '5 pcs',
                    'quantity': 1,
                    'price': 100.00,
                    'unit_multiplier': 5.0,
                }
            ]
        }

        response = self.client.post('/api/v1/orders/admin/offline-create/', payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

        self.prod_oil.refresh_from_db()
        # Started at 10.00, sold 1 x 0.5L -> remaining 9.50L
        self.assertEqual(self.prod_oil.stock, Decimal('9.50'))

        self.prod_biscuit.refresh_from_db()
        # Started at 50.00, sold 1 x 5.0 pcs -> remaining 45.00 pcs
        self.assertEqual(self.prod_biscuit.stock, Decimal('45.00'))

    def test_non_admin_cannot_create_offline_bill(self):
        self.client.force_authenticate(user=self.regular_user)
        payload = {
            'customer_name': 'Hacker',
            'items': [{'product_id': str(self.prod_biscuit.id), 'quantity': 1, 'price': 20.00}]
        }
        response = self.client.post('/api/v1/orders/admin/offline-create/', payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_admin_order_list_channel_filtering(self):
        """
        Verify that admin order list filters by order_type (ONLINE vs OFFLINE).
        """
        # Create an online order
        online_order = Order.objects.create(
            order_type='ONLINE',
            user=self.regular_user,
            status='DELIVERED',
            subtotal=Decimal('100.00'),
            total=Decimal('100.00'),
            delivery_address='Online Customer Home',
            delivery_slot='10-15 mins',
        )

        # Create an offline order
        offline_order = Order.objects.create(
            order_type='OFFLINE',
            user=self.admin,
            offline_customer_name='Counter Buyer',
            status='DELIVERED',
            subtotal=Decimal('50.00'),
            total=Decimal('50.00'),
            delivery_address='Offline Store Counter',
            delivery_slot='Walk-in',
        )

        self.client.force_authenticate(user=self.admin)

        # 1. Channel OFFLINE
        res_offline = self.client.get('/api/v1/orders/admin/?order_type=OFFLINE')
        list_offline = res_offline.data if isinstance(res_offline.data, list) else res_offline.data.get('results', [])
        ids_offline = [str(o['id']) for o in list_offline]
        self.assertIn(str(offline_order.id), ids_offline)
        self.assertNotIn(str(online_order.id), ids_offline)

        # 2. Channel ONLINE
        res_online = self.client.get('/api/v1/orders/admin/?order_type=ONLINE')
        list_online = res_online.data if isinstance(res_online.data, list) else res_online.data.get('results', [])
        ids_online = [str(o['id']) for o in list_online]
        self.assertIn(str(online_order.id), ids_online)
        self.assertNotIn(str(offline_order.id), ids_online)

    def test_analytics_channel_sorting(self):
        """
        Verify analytics endpoint sorts offline, online, and all sales.
        """
        Order.objects.create(
            order_type='ONLINE',
            user=self.regular_user,
            status='DELIVERED',
            subtotal=Decimal('200.00'),
            total=Decimal('200.00'),
            delivery_address='House 1',
            delivery_slot='10-15 mins',
        )

        Order.objects.create(
            order_type='OFFLINE',
            user=self.admin,
            offline_customer_name='Store Customer',
            status='DELIVERED',
            subtotal=Decimal('80.00'),
            total=Decimal('80.00'),
            delivery_address='Store',
            delivery_slot='Counter',
        )

        self.client.force_authenticate(user=self.admin)

        # ALL
        res_all = self.client.get('/api/v1/adminpanel/analytics/?period=monthly&channel=ALL')
        self.assertEqual(res_all.status_code, status.HTTP_200_OK)
        self.assertEqual(res_all.data['total_revenue'], 280.00)
        self.assertEqual(res_all.data['channel_breakdown']['online_sales'], 200.00)
        self.assertEqual(res_all.data['channel_breakdown']['offline_sales'], 80.00)

        # ONLINE
        res_on = self.client.get('/api/v1/adminpanel/analytics/?period=monthly&channel=ONLINE')
        self.assertEqual(res_on.status_code, status.HTTP_200_OK)
        self.assertEqual(res_on.data['total_revenue'], 200.00)

        # OFFLINE
        res_off = self.client.get('/api/v1/adminpanel/analytics/?period=monthly&channel=OFFLINE')
        self.assertEqual(res_off.status_code, status.HTTP_200_OK)
        self.assertEqual(res_off.data['total_revenue'], 80.00)

    def test_offline_billing_gst_calculation(self):
        """
        Verify that products with GST rate calculate GST, CGST, SGST, and total correctly.
        """
        prod_gst = Product.objects.create(
            name='Packaged Rice Gst 12',
            slug='packaged-rice-gst-12',
            price=Decimal('100.00'),
            stock=Decimal('50.00'),
            stock_unit='kg',
            gst_rate=Decimal('12.00'),
            category=self.category,
        )

        self.client.force_authenticate(user=self.admin)
        payload = {
            'customer_name': 'Tax Customer',
            'payment_method': 'CASH',
            'discount_amount': 0.00,
            'items': [
                {
                    'product_id': str(prod_gst.id),
                    'quantity': 1,
                    'price': 100.00,
                    'gst_rate': 12.00,
                    'unit_multiplier': 1.0,
                }
            ]
        }

        res = self.client.post('/api/v1/orders/admin/offline-create/', payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        # Subtotal: 100.00, GST 12%: 12.00 -> Total: 112.00
        self.assertEqual(Decimal(str(res.data['subtotal'])), Decimal('100.00'))
        self.assertEqual(Decimal(str(res.data['tax'])), Decimal('12.00'))
        self.assertEqual(Decimal(str(res.data['cgst_amount'])), Decimal('6.00'))
        self.assertEqual(Decimal(str(res.data['sgst_amount'])), Decimal('6.00'))
        self.assertEqual(Decimal(str(res.data['total'])), Decimal('112.00'))
        # Ensure offline order does not leak admin's phone number when customer phone is blank
        self.assertEqual(res.data.get('phone_number'), '')
        self.assertEqual(res.data.get('offline_customer_phone'), '')
