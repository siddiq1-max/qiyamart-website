import csv
import io
import uuid

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.http import HttpResponse
from rest_framework import permissions, status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from . import bulk_import as bi
from .bulk_import import BulkImportFileError
from .models import Category, Product

TRUTHY = {'true', '1', 'yes', 'on'}


def _flag(value, default=False):
    if value is None or value == '':
        return default
    return str(value).strip().lower() in TRUTHY


class BulkProductImportView(APIView):
    """
    POST /api/v1/catalog/products/bulk-import/   (admin only)

    multipart/form-data
      file              .csv or .xlsx (required)
      mode              create_only (default) | update_only | upsert
      dry_run           true (default) -> validate only, nothing is written
                        false          -> validate again and import
      error_policy      abort (default) -> import nothing if any row is invalid
                        skip            -> import the valid rows, report the rest
      create_categories false (default). true = admin explicitly allows missing categories /
                        subcategories named in the file to be created.

    Legacy JSON ({"products": [...]}) is still accepted for old clients, but goes through the
    same strict validation (and never auto-creates categories).
    """
    permission_classes = [permissions.IsAdminUser]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request):
        data = request.data
        is_legacy_json = 'products' in data and 'file' not in request.FILES

        mode = (data.get('mode') or 'create_only').strip()
        error_policy = (data.get('error_policy') or ('skip' if is_legacy_json else 'abort')).strip()
        dry_run = _flag(data.get('dry_run'), default=not is_legacy_json)
        create_categories = False if is_legacy_json else _flag(data.get('create_categories'), default=False)

        if mode not in bi.MODES:
            return Response({'detail': f"Invalid mode. Use one of: {', '.join(bi.MODES)}."}, status=status.HTTP_400_BAD_REQUEST)
        if error_policy not in bi.ERROR_POLICIES:
            return Response({'detail': f"Invalid error_policy. Use one of: {', '.join(bi.ERROR_POLICIES)}."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            if is_legacy_json:
                rows, ignored_columns = bi.rows_from_json(data.get('products')), []
            else:
                rows, ignored_columns = bi.parse_upload(request.FILES.get('file'))
            results = bi.validate_rows(rows, mode=mode, create_categories=create_categories)
        except BulkImportFileError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        summary = bi.summarise(results, ignored_columns)
        payload = {
            'mode': mode,
            'dry_run': dry_run,
            'error_policy': error_policy,
            'create_categories': create_categories,
            'summary': summary,
            **bi.serialise_results(results),
        }
        if summary['invalid_rows']:
            payload['error_report_csv'] = bi.build_error_report_csv(results)

        if dry_run:
            return Response(payload, status=status.HTTP_200_OK)

        outcome = bi.commit_rows(results, error_policy=error_policy, create_categories=create_categories)
        if outcome['failures']:
            payload['error_report_csv'] = bi.build_error_report_csv(results, outcome['failures'])
            payload['errors'] = (payload['errors'] + [
                {'row': f['row'], 'name': '', 'sku': '', 'fields': {}, 'messages': f['messages']} for f in outcome['failures']
            ])[:bi.MAX_ERRORS_IN_RESPONSE]

        if outcome['aborted']:
            message = 'Nothing was imported because some rows are invalid. Fix them (or choose "import valid rows only") and try again.'
        elif outcome['imported']:
            message = f"Import finished: {outcome['created']} created, {outcome['updated']} updated, {outcome['failed']} not imported."
        else:
            message = 'Nothing was imported.'

        payload['result'] = {
            'created': outcome['created'], 'updated': outcome['updated'], 'failed': outcome['failed'],
            'imported': outcome['imported'], 'aborted': outcome['aborted'], 'message': message,
        }

        if is_legacy_json:   # keep the old response keys for old clients
            payload['message'] = message
            payload['created_count'] = outcome['created']
            payload['errors'] = [f"Row {e['row']}: {'; '.join(e['messages'])}" for e in payload['errors']]

        http_status = status.HTTP_201_CREATED if outcome['imported'] else status.HTTP_200_OK
        return Response(payload, status=http_status)


def _file_response(columns, rows, file_format, basename):
    """Build a CSV or XLSX download from a header list and an iterable of row lists."""
    if file_format == 'xlsx':
        from openpyxl import Workbook
        workbook = Workbook()
        sheet = workbook.active
        sheet.title = 'Products'
        sheet.append(columns)
        for row in rows:
            sheet.append(row)
        info = workbook.create_sheet('Instructions')
        for line in INSTRUCTION_LINES:
            info.append([line])
        buffer = io.BytesIO()
        workbook.save(buffer)
        response = HttpResponse(
            buffer.getvalue(),
            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        )
        response['Content-Disposition'] = f'attachment; filename="{basename}.xlsx"'
        return response

    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(columns)
    writer.writerows(rows)
    # utf-8-sig so Excel opens non-ASCII names correctly
    response = HttpResponse(buffer.getvalue().encode('utf-8-sig'), content_type='text/csv; charset=utf-8')
    response['Content-Disposition'] = f'attachment; filename="{basename}.csv"'
    return response


INSTRUCTION_LINES = [
    'QiyamMart bulk product import instructions',
    'Required columns: name, category, price (or set price via variants).',
    'category / subcategory: exact names as in Admin > Categories. A subcategory must belong to the main category.',
    'sku: unique identifier used to match and update products without duplicates.',
    'variants: comma-separated variant sizes and prices, e.g. "1kg: 60, 500g: 35" or "1kg: 60: 50, 500g: 35: 30" (weight: price: discount_price).',
    'stock_quantity & stock_unit: stock scale amount (e.g. 10 or 10.5) and unit (kg, g, L, ml, pcs). Proportional deductions happen on order (e.g. 500g from 10kg leaves 9.5kg).',
    'is_next_day_delivery: true / false to display the "Next Day Delivery" badge on customer product cards.',
    'image_url: full http(s) links. To add MULTIPLE images, separate URLs with commas or pipes (e.g. "https://site/1.jpg, https://site/2.jpg"). The 1st URL is primary.',
    'unit: single package label (e.g. "1 kg", "500 g", "1 pack").',
    'discount_price must be lower than price. In update mode use 0 to remove an existing discount.',
    'is_active: true / false. Optional columns: gst_rate, discount_limit, barcode.',
    'Rows starting with # and blank rows are ignored.',
    'On update, blank cells never overwrite existing values.',
]


class BulkImportTemplateView(APIView):
    """GET /catalog/products/bulk-import/template/?file_format=csv|xlsx"""
    permission_classes = [permissions.IsAdminUser]

    def get(self, request):
        file_format = 'xlsx' if request.query_params.get('file_format', 'csv').lower() == 'xlsx' else 'csv'

        main = Category.objects.filter(parent__isnull=True, is_active=True).order_by('display_order', 'name').first()
        sub = Category.objects.filter(parent=main, is_active=True).order_by('display_order', 'name').first() if main else None
        example = {
            'name': '# EXAMPLE - delete this row', 'description': 'Fresh farm tomatoes',
            'category': main.name if main else 'Vegetables',
            'subcategory': sub.name if sub else 'Fresh Vegetables',
            'sku': 'TOMATO-001', 'price': '60', 'discount_price': '', 'stock_quantity': '10',
            'stock_unit': 'kg', 'variants': '1kg: 60: 50, 500g: 35: 30', 'is_next_day_delivery': 'true',
            'unit': '1 kg',
            'image_url': 'https://example.com/tomato-1.jpg, https://example.com/tomato-2.jpg',
            'is_active': 'true',
            'gst_rate': '0', 'discount_limit': '0', 'barcode': '',
        }
        return _file_response(bi.TEMPLATE_COLUMNS, [[example[c] for c in bi.TEMPLATE_COLUMNS]], file_format, 'qiyammart-product-import-template')


class BulkImportExportView(APIView):
    """
    GET /catalog/products/bulk-import/export/?file_format=csv|xlsx[&category=][&subcategory=]
    Exports existing products in the import format *including the id column*, so a
    spreadsheet can be edited (e.g. subcategories filled in) and re-uploaded in update mode.
    """
    permission_classes = [permissions.IsAdminUser]

    def get(self, request):
        file_format = 'xlsx' if request.query_params.get('file_format', 'csv').lower() == 'xlsx' else 'csv'
        queryset = Product.objects.select_related('category', 'subcategory').prefetch_related('images').order_by('category__name', 'name')

        for param, field in (('category', 'category'), ('subcategory', 'subcategory')):
            value = (request.query_params.get(param) or '').strip()
            if value:
                try:
                    uuid.UUID(value)
                    queryset = queryset.filter(**{f'{field}__id': value})
                except ValueError:
                    queryset = queryset.filter(**{f'{field}__slug': value})

        def rows():
            for p in queryset.iterator(chunk_size=500):
                image_urls = ', '.join([img.image.url if hasattr(img.image, 'url') else str(img.image) for img in p.images.all()])
                yield [
                    str(p.id), _safe(p.name), _safe(p.description), _safe(p.category.name),
                    _safe(p.subcategory.name if p.subcategory else ''), _safe(p.sku or ''), str(p.price),
                    str(p.discount_price) if p.discount_price is not None else '', str(p.stock),
                    _safe(p.stock_unit or 'pcs'), _safe(p.variants_text or ''),
                    'true' if p.is_next_day_delivery else 'false',
                    _safe(p.weight), _safe(image_urls),
                    'true' if p.is_active else 'false', str(p.gst_rate), p.discount_limit, _safe(p.barcode or ''),
                ]

        return _file_response(bi.EXPORT_COLUMNS, rows(), file_format, 'qiyammart-products-export')


def _safe(value):
    return bi._csv_safe(value)


class BulkAssignCategoryView(APIView):
    """
    POST /catalog/products/bulk-assign/   (admin only)
    {"product_ids": [...], "subcategory": "<uuid>"}            -> sets subcategory (+ its main category)
    {"product_ids": [...], "category": "<uuid>", "subcategory": null} -> moves to a main category, clears subcategory

    Lets an admin file many existing products under subcategories without a spreadsheet.
    """
    permission_classes = [permissions.IsAdminUser]
    MAX_IDS = 500

    def post(self, request):
        ids = request.data.get('product_ids')
        if not isinstance(ids, list) or not ids:
            return Response({'product_ids': 'Select at least one product.'}, status=status.HTTP_400_BAD_REQUEST)
        if len(ids) > self.MAX_IDS:
            return Response({'product_ids': f'Select at most {self.MAX_IDS} products at a time.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            ids = [str(uuid.UUID(str(i))) for i in ids]
        except ValueError:
            return Response({'product_ids': 'One or more product ids are invalid.'}, status=status.HTTP_400_BAD_REQUEST)

        sub_id = request.data.get('subcategory')
        cat_id = request.data.get('category')
        if not sub_id and not cat_id:
            return Response({'detail': 'Provide a subcategory or a main category.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            if sub_id:
                subcategory = Category.objects.select_related('parent').get(pk=sub_id)
                if subcategory.parent_id is None:
                    return Response({'subcategory': 'This is a main category, not a subcategory.'}, status=status.HTTP_400_BAD_REQUEST)
                if cat_id and str(cat_id) != str(subcategory.parent_id):
                    return Response({'subcategory': 'This subcategory does not belong to the selected main category.'}, status=status.HTTP_400_BAD_REQUEST)
                updates = {'category_id': subcategory.parent_id, 'subcategory_id': subcategory.id}
            else:
                category = Category.objects.get(pk=cat_id)
                if category.parent_id is not None:
                    return Response({'category': 'Select a main category.'}, status=status.HTTP_400_BAD_REQUEST)
                updates = {'category_id': category.id, 'subcategory_id': None}
        except (Category.DoesNotExist, DjangoValidationError, ValueError):   # unknown id or malformed uuid
            return Response({'detail': 'Category not found.'}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            updated = Product.objects.filter(pk__in=ids).update(**updates)
        return Response({'updated': updated, 'requested': len(ids)})