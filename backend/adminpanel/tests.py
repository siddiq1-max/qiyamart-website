from django.contrib.auth import get_user_model
from rest_framework.test import APIClient, APITestCase

from products.models import Category, Product
from products.tests import make_main, make_sub, make_product
from .models import Banner, StoreSetting

User = get_user_model()
URL = '/api/v1/adminpanel/banners/'


class BannerApiTests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_user(username='9000000001', phone_number='9000000001', is_staff=True, role='ADMIN')
        self.customer = User.objects.create_user(username='9000000002', phone_number='9000000002')
        self.dairy = make_main('Dairy')
        self.milk = make_sub(self.dairy, 'Milk')
        self.product = make_product(self.dairy, 'Full Cream Milk', subcategory=self.milk)

    def admin_client(self):
        c = APIClient()
        c.force_authenticate(self.admin)
        return c

    def customer_client(self):
        c = APIClient()
        c.force_authenticate(self.customer)
        return c

    def make(self, **kw):
        defaults = dict(title='Banner', link_type='NONE')
        defaults.update(kw)
        return Banner.objects.create(**defaults)

    # ---- public read -----------------------------------------------------------------------
    def test_customers_only_see_active_banners_in_display_order(self):
        self.make(title='Second', display_order=2)
        self.make(title='First', display_order=1)
        self.make(title='Hidden', display_order=0, is_active=False)
        res = self.client.get(URL)
        self.assertEqual(res.status_code, 200)
        self.assertEqual([b['title'] for b in res.data], ['First', 'Second'])
        self.assertEqual([b['title'] for b in self.admin_client().get(URL).data], ['Hidden', 'First', 'Second'])

    def test_buttons_resolve_to_the_right_destination(self):
        self.make(title='A', link_type='CATEGORY', category=self.dairy, button_text='Shop dairy', display_order=1)
        self.make(title='B', link_type='CATEGORY', category=self.milk, display_order=2)
        self.make(title='C', link_type='PRODUCT', product=self.product, display_order=3)
        self.make(title='D', link_type='PAGE', link_value='/wallet', display_order=4)
        self.make(title='E', link_type='URL', link_value='https://example.com/offer', display_order=5)
        self.make(title='F', link_type='NONE', display_order=6)
        rows = {b['title']: b for b in self.client.get(URL).data}
        self.assertEqual(rows['A']['link'], '/shop?category=dairy')
        self.assertEqual(rows['A']['button_text'], 'Shop dairy')
        self.assertEqual(rows['B']['link'], f'/shop?category=dairy&subcategory={self.milk.slug}')
        self.assertEqual(rows['C']['link'], f'/product/{self.product.slug}')
        self.assertEqual((rows['D']['link'], rows['D']['link_external']), ('/wallet', False))
        self.assertEqual((rows['E']['link'], rows['E']['link_external']), ('https://example.com/offer', True))
        self.assertIsNone(rows['F']['link'])

    def test_button_disappears_when_its_target_is_inactive_or_deleted(self):
        self.make(title='A', link_type='CATEGORY', category=self.milk, display_order=1)
        self.make(title='C', link_type='PRODUCT', product=self.product, display_order=2)
        self.milk.is_active = False
        self.milk.save()
        self.product.is_active = False
        self.product.save()
        rows = {b['title']: b for b in self.client.get(URL).data}
        self.assertIsNone(rows['A']['link'])
        self.assertIsNone(rows['C']['link'])
        # deleting the target keeps the banner (button just disappears)
        banner = self.make(title='Gone', link_type='CATEGORY', category=self.dairy, display_order=3)
        empty = make_main('Empty')
        banner.category = empty
        banner.save()
        empty.delete()
        banner.refresh_from_db()
        self.assertIsNone(banner.category_id)
        self.assertTrue(Banner.objects.filter(pk=banner.pk).exists())

    # ---- permissions -----------------------------------------------------------------------
    def test_only_admin_can_write(self):
        payload = {'title': 'New', 'link_type': 'NONE'}
        self.assertIn(self.client.post(URL, payload, format='json').status_code, (401, 403))
        self.assertEqual(self.customer_client().post(URL, payload, format='json').status_code, 403)
        banner = self.make()
        self.assertEqual(self.customer_client().patch(f'{URL}{banner.id}/', {'title': 'x'}, format='json').status_code, 403)
        self.assertEqual(self.customer_client().delete(f'{URL}{banner.id}/').status_code, 403)
        self.assertEqual(self.admin_client().post(URL, payload, format='json').status_code, 201)

    # ---- validation ------------------------------------------------------------------------
    def test_each_link_type_requires_its_destination(self):
        admin = self.admin_client()
        base = {'title': 'T', 'button_text': 'Go'}
        r = admin.post(URL, dict(base, link_type='CATEGORY'), format='json')
        self.assertEqual(r.status_code, 400)
        self.assertIn('category', r.data)
        r = admin.post(URL, dict(base, link_type='PRODUCT'), format='json')
        self.assertIn('product', r.data)
        for bad in ('wallet', '//evil.com', '/a b', ''):
            r = admin.post(URL, dict(base, link_type='PAGE', link_value=bad), format='json')
            self.assertEqual(r.status_code, 400, bad)
        for bad in ('javascript:alert(1)', 'ftp://x.test', 'example.com', ''):
            r = admin.post(URL, dict(base, link_type='URL', link_value=bad), format='json')
            self.assertEqual(r.status_code, 400, bad)
        self.assertEqual(admin.post(URL, {'title': '   '}, format='json').status_code, 400)

    def test_defaults_and_cleanup(self):
        admin = self.admin_client()
        r = admin.post(URL, {'title': 'Sale', 'link_type': 'CATEGORY', 'category': str(self.dairy.id)}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['button_text'], 'Shop now')                 # default text when a button exists
        # switching the type clears the old destination and the button text
        r = admin.patch(f"{URL}{r.data['id']}/", {'link_type': 'NONE'}, format='json')
        self.assertEqual((r.data['category'], r.data['button_text'], r.data['link']), (None, '', None))

    def test_image_from_long_link_and_removal(self):
        admin = self.admin_client()
        url = 'https://cdn.example.com/banner.jpg?' + 'z' * 800
        r = admin.post(URL, {'title': 'Img', 'image_url': url}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['image'], url)
        self.assertEqual(self.client.get(URL).data[0]['image'], url)
        bad = admin.post(URL, {'title': 'Bad', 'image_url': 'javascript:alert(1)'}, format='json')
        self.assertEqual(bad.status_code, 400)
        self.assertIn('image_url', bad.data)
        cleared = admin.patch(f"{URL}{r.data['id']}/", {'image': None}, format='json')
        self.assertIsNone(cleared.data['image'])

    def test_reorder_activate_and_delete(self):
        a, b = self.make(title='A', display_order=1), self.make(title='B', display_order=2)
        admin = self.admin_client()
        admin.patch(f'{URL}{a.id}/', {'display_order': 3}, format='json')
        admin.patch(f'{URL}{b.id}/', {'is_active': False}, format='json')
        self.assertEqual([x['title'] for x in self.client.get(URL).data], ['A'])
        self.assertEqual(admin.delete(f'{URL}{b.id}/').status_code, 204)
        self.assertFalse(Banner.objects.filter(pk=b.pk).exists())

    def test_list_query_count_is_constant(self):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        self.make(link_type='CATEGORY', category=self.milk)

        def count():
            with CaptureQueriesContext(connection) as ctx:
                self.client.get(URL)
            return len(ctx)

        before = count()
        for i in range(8):
            self.make(title=f'B{i}', link_type='CATEGORY', category=self.milk, display_order=i + 5)
            self.make(title=f'P{i}', link_type='PRODUCT', product=self.product, display_order=i + 20)
        self.assertEqual(count(), before)


class HeroSeedMigrationTests(APITestCase):
    def test_seed_function_turns_existing_hero_settings_into_a_banner(self):
        from importlib import import_module
        from django.apps import apps as django_apps
        seed = import_module('adminpanel.migrations.0004_seed_banner_from_hero').seed_banner
        Banner.objects.all().delete()
        StoreSetting.objects.all().delete()
        seed(django_apps, None)                                    # no settings row -> nothing created
        self.assertEqual(Banner.objects.count(), 0)

        StoreSetting.objects.create(pk=1, hero_banner_title='Big Sale', hero_banner_subtitle='Everything fresh',
                                    hero_banner_image='https://cdn.example.com/hero.jpg')
        seed(django_apps, None)
        banner = Banner.objects.get()
        self.assertEqual((banner.title, banner.subtitle, banner.image.name), ('Big Sale', 'Everything fresh', 'https://cdn.example.com/hero.jpg'))
        seed(django_apps, None)                                    # running again never duplicates
        self.assertEqual(Banner.objects.count(), 1)