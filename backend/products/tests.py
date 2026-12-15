import csv
import io
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db.models.deletion import ProtectedError
from django.test import TestCase
from rest_framework.test import APIClient, APITestCase

from .models import Category, Product

User = get_user_model()

HEADER = ('name,description,category,subcategory,sku,price,discount_price,'
          'stock_quantity,unit,image_url,is_active\n')


def make_main(name, **kw):
    return Category.objects.create(name=name, slug=name.lower().replace(' ', '-').replace('&', 'and'), **kw)


def make_sub(parent, name, **kw):
    return Category.objects.create(name=name, slug=f"{parent.slug}-{name.lower().replace(' ', '-')}", parent=parent, **kw)


def make_product(category, name, subcategory=None, **kw):
    defaults = dict(description=name, price=Decimal('100'), stock=10, weight='1 kg')
    defaults.update(kw)
    return Product.objects.create(category=category, subcategory=subcategory, name=name, **defaults)


class CatalogBase(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_user(username='9000000001', phone_number='9000000001', is_staff=True, role='ADMIN')
        self.customer = User.objects.create_user(username='9000000002', phone_number='9000000002')
        self.fruits = make_main('Fruits and Vegetables')
        self.dairy = make_main('Dairy', display_order=2)
        self.fresh_fruits = make_sub(self.fruits, 'Fresh Fruits', display_order=1)
        self.veg = make_sub(self.fruits, 'Fresh Vegetables', display_order=2)
        self.milk = make_sub(self.dairy, 'Milk')

    def as_admin(self):
        client = APIClient()
        client.force_authenticate(self.admin)
        return client

    def as_customer(self):
        client = APIClient()
        client.force_authenticate(self.customer)
        return client


# --------------------------------------------------------------------------- model rules
class CategoryHierarchyModelTests(TestCase):
    def setUp(self):
        self.main = make_main('Snacks')
        self.sub = make_sub(self.main, 'Chips')

    def test_existing_style_category_is_a_main_category(self):
        self.assertIsNone(self.main.parent)
        self.assertFalse(self.main.is_subcategory)
        self.assertTrue(self.sub.is_subcategory)

    def test_category_cannot_be_its_own_parent(self):
        self.main.parent = self.main
        with self.assertRaises(ValidationError):
            self.main.save()

    def test_three_levels_and_cycles_are_rejected(self):
        with self.assertRaises(ValidationError):
            Category.objects.create(name='Salted', slug='salted', parent=self.sub)
        # a main category that already has children cannot be moved under another one
        other = make_main('Other')
        self.main.parent = other
        with self.assertRaises(ValidationError):
            self.main.save()

    def test_product_subcategory_must_belong_to_its_category(self):
        other_main = make_main('Drinks')
        with self.assertRaises(ValidationError):
            make_product(other_main, 'Lays', subcategory=self.sub)

    def test_product_category_must_be_main(self):
        with self.assertRaises(ValidationError):
            make_product(self.sub, 'Lays')

    def test_deleting_category_with_products_is_blocked(self):
        product = make_product(self.main, 'Lays', subcategory=self.sub)
        with self.assertRaises(ProtectedError):
            self.sub.delete()
        with self.assertRaises(ProtectedError):
            self.main.delete()
        self.assertTrue(Product.objects.filter(pk=product.pk).exists())

    def test_blank_sku_is_stored_as_null_so_many_products_can_have_none(self):
        make_product(self.main, 'A', sku='')
        make_product(self.main, 'B', sku='')
        self.assertEqual(Product.objects.filter(sku__isnull=True).count(), 2)


# --------------------------------------------------------------------------- category API
class CategoryApiTests(CatalogBase):
    def test_default_list_returns_active_main_categories_only(self):
        make_main('Hidden', is_active=False)
        res = self.client.get('/api/v1/catalog/categories/')
        self.assertEqual(res.status_code, 200)
        names = [c['name'] for c in res.data]
        self.assertEqual(names, ['Fruits and Vegetables', 'Dairy'])    # ordered by display_order, name

    def test_tree_nests_active_subcategories_in_order(self):
        make_sub(self.fruits, 'Secret', is_active=False)
        res = self.client.get('/api/v1/catalog/categories/?tree=true')
        fruits = next(c for c in res.data if c['name'] == 'Fruits and Vegetables')
        self.assertEqual([s['name'] for s in fruits['subcategories']], ['Fresh Fruits', 'Fresh Vegetables'])

    def test_subcategory_endpoints(self):
        for url in (f'/api/v1/catalog/categories/{self.fruits.id}/subcategories/',
                    f'/api/v1/catalog/categories/{self.fruits.slug}/subcategories/',
                    f'/api/v1/catalog/categories/?parent={self.fruits.slug}'):
            res = self.client.get(url)
            self.assertEqual(res.status_code, 200, url)
            self.assertEqual({c['name'] for c in res.data}, {'Fresh Fruits', 'Fresh Vegetables'}, url)

    def test_inactive_parent_hides_its_subcategories_from_customers(self):
        self.dairy.is_active = False
        self.dairy.save()
        res = self.client.get('/api/v1/catalog/categories/?level=sub')
        self.assertNotIn('Milk', [c['name'] for c in res.data])
        self.assertEqual(self.client.get(f'/api/v1/catalog/categories/{self.dairy.id}/subcategories/').status_code, 404)

    def test_product_counts_are_annotated(self):
        make_product(self.fruits, 'Apple', subcategory=self.fresh_fruits)
        make_product(self.fruits, 'Loose', is_active=False)
        res = self.client.get('/api/v1/catalog/categories/?level=all')
        by_name = {c['name']: c for c in res.data}
        self.assertEqual(by_name['Fruits and Vegetables']['product_count'], 1)
        self.assertEqual(by_name['Fresh Fruits']['product_count'], 1)
        self.assertEqual(by_name['Fruits and Vegetables']['subcategory_count'], 2)

    def test_only_admin_can_create_categories(self):
        payload = {'name': 'Eggs', 'parent': str(self.dairy.id)}
        self.assertIn(self.client.post('/api/v1/catalog/categories/', payload).status_code, (401, 403))
        self.assertEqual(self.as_customer().post('/api/v1/catalog/categories/', payload).status_code, 403)
        res = self.as_admin().post('/api/v1/catalog/categories/', payload, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(res.data['parent'], self.dairy.id)
        self.assertEqual(res.data['slug'], 'eggs')

    def test_admin_cannot_create_invalid_hierarchy(self):
        admin = self.as_admin()
        # parent must be a MAIN category
        res = admin.post('/api/v1/catalog/categories/', {'name': 'X', 'parent': str(self.milk.id)}, format='json')
        self.assertEqual(res.status_code, 400)
        # a main category with children cannot be made a subcategory
        res = admin.patch(f'/api/v1/catalog/categories/{self.fruits.id}/', {'parent': str(self.dairy.id)}, format='json')
        self.assertEqual(res.status_code, 400)
        # self-parent
        res = admin.patch(f'/api/v1/catalog/categories/{self.dairy.id}/', {'parent': str(self.dairy.id)}, format='json')
        self.assertEqual(res.status_code, 400)

    def test_admin_can_reorder_and_deactivate(self):
        res = self.as_admin().patch(f'/api/v1/catalog/categories/{self.veg.id}/',
                                    {'display_order': 0, 'is_active': False}, format='json')
        self.assertEqual(res.status_code, 200)
        self.veg.refresh_from_db()
        self.assertEqual((self.veg.display_order, self.veg.is_active), (0, False))

    def test_delete_blocked_returns_409_and_keeps_products(self):
        product = make_product(self.fruits, 'Apple', subcategory=self.fresh_fruits)
        admin = self.as_admin()
        self.assertEqual(admin.delete(f'/api/v1/catalog/categories/{self.fruits.id}/').status_code, 409)
        self.assertEqual(admin.delete(f'/api/v1/catalog/categories/{self.fresh_fruits.id}/').status_code, 409)
        self.assertTrue(Product.objects.filter(pk=product.pk).exists())
        # an empty subcategory can be deleted
        self.assertEqual(admin.delete(f'/api/v1/catalog/categories/{self.milk.id}/').status_code, 204)


# --------------------------------------------------------------------------- product API
class ProductApiTests(CatalogBase):
    def setUp(self):
        super().setUp()
        self.apple = make_product(self.fruits, 'Apple', subcategory=self.fresh_fruits, sku='APL-1')
        self.banana = make_product(self.fruits, 'Banana', subcategory=self.fresh_fruits)
        self.carrot = make_product(self.fruits, 'Carrot', subcategory=self.veg)
        self.loose = make_product(self.fruits, 'Loose Item')                 # legacy: no subcategory
        self.full_milk = make_product(self.dairy, 'Full Cream Milk', subcategory=self.milk)

    def names(self, url):
        res = self.client.get(url)
        self.assertEqual(res.status_code, 200, res.content)
        return {p['name'] for p in res.data['results']}

    def test_filter_by_main_category_includes_subcategory_products(self):
        self.assertEqual(self.names(f'/api/v1/catalog/products/?category={self.fruits.id}'),
                         {'Apple', 'Banana', 'Carrot', 'Loose Item'})
        self.assertEqual(self.names(f'/api/v1/catalog/products/?category={self.fruits.slug}'),
                         {'Apple', 'Banana', 'Carrot', 'Loose Item'})

    def test_filter_by_subcategory_by_id_and_slug(self):
        self.assertEqual(self.names(f'/api/v1/catalog/products/?subcategory={self.fresh_fruits.id}'), {'Apple', 'Banana'})
        self.assertEqual(self.names(f'/api/v1/catalog/products/?subcategory={self.veg.slug}'), {'Carrot'})

    def test_category_and_subcategory_and_search_combine(self):
        url = f'/api/v1/catalog/products/?category={self.fruits.id}&subcategory={self.fresh_fruits.id}&search=ban'
        self.assertEqual(self.names(url), {'Banana'})

    def test_unknown_or_malformed_ids_return_empty_not_errors(self):
        self.assertEqual(self.names('/api/v1/catalog/products/?subcategory=not-a-real-slug'), set())
        self.assertEqual(self.names('/api/v1/catalog/products/?category=00000000-0000-0000-0000-000000000000'), set())

    def test_search_matches_category_and_sku(self):
        self.assertIn('Full Cream Milk', self.names('/api/v1/catalog/products/?search=Dairy'))
        self.assertEqual(self.names('/api/v1/catalog/products/?search=APL-1'), {'Apple'})

    def test_inactive_products_and_inactive_categories_are_hidden_from_customers(self):
        self.banana.is_active = False
        self.banana.save()
        self.veg.is_active = False
        self.veg.save()
        visible = self.names('/api/v1/catalog/products/')
        self.assertNotIn('Banana', visible)
        self.assertNotIn('Carrot', visible)          # its subcategory is inactive
        self.assertEqual(self.client.get(f'/api/v1/catalog/products/{self.banana.slug}/').status_code, 404)
        # staff still see everything
        res = self.as_admin().get('/api/v1/catalog/products/?limit=100')
        self.assertIn('Banana', {p['name'] for p in res.data['results']})

    def test_out_of_stock_products_stay_visible(self):
        self.apple.stock = 0
        self.apple.save()
        self.assertIn('Apple', self.names('/api/v1/catalog/products/'))

    def test_unassigned_filter_for_admin(self):
        res = self.as_admin().get('/api/v1/catalog/products/?has_subcategory=false')
        self.assertEqual({p['name'] for p in res.data['results']}, {'Loose Item'})

    def test_response_exposes_subcategory_and_keeps_old_fields(self):
        res = self.client.get(f'/api/v1/catalog/products/{self.apple.slug}/')
        self.assertEqual(res.status_code, 200)
        for key in ('price', 'discount_price', 'stock', 'effective_price', 'category_detail', 'images', 'average_rating'):
            self.assertIn(key, res.data)
        self.assertEqual(res.data['subcategory_detail']['name'], 'Fresh Fruits')
        self.assertEqual(res.data['sku'], 'APL-1')

    def test_list_query_count_does_not_grow_with_products(self):
        def count_queries():
            from django.db import connection
            from django.test.utils import CaptureQueriesContext
            with CaptureQueriesContext(connection) as ctx:
                self.client.get('/api/v1/catalog/products/?limit=100')
            return len(ctx)

        before = count_queries()
        for i in range(15):
            make_product(self.fruits, f'Extra {i}', subcategory=self.veg)
        self.assertEqual(count_queries(), before)

    # ---- admin create / update ------------------------------------------------------------------
    def product_payload(self, **over):
        data = {'name': 'Orange', 'description': 'Juicy', 'price': '80', 'stock': 5, 'weight': '1 kg',
                'category': str(self.fruits.id), 'subcategory': str(self.fresh_fruits.id)}
        data.update(over)
        return data

    def test_admin_creates_product_with_subcategory(self):
        res = self.as_admin().post('/api/v1/catalog/products/', self.product_payload(sku='ORG-1'), format='json')
        self.assertEqual(res.status_code, 201, res.data)
        product = Product.objects.get(name='Orange')
        self.assertEqual((product.category_id, product.subcategory_id, product.sku), (self.fruits.id, self.fresh_fruits.id, 'ORG-1'))

    def test_mismatched_subcategory_is_rejected(self):
        res = self.as_admin().post('/api/v1/catalog/products/', self.product_payload(subcategory=str(self.milk.id)), format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('subcategory', res.data)

    def test_main_category_in_subcategory_field_and_subcategory_in_category_field_are_rejected(self):
        admin = self.as_admin()
        self.assertEqual(admin.post('/api/v1/catalog/products/', self.product_payload(subcategory=str(self.fruits.id)), format='json').status_code, 400)
        res = admin.post('/api/v1/catalog/products/', self.product_payload(category=str(self.fresh_fruits.id), subcategory=None), format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('category', res.data)

    def test_subcategory_is_optional(self):
        res = self.as_admin().post('/api/v1/catalog/products/', self.product_payload(subcategory=None), format='json')
        self.assertEqual(res.status_code, 201, res.data)
        self.assertIsNone(Product.objects.get(name='Orange').subcategory_id)

    def test_duplicate_sku_is_rejected_case_insensitively(self):
        res = self.as_admin().post('/api/v1/catalog/products/', self.product_payload(sku='apl-1'), format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('sku', res.data)

    def test_changing_main_category_clears_old_subcategory(self):
        res = self.as_admin().patch(f'/api/v1/catalog/products/{self.apple.slug}/', {'category': str(self.dairy.id)}, format='json')
        self.assertEqual(res.status_code, 200, res.data)
        self.apple.refresh_from_db()
        self.assertEqual(self.apple.category_id, self.dairy.id)
        self.assertIsNone(self.apple.subcategory_id)

    def test_changing_subcategory_within_same_category(self):
        res = self.as_admin().patch(f'/api/v1/catalog/products/{self.apple.slug}/', {'subcategory': str(self.veg.id)}, format='json')
        self.assertEqual(res.status_code, 200, res.data)
        self.apple.refresh_from_db()
        self.assertEqual(self.apple.subcategory_id, self.veg.id)

    def test_multipart_form_like_the_admin_ui_sends(self):
        """The admin product form posts FormData; empty subcategory/sku must mean 'none'."""
        admin = self.as_admin()
        res = admin.post('/api/v1/catalog/products/', {
            'name': 'Orange', 'description': 'Juicy', 'price': '80', 'stock': '5', 'weight': '1 kg',
            'category': str(self.fruits.id), 'subcategory': str(self.fresh_fruits.id), 'sku': 'ORG-9',
        }, format='multipart')
        self.assertEqual(res.status_code, 201, res.data)
        orange = Product.objects.get(name='Orange')
        self.assertEqual((orange.subcategory_id, orange.sku), (self.fresh_fruits.id, 'ORG-9'))

        res = admin.patch(f'/api/v1/catalog/products/{orange.slug}/',
                          {'category': str(self.fruits.id), 'subcategory': '', 'sku': ''}, format='multipart')
        self.assertEqual(res.status_code, 200, res.data)
        orange.refresh_from_db()
        self.assertEqual((orange.subcategory_id, orange.sku), (None, None))

    def test_customers_cannot_create_or_edit_products(self):
        customer = self.as_customer()
        self.assertEqual(customer.post('/api/v1/catalog/products/', self.product_payload(), format='json').status_code, 403)
        self.assertEqual(customer.patch(f'/api/v1/catalog/products/{self.apple.slug}/', {'price': '1'}, format='json').status_code, 403)

    def test_existing_price_discount_and_stock_survive_unrelated_update(self):
        self.apple.discount_price = Decimal('80')
        self.apple.save()
        self.as_admin().patch(f'/api/v1/catalog/products/{self.apple.slug}/', {'subcategory': str(self.fresh_fruits.id)}, format='json')
        self.apple.refresh_from_db()
        self.assertEqual((self.apple.price, self.apple.discount_price, self.apple.stock), (Decimal('100.00'), Decimal('80.00'), 10))

    # ---- bulk assign -------------------------------------------------------------------------------
    def test_bulk_assign_subcategory(self):
        res = self.as_admin().post('/api/v1/catalog/products/bulk-assign/',
                                   {'product_ids': [str(self.loose.id)], 'subcategory': str(self.veg.id)}, format='json')
        self.assertEqual(res.status_code, 200, res.data)
        self.loose.refresh_from_db()
        self.assertEqual((self.loose.category_id, self.loose.subcategory_id), (self.fruits.id, self.veg.id))

    def test_bulk_assign_moves_between_main_categories_and_validates(self):
        admin = self.as_admin()
        res = admin.post('/api/v1/catalog/products/bulk-assign/',
                         {'product_ids': [str(self.loose.id)], 'category': str(self.dairy.id)}, format='json')
        self.assertEqual(res.status_code, 200)
        self.loose.refresh_from_db()
        self.assertEqual((self.loose.category_id, self.loose.subcategory_id), (self.dairy.id, None))
        bad = admin.post('/api/v1/catalog/products/bulk-assign/',
                         {'product_ids': [str(self.loose.id)], 'category': str(self.milk.id)}, format='json')
        self.assertEqual(bad.status_code, 400)
        self.assertEqual(self.as_customer().post('/api/v1/catalog/products/bulk-assign/', {}, format='json').status_code, 403)


class RelatedAndImageTests(CatalogBase):
    def setUp(self):
        super().setUp()
        self.apple = make_product(self.fruits, 'Apple', subcategory=self.fresh_fruits)
        self.banana = make_product(self.fruits, 'Banana', subcategory=self.fresh_fruits)
        self.carrot = make_product(self.fruits, 'Carrot', subcategory=self.veg)
        self.milk_p = make_product(self.dairy, 'Milk', subcategory=self.milk)

    def test_related_products_same_subcategory_first_then_category(self):
        res = self.client.get(f'/api/v1/catalog/products/{self.apple.slug}/related/')
        self.assertEqual(res.status_code, 200)
        names = [p['name'] for p in res.data]
        self.assertEqual(names, ['Banana', 'Carrot'])           # same subcategory first; other category excluded; self excluded

    def test_related_hides_invisible_and_404s_for_hidden_product(self):
        self.banana.is_active = False
        self.banana.save()
        names = [p['name'] for p in self.client.get(f'/api/v1/catalog/products/{self.apple.slug}/related/').data]
        self.assertEqual(names, ['Carrot'])
        self.assertEqual(self.client.get(f'/api/v1/catalog/products/{self.banana.slug}/related/').status_code, 404)

    def test_category_image_can_be_uploaded_and_cleared(self):
        import io, shutil, tempfile
        from PIL import Image
        from django.test import override_settings
        media = tempfile.mkdtemp()
        storages = {'default': {'BACKEND': 'django.core.files.storage.FileSystemStorage'},
                    'staticfiles': {'BACKEND': 'django.contrib.staticfiles.storage.StaticFilesStorage'}}
        buf = io.BytesIO()
        Image.new('RGB', (10, 10), 'green').save(buf, 'PNG')
        try:
            with override_settings(STORAGES=storages, MEDIA_ROOT=media):
                admin = self.as_admin()
                up = SimpleUploadedFile('fruits.png', buf.getvalue(), content_type='image/png')
                res = admin.patch(f'/api/v1/catalog/categories/{self.fruits.id}/', {'icon': up}, format='multipart')
                self.assertEqual(res.status_code, 200, res.data)
                self.assertTrue(res.data['icon'])
                tree = self.client.get('/api/v1/catalog/categories/?tree=true').data
                self.assertTrue(next(c for c in tree if c['slug'] == self.fruits.slug)['icon'])
                # subcategories carry their own image too
                up2 = SimpleUploadedFile('sub.png', buf.getvalue(), content_type='image/png')
                self.assertEqual(admin.patch(f'/api/v1/catalog/categories/{self.veg.id}/', {'icon': up2}, format='multipart').status_code, 200)
                res = admin.patch(f'/api/v1/catalog/categories/{self.fruits.id}/', {'icon': ''}, format='multipart')
                self.assertEqual(res.status_code, 200, res.data)
                self.assertIsNone(res.data['icon'])
        finally:
            shutil.rmtree(media, ignore_errors=True)

    def test_long_product_image_url_is_stored_and_too_long_is_a_readable_400(self):
        admin = self.as_admin()
        base = {'name': 'Orange', 'description': 'x', 'price': '80', 'stock': 5, 'weight': '1 kg', 'category': str(self.fruits.id)}
        long_url = 'https://images.example.com/photo.jpg?' + 'a' * 900            # > 500 chars: used to crash with DataError
        res = admin.post('/api/v1/catalog/products/', dict(base, image_url=long_url), format='json')
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(Product.objects.get(name='Orange').images.get().image.name, long_url)
        too_long = 'https://images.example.com/photo.jpg?' + 'a' * 2100
        res = admin.post('/api/v1/catalog/products/', dict(base, name='Pear', image_url=too_long), format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('too long', str(res.data))
        self.assertFalse(Product.objects.filter(name='Pear').exists())
        res = admin.post('/api/v1/catalog/products/', dict(base, name='Plum', image_url='javascript:alert(1)'), format='json')
        self.assertEqual(res.status_code, 400)

    def test_category_image_from_url(self):
        admin = self.as_admin()
        url = 'https://cdn.example.com/fruits.png?' + 'x' * 700
        res = admin.patch(f'/api/v1/catalog/categories/{self.fruits.id}/', {'icon_url': url}, format='json')
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data['icon'], url)
        tree = self.client.get('/api/v1/catalog/categories/?tree=true').data
        fruits = next(c for c in tree if c['slug'] == self.fruits.slug)
        self.assertEqual(fruits['icon'], url)
        # subcategories can be created with an image link too
        res = admin.post('/api/v1/catalog/categories/', {'name': 'Berries', 'parent': str(self.fruits.id), 'icon_url': 'https://cdn.example.com/b.png'}, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(res.data['icon'], 'https://cdn.example.com/b.png')
        # invalid links are rejected, and the image can be removed again
        bad = admin.patch(f'/api/v1/catalog/categories/{self.fruits.id}/', {'icon_url': 'ftp://x/y.png'}, format='json')
        self.assertEqual(bad.status_code, 400)
        self.assertIn('icon_url', bad.data)
        res = admin.patch(f'/api/v1/catalog/categories/{self.fruits.id}/', {'icon': None}, format='json')
        self.assertIsNone(res.data['icon'])

    def test_storage_failure_returns_readable_400_and_leaves_no_half_product(self):
        from unittest import mock
        payload = {'name': 'Orange', 'description': 'x', 'price': '80', 'stock': 5, 'weight': '1 kg',
                   'category': str(self.fruits.id), 'image_url': 'https://x.test/a.jpg'}
        with mock.patch('products.models.ProductImage.objects.create', side_effect=RuntimeError('cloudinary down')):
            res = self.as_admin().post('/api/v1/catalog/products/', payload, format='json')
        self.assertEqual(res.status_code, 400, res.content)
        self.assertIn('cloudinary down', str(res.data))
        self.assertFalse(Product.objects.filter(name='Orange').exists())


# --------------------------------------------------------------------------- home sections
class HomeCatalogTests(CatalogBase):
    def setUp(self):
        super().setUp()
        for i in range(5):
            make_product(self.fruits, f'Fruit {i}', subcategory=self.fresh_fruits)
        make_product(self.fruits, 'Carrot', subcategory=self.veg)
        make_product(self.fruits, 'Loose Item')
        make_product(self.dairy, 'Milk 1L', subcategory=self.milk)
        make_product(self.fruits, 'Hidden', subcategory=self.veg, is_active=False)

    def test_sections_for_a_category_group_by_subcategory(self):
        res = self.client.get(f'/api/v1/catalog/home/?category={self.fruits.slug}&limit=3')
        self.assertEqual(res.status_code, 200, res.content)
        sections = res.data['sections']
        self.assertEqual([s['name'] for s in sections], ['Fresh Fruits', 'Fresh Vegetables', 'Other items'])
        fruits = sections[0]
        self.assertEqual(len(fruits['products']), 3)       # limited
        self.assertEqual(fruits['total'], 5)                # but total is known -> "View all"
        self.assertEqual([p['name'] for p in sections[1]['products']], ['Carrot'])   # inactive one hidden
        self.assertEqual(res.data['category']['name'], 'Fruits and Vegetables')

    def test_no_product_is_repeated_across_sections(self):
        res = self.client.get(f'/api/v1/catalog/home/?category={self.fruits.id}&limit=40')
        ids = [p['id'] for s in res.data['sections'] for p in s['products']]
        self.assertEqual(len(ids), len(set(ids)))

    def test_empty_subcategories_are_omitted(self):
        make_sub(self.fruits, 'Leafy Vegetables')
        res = self.client.get(f'/api/v1/catalog/home/?category={self.fruits.id}')
        self.assertNotIn('Leafy Vegetables', [s['name'] for s in res.data['sections']])

    def test_overview_has_one_strip_per_main_category(self):
        res = self.client.get('/api/v1/catalog/home/?limit=2')
        self.assertEqual([s['name'] for s in res.data['sections']], ['Fruits and Vegetables', 'Dairy'])
        self.assertEqual(len(res.data['sections'][0]['products']), 2)
        self.assertIsNone(res.data['category'])

    def test_unknown_or_inactive_category_is_404(self):
        self.assertEqual(self.client.get('/api/v1/catalog/home/?category=nope').status_code, 404)
        self.dairy.is_active = False
        self.dairy.save()
        self.assertEqual(self.client.get(f'/api/v1/catalog/home/?category={self.dairy.id}').status_code, 404)

    def test_in_stock_products_come_first(self):
        Product.objects.filter(name='Fruit 4').update(stock=0)
        res = self.client.get(f'/api/v1/catalog/home/?category={self.fruits.id}&limit=40')
        names = [p['name'] for p in res.data['sections'][0]['products']]
        self.assertEqual(names[-1], 'Fruit 4')

    def test_query_count_does_not_grow_with_sections(self):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        def count_queries():
            with CaptureQueriesContext(connection) as ctx:
                self.client.get(f'/api/v1/catalog/home/?category={self.fruits.id}')
            return len(ctx)

        before = count_queries()
        for i in range(6):
            sub = make_sub(self.fruits, f'Extra Sub {i}')
            make_product(self.fruits, f'Extra Product {i}', subcategory=sub)
        self.assertEqual(count_queries(), before)


# --------------------------------------------------------------------------- bulk import
class BulkImportTests(CatalogBase):
    URL = '/api/v1/catalog/products/bulk-import/'

    def upload(self, text, client=None, **fields):
        client = client or self.as_admin()
        data = {'file': SimpleUploadedFile('products.csv', text.encode('utf-8'), content_type='text/csv')}
        data.update({k: str(v).lower() if isinstance(v, bool) else v for k, v in fields.items()})
        return client.post(self.URL, data, format='multipart')

    def test_admin_only(self):
        self.assertIn(self.upload(HEADER, client=APIClient()).status_code, (401, 403))
        self.assertEqual(self.upload(HEADER, client=self.as_customer()).status_code, 403)

    def test_dry_run_validates_everything_and_writes_nothing(self):
        csv_text = HEADER + (
            'Apple,Red apple,Fruits and Vegetables,Fresh Fruits,APL-1,120,99,50,1 kg,https://x.test/a.jpg,true\n'
            'Carrot,,Fruits and Vegetables,Fresh Vegetables,CAR-1,40,,30,500 g,,\n'
        )
        res = self.upload(csv_text)
        self.assertEqual(res.status_code, 200, res.data)
        self.assertTrue(res.data['dry_run'])
        self.assertEqual(res.data['summary']['valid_rows'], 2)
        self.assertEqual(res.data['summary']['to_create'], 2)
        self.assertEqual(res.data['summary']['invalid_rows'], 0)
        self.assertEqual(Product.objects.count(), 0)

    def test_confirm_creates_products_under_the_right_subcategories(self):
        csv_text = HEADER + (
            'Apple,Red apple,Fruits and Vegetables,Fresh Fruits,APL-1,120,99,50,1 kg,https://x.test/a.jpg,true\n'
            'Milk,,Dairy,Milk,MLK-1,60,,30,500 ml,,false\n'
        )
        res = self.upload(csv_text, dry_run=False)
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual((res.data['result']['created'], res.data['result']['updated']), (2, 0))
        apple = Product.objects.get(sku='APL-1')
        self.assertEqual((apple.category_id, apple.subcategory_id, apple.discount_price, apple.stock), (self.fruits.id, self.fresh_fruits.id, Decimal('99.00'), 50))
        self.assertEqual(apple.images.count(), 1)
        milk = Product.objects.get(sku='MLK-1')
        self.assertEqual((milk.subcategory_id, milk.is_active), (self.milk.id, False))

    def test_every_kind_of_row_error_is_reported_with_row_numbers(self):
        csv_text = HEADER + (
            ',,Fruits and Vegetables,,,10,,1,1 kg,,\n'                                     # row 2 missing name
            'A,,Fruits and Vegetables,,S1,abc,,1,1 kg,,\n'                                  # row 3 bad price
            'B,,Fruits and Vegetables,,S2,10,,-5,1 kg,,\n'                                  # row 4 bad stock
            'C,,Nowhere,,S3,10,,1,1 kg,,\n'                                                 # row 5 unknown category
            'D,,Fruits and Vegetables,Milk,S4,10,,1,1 kg,,\n'                               # row 6 subcategory of another category
            'E,,Fruits and Vegetables,,S5,10,10,1,1 kg,,\n'                                 # row 7 discount >= price
            'F,,Fruits and Vegetables,,S6,10,,1,1 kg,javascript:alert(1),\n'                # row 8 bad image url
            'G,,Fruits and Vegetables,,S7,10,,1,1 kg,,maybe\n'                              # row 9 bad boolean
            'H,,Fruits and Vegetables,,DUP,10,,1,1 kg,,\n'                                  # row 10 ok
            'I,,Fruits and Vegetables,,dup,10,,1,1 kg,,\n'                                  # row 11 duplicate sku in file
            ',,,,,,,,,,\n'                                                                  # blank row -> ignored, not an error
        )
        res = self.upload(csv_text)
        self.assertEqual(res.status_code, 200, res.data)
        summary = res.data['summary']
        self.assertEqual((summary['valid_rows'], summary['invalid_rows'], summary['ignored_rows']), (1, 9, 1))
        errors = {e['row']: e['fields'] for e in res.data['errors']}
        self.assertEqual(set(errors), {2, 3, 4, 5, 6, 7, 8, 9, 11})
        self.assertIn('name', errors[2])
        self.assertIn('price', errors[3])
        self.assertIn('stock_quantity', errors[4])
        self.assertIn('category', errors[5])
        self.assertIn('subcategory', errors[6])
        self.assertIn('discount_price', errors[7])
        self.assertIn('image_url', errors[8])
        self.assertIn('is_active', errors[9])
        self.assertIn('sku', errors[11])
        self.assertIn('error_report_csv', res.data)
        self.assertIn('discount_price: must be lower than the price', res.data['error_report_csv'])

    def test_abort_policy_imports_nothing_when_any_row_is_invalid(self):
        csv_text = HEADER + 'Good,,Dairy,Milk,G1,10,,1,1 L,,\nBad,,Nowhere,,B1,10,,1,1 L,,\n'
        res = self.upload(csv_text, dry_run=False)
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.data['result']['aborted'])
        self.assertEqual(Product.objects.count(), 0)

    def test_skip_policy_imports_valid_rows_and_reports_the_rest(self):
        csv_text = HEADER + 'Good,,Dairy,Milk,G1,10,,1,1 L,,\nBad,,Nowhere,,B1,10,,1,1 L,,\n'
        res = self.upload(csv_text, dry_run=False, error_policy='skip')
        self.assertEqual(res.status_code, 201)
        self.assertEqual((res.data['result']['created'], res.data['result']['failed']), (1, 1))
        self.assertEqual(list(Product.objects.values_list('sku', flat=True)), ['G1'])

    def test_uploading_the_same_file_twice_never_duplicates(self):
        csv_text = HEADER + ('Apple,,Fruits and Vegetables,Fresh Fruits,APL-1,120,,5,1 kg,,\n'
                             'No Sku Item,,Dairy,Milk,,30,,5,1 L,,\n')
        self.assertEqual(self.upload(csv_text, dry_run=False).status_code, 201)
        second = self.upload(csv_text, dry_run=False)
        self.assertEqual(second.data['summary']['invalid_rows'], 2)           # create-only: both already exist
        self.assertEqual(Product.objects.count(), 2)
        # even in upsert mode a row without any identifier is never silently duplicated
        third = self.upload(csv_text, dry_run=False, mode='upsert', error_policy='skip')
        self.assertEqual(Product.objects.count(), 2)
        self.assertEqual((third.data['result']['created'], third.data['result']['updated']), (0, 1))

    def test_update_modes_and_blank_cells_do_not_overwrite(self):
        make_product(self.fruits, 'Apple', subcategory=None, sku='APL-1', price=Decimal('100'), stock=7,
                     description='Original description')
        csv_text = HEADER + 'Apple,,Fruits and Vegetables,Fresh Fruits,APL-1,,,,,,\n'
        self.assertEqual(self.upload(csv_text, mode='create_only').data['summary']['invalid_rows'], 1)
        res = self.upload(csv_text, mode='update_only', dry_run=False)
        self.assertEqual(res.status_code, 201, res.data)
        apple = Product.objects.get(sku='APL-1')
        self.assertEqual(apple.subcategory_id, self.fresh_fruits.id)          # filled cell applied
        self.assertEqual((apple.price, apple.stock, apple.description), (Decimal('100.00'), 7, 'Original description'))   # blanks kept
        unknown = HEADER + 'Pear,,Fruits and Vegetables,,NOPE,10,,1,1 kg,,\n'
        self.assertEqual(self.upload(unknown, mode='update_only').data['summary']['invalid_rows'], 1)

    def test_update_can_remove_a_discount_with_zero(self):
        make_product(self.fruits, 'Apple', sku='APL-1', price=Decimal('100'), discount_price=Decimal('80'))
        res = self.upload(HEADER + 'Apple,,Fruits and Vegetables,,APL-1,,0,,,,\n', mode='update_only', dry_run=False)
        self.assertEqual(res.status_code, 201, res.data)
        self.assertIsNone(Product.objects.get(sku='APL-1').discount_price)

    def test_categories_are_never_created_unless_explicitly_allowed(self):
        csv_text = HEADER + 'Rice,,Grocery,Staples,R1,50,,5,1 kg,,\n'
        before = Category.objects.count()
        res = self.upload(csv_text, dry_run=False)
        self.assertEqual(res.data['summary']['invalid_rows'], 1)
        self.assertEqual(Category.objects.count(), before)

        preview = self.upload(csv_text, create_categories=True)
        self.assertEqual(preview.data['summary']['valid_rows'], 1)
        self.assertEqual(preview.data['summary']['categories_to_create'], 2)
        self.assertEqual(Category.objects.count(), before)                       # dry run still writes nothing

        done = self.upload(csv_text, dry_run=False, create_categories=True)
        self.assertEqual(done.status_code, 201, done.data)
        rice = Product.objects.get(sku='R1')
        self.assertEqual((rice.category.name, rice.subcategory.name, rice.subcategory.parent_id), ('Grocery', 'Staples', rice.category_id))

    def test_unknown_columns_are_reported_and_required_columns_enforced(self):
        res = self.upload('name,category,price,colour\nApple,Dairy,10,red\n')
        self.assertEqual(res.data['summary']['ignored_columns'], ['colour'])
        missing = self.upload('name,price\nApple,10\n')
        self.assertEqual(missing.status_code, 400)
        self.assertIn('category', missing.data['detail'])

    def test_file_type_and_size_limits(self):
        client = self.as_admin()
        exe = SimpleUploadedFile('x.exe', b'MZ...', content_type='application/octet-stream')
        self.assertEqual(client.post(self.URL, {'file': exe}, format='multipart').status_code, 400)
        fake_xlsx = SimpleUploadedFile('x.xlsx', b'not a zip', content_type='application/vnd.ms-excel')
        self.assertEqual(client.post(self.URL, {'file': fake_xlsx}, format='multipart').status_code, 400)
        big = SimpleUploadedFile('big.csv', b'a' * (5 * 1024 * 1024 + 1), content_type='text/csv')
        self.assertEqual(client.post(self.URL, {'file': big}, format='multipart').status_code, 400)
        self.assertEqual(client.post(self.URL, {}, format='multipart').status_code, 400)

    def test_xlsx_upload_works(self):
        from openpyxl import Workbook
        wb = Workbook()
        ws = wb.active
        ws.append(['name', 'category', 'subcategory', 'sku', 'price', 'stock_quantity'])
        ws.append(['Paneer', 'Dairy', 'Milk', 'PNR-1', 120.5, 4.0])
        buf = io.BytesIO()
        wb.save(buf)
        upload = SimpleUploadedFile('p.xlsx', buf.getvalue(), content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        res = self.as_admin().post(self.URL, {'file': upload, 'dry_run': 'false'}, format='multipart')
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(Product.objects.get(sku='PNR-1').stock, 4)

    def test_template_and_export_downloads(self):
        admin = self.as_admin()
        template = admin.get(self.URL + 'template/')
        self.assertEqual(template.status_code, 200)
        header = template.content.decode('utf-8-sig').splitlines()[0]
        self.assertTrue(header.startswith('name,description,category,subcategory,sku,price'))
        self.assertEqual(admin.get(self.URL + 'template/?file_format=xlsx').status_code, 200)
        self.assertIn(self.client.get(self.URL + 'template/').status_code, (401, 403))

        # the template's example row is explicitly ignored if uploaded untouched
        res = self.upload(template.content.decode('utf-8-sig'))
        self.assertEqual((res.data['summary']['ignored_rows'], res.data['summary']['invalid_rows']), (1, 0))

        make_product(self.fruits, 'Apple', sku='APL-1')
        export = admin.get(self.URL + 'export/')
        rows = list(csv.DictReader(io.StringIO(export.content.decode('utf-8-sig'))))
        self.assertEqual(rows[0]['sku'], 'APL-1')
        self.assertTrue(rows[0]['id'])

    def test_export_roundtrip_assigns_subcategories_to_existing_products(self):
        product = make_product(self.fruits, 'Apple')                              # no sku, no subcategory
        exported = self.as_admin().get(self.URL + 'export/').content.decode('utf-8-sig')
        edited = exported.replace(',Fruits and Vegetables,,', ',Fruits and Vegetables,Fresh Fruits,', 1)
        res = self.upload(edited, mode='update_only', dry_run=False)
        self.assertEqual(res.status_code, 201, res.data)
        product.refresh_from_db()
        self.assertEqual(product.subcategory_id, self.fresh_fruits.id)

    def test_error_report_neutralises_spreadsheet_formulas(self):
        res = self.upload(HEADER + '=HYPERLINK("http://evil"),,Nowhere,,,10,,1,1 kg,,\n')
        self.assertIn("'=HYPERLINK", res.data['error_report_csv'])

    def test_legacy_json_payload_is_strict_and_does_not_create_categories(self):
        res = self.as_admin().post(self.URL, {'products': [
            {'name': 'Ok', 'category': 'Dairy', 'price': 10, 'stock': 3, 'weight': '1 L'},
            {'name': 'Bad', 'category': 'Brand New Category', 'price': 10},
        ]}, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(res.data['created_count'], 1)
        self.assertEqual(len(res.data['errors']), 1)
        self.assertFalse(Category.objects.filter(name='Brand New Category').exists())
        self.assertEqual(Product.objects.get(name='Ok').stock, 3)