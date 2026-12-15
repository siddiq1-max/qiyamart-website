"""
Bulk product import (CSV / XLSX).

Workflow (see bulk_views.BulkProductImportView):
  1. parse_upload()    - safely read the uploaded file into plain rows
  2. validate_rows()   - validate EVERY row against the database (nothing is written)
  3. commit_rows()     - write the valid rows inside a transaction

The same code path is used for the "validate" (dry run) call and the "confirm" call, so the
server never trusts what an earlier validation said or what the browser claims.

Matching policy
  * Existing products are matched by `id` (UUID) first, then by `sku`.
  * Rows with neither identifier can only CREATE products, and are rejected when a product with
    the same name + category + unit already exists (so re-uploading a file never duplicates).
  * On UPDATE, blank cells never overwrite existing data - only filled cells are applied.
  * Categories / subcategories are NEVER created from spreadsheet text unless the caller
    explicitly passes create_categories=True.
"""
import csv
import io
import re
import uuid
import zipfile
from dataclasses import dataclass, field
from datetime import date, datetime
from decimal import Decimal, InvalidOperation

from django.db import transaction
from django.utils.text import slugify

from .models import Brand, Category, Product, ProductImage, parse_variants  # noqa: F401  (Brand kept for future use)

# --------------------------------------------------------------------------- limits
MAX_FILE_BYTES = 5 * 1024 * 1024            # 5 MB
MAX_ROWS = 5000
MAX_XLSX_UNCOMPRESSED_BYTES = 50 * 1024 * 1024
MAX_XLSX_ENTRIES = 1000
MAX_ERRORS_IN_RESPONSE = 500

MODES = ('create_only', 'update_only', 'upsert')
ERROR_POLICIES = ('abort', 'skip')

# Columns of the downloadable template (the `id` column is only added to exports).
TEMPLATE_COLUMNS = [
    'name', 'description', 'category', 'subcategory', 'sku', 'price', 'discount_price',
    'stock_quantity', 'stock_unit', 'variants', 'is_next_day_delivery', 'unit', 'image_url',
    'is_active', 'gst_rate', 'discount_limit', 'barcode',
]
EXPORT_COLUMNS = ['id'] + TEMPLATE_COLUMNS
REQUIRED_HEADERS = ('name', 'category')

HEADER_ALIASES = {
    'id': 'id', 'product_id': 'id',
    'name': 'name', 'product_name': 'name',
    'description': 'description',
    'category': 'category', 'main_category': 'category',
    'subcategory': 'subcategory', 'sub_category': 'subcategory',
    'sku': 'sku',
    'price': 'price',
    'discount_price': 'discount_price', 'discounted_price': 'discount_price',
    'stock_quantity': 'stock_quantity', 'stock': 'stock_quantity', 'quantity': 'stock_quantity',
    'stock_unit': 'stock_unit', 'scale': 'stock_unit', 'stock_scale': 'stock_unit',
    'variants': 'variants', 'variant': 'variants', 'variants_text': 'variants', 'variant_pricing': 'variants',
    'is_next_day_delivery': 'is_next_day_delivery', 'next_day_delivery': 'is_next_day_delivery', 'next_day': 'is_next_day_delivery',
    'unit': 'unit', 'weight': 'unit',
    'image_url': 'image_url', 'image': 'image_url', 'images': 'image_url', 'image_urls': 'image_url',
    'is_active': 'is_active', 'active': 'is_active',
    'gst_rate': 'gst_rate', 'gst': 'gst_rate',
    'discount_limit': 'discount_limit',
    'barcode': 'barcode',
}

TRUE_VALUES = {'true', 'yes', 'y', '1', 'active', 'on'}
FALSE_VALUES = {'false', 'no', 'n', '0', 'inactive', 'off'}


class BulkImportFileError(Exception):
    """The uploaded file itself is unusable (wrong type, too big, missing columns ...)."""


# --------------------------------------------------------------------------- parsing
def _norm_header(value):
    return re.sub(r'[\s\-]+', '_', str(value or '').strip().lower())


def _cell_to_str(value):
    if value is None:
        return ''
    if isinstance(value, bool):
        return 'true' if value else 'false'
    if isinstance(value, float):
        return str(int(value)) if value.is_integer() else format(Decimal(str(value)), 'f')
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    return str(value).strip()


def _map_headers(raw_headers):
    """Returns ({column_index: canonical_name}, [ignored header names])."""
    mapping, ignored, seen = {}, [], set()
    for idx, raw in enumerate(raw_headers):
        key = _norm_header(raw)
        if not key:
            continue
        canonical = HEADER_ALIASES.get(key)
        if canonical is None:
            ignored.append(str(raw).strip())
        elif canonical in seen:
            raise BulkImportFileError(f"Column '{canonical}' appears more than once in the header row.")
        else:
            seen.add(canonical)
            mapping[idx] = canonical
    missing = [h for h in REQUIRED_HEADERS if h not in seen]
    if missing:
        raise BulkImportFileError(
            "Missing required column(s): " + ', '.join(missing) +
            ". Download the template to see the expected columns."
        )
    return mapping, ignored


def _parse_csv(raw_bytes):
    try:
        text = raw_bytes.decode('utf-8-sig')
    except UnicodeDecodeError:
        text = raw_bytes.decode('cp1252', errors='replace')
    if '\x00' in text:
        raise BulkImportFileError('This does not look like a CSV text file.')
    first_line = text.split('\n', 1)[0]
    delimiter = max([',', ';', '\t'], key=first_line.count)
    try:
        table = list(csv.reader(io.StringIO(text), delimiter=delimiter))
    except csv.Error as exc:
        raise BulkImportFileError(f'Could not read the CSV file: {exc}')
    return table


def _parse_xlsx(raw_bytes):
    if not raw_bytes.startswith(b'PK\x03\x04'):
        raise BulkImportFileError('This is not a valid .xlsx file.')
    try:
        with zipfile.ZipFile(io.BytesIO(raw_bytes)) as archive:
            infos = archive.infolist()
            if len(infos) > MAX_XLSX_ENTRIES or sum(i.file_size for i in infos) > MAX_XLSX_UNCOMPRESSED_BYTES:
                raise BulkImportFileError('The spreadsheet is too large or malformed.')
    except zipfile.BadZipFile:
        raise BulkImportFileError('This is not a valid .xlsx file.')

    try:
        from openpyxl import load_workbook
    except ImportError:  # pragma: no cover
        raise BulkImportFileError('Excel import is not available on the server (openpyxl is not installed). Please upload a CSV file.')

    try:
        workbook = load_workbook(io.BytesIO(raw_bytes), read_only=True, data_only=True)
        sheet = workbook.worksheets[0]
        table = []
        for row in sheet.iter_rows(values_only=True):
            table.append(list(row))
            if len(table) > MAX_ROWS + 50:   # a little slack for blank/comment rows
                break
        workbook.close()
    except BulkImportFileError:
        raise
    except Exception:
        raise BulkImportFileError('Could not read the Excel file. Make sure it is a valid .xlsx workbook.')
    return table


def parse_upload(uploaded_file):
    """
    Returns (rows, ignored_columns) where rows = [(row_number, {canonical_column: str})].
    row_number is the spreadsheet row (header = row 1) so admins can find the row quickly.
    Rows that are completely blank or start with '#' are returned in `ignored_rows` count via the
    special key None in the dict list (see below).
    """
    if uploaded_file is None:
        raise BulkImportFileError('No file uploaded. Attach a .csv or .xlsx file in the "file" field.')
    if uploaded_file.size > MAX_FILE_BYTES:
        raise BulkImportFileError(f'File is too large (max {MAX_FILE_BYTES // (1024 * 1024)} MB).')

    filename = (uploaded_file.name or '').lower()
    raw = uploaded_file.read()
    if filename.endswith('.csv'):
        table = _parse_csv(raw)
    elif filename.endswith('.xlsx'):
        table = _parse_xlsx(raw)
    else:
        raise BulkImportFileError('Unsupported file type. Upload a .csv or .xlsx file (older .xls files must be re-saved as .xlsx).')

    # first non-empty row is the header
    header_index = next((i for i, r in enumerate(table) if any(_cell_to_str(c) for c in r)), None)
    if header_index is None:
        raise BulkImportFileError('The file is empty.')
    mapping, ignored_columns = _map_headers(table[header_index])

    rows = []
    for i in range(header_index + 1, len(table)):
        values = table[i]
        record = {name: _cell_to_str(values[idx]) if idx < len(values) else '' for idx, name in mapping.items()}
        rows.append((i + 1, record))
    if len(rows) > MAX_ROWS:
        raise BulkImportFileError(f'Too many rows ({len(rows)}). Please upload at most {MAX_ROWS} products at a time.')
    return rows, ignored_columns


def rows_from_json(items):
    """Legacy JSON payload ({'products': [...]}) -> the same row structure as parse_upload."""
    if not isinstance(items, list) or not items:
        raise BulkImportFileError('No products provided for bulk import.')
    if len(items) > MAX_ROWS:
        raise BulkImportFileError(f'Too many rows ({len(items)}). Please send at most {MAX_ROWS} products at a time.')
    rows = []
    for idx, item in enumerate(items, start=1):
        if not isinstance(item, dict):
            rows.append((idx, {'name': ''}))
            continue
        record = {}
        for key, value in item.items():
            canonical = HEADER_ALIASES.get(_norm_header(key))
            if canonical:
                record[canonical] = _cell_to_str(value)
        rows.append((idx, record))
    return rows


# --------------------------------------------------------------------------- validation
@dataclass
class RowResult:
    row: int
    data: dict
    action: str = ''                      # 'create' | 'update' | '' (invalid / ignored)
    errors: dict = field(default_factory=dict)      # field -> message
    warnings: list = field(default_factory=list)
    cleaned: dict = field(default_factory=dict)
    existing_id: str = ''
    ignored: bool = False
    new_category: str = ''                # name of a main category that will be created
    new_subcategory: str = ''             # name of a subcategory that will be created

    @property
    def valid(self):
        return not self.errors and not self.ignored

    def add_error(self, field_name, message):
        self.errors.setdefault(field_name, message)


def _parse_decimal(value, field_name, max_value, allow_zero=False, places=2):
    try:
        cleaned = value.replace(',', '').replace('₹', '').replace('Rs.', '').replace('Rs', '').strip()
        number = Decimal(cleaned)
    except (InvalidOperation, AttributeError):
        raise ValueError(f"'{value}' is not a valid number")
    if not number.is_finite():
        raise ValueError(f"'{value}' is not a valid number")
    if number < 0 or (number == 0 and not allow_zero):
        raise ValueError('must be greater than 0' if not allow_zero else 'cannot be negative')
    if number > max_value:
        raise ValueError(f'is too large (max {max_value})')
    if -number.as_tuple().exponent > places:
        raise ValueError(f'can have at most {places} decimal places')
    return number


def _parse_int(value, maximum=10 ** 9):
    try:
        number = Decimal(value.replace(',', '').strip())
    except (InvalidOperation, AttributeError):
        raise ValueError(f"'{value}' is not a whole number")
    if not number.is_finite() or number != number.to_integral_value():
        raise ValueError(f"'{value}' is not a whole number")
    number = int(number)
    if number < 0:
        raise ValueError('cannot be negative')
    if number > maximum:
        raise ValueError('is too large')
    return number


def _parse_bool(value):
    lowered = value.strip().lower()
    if lowered in TRUE_VALUES:
        return True
    if lowered in FALSE_VALUES:
        return False
    raise ValueError("use true/false, yes/no or 1/0")


def _valid_image_url(value):
    if len(value) > 2000:
        return 'is longer than 2000 characters'
    if not re.match(r'^https?://[^\s]+$', value, re.IGNORECASE):
        return 'must be a full http(s) URL'
    return ''


def _parse_image_urls(raw_value):
    """
    Parses single or multiple image URLs separated by comma, pipe, semicolon, or newline.
    Returns (list_of_urls, error_message).
    """
    if not raw_value or not str(raw_value).strip():
        return [], ''
    raw_str = str(raw_value).strip()
    if '\n' in raw_str:
        chunks = [c.strip() for c in raw_str.split('\n') if c.strip()]
    elif '|' in raw_str:
        chunks = [c.strip() for c in raw_str.split('|') if c.strip()]
    elif ';' in raw_str:
        chunks = [c.strip() for c in raw_str.split(';') if c.strip()]
    else:
        chunks = [c.strip() for c in raw_str.split(',') if c.strip()]

    valid_urls = []
    for u in chunks:
        cleaned_url = u.strip().strip('"\'')
        if not cleaned_url:
            continue
        problem = _valid_image_url(cleaned_url)
        if problem:
            return [], f"'{cleaned_url}' {problem}"
        if cleaned_url not in valid_urls:
            valid_urls.append(cleaned_url)
    return valid_urls, ''


class _Catalog:
    """Database lookups loaded once per validation run (no per-row queries)."""

    def __init__(self):
        categories = list(Category.objects.all().order_by('display_order', 'name'))
        self.mains = [c for c in categories if c.parent_id is None]
        self.children = {}
        for c in categories:
            if c.parent_id is not None:
                self.children.setdefault(c.parent_id, []).append(c)
        self.all_by_id = {str(c.id): c for c in categories}

    @staticmethod
    def _find(candidates, text):
        """Match by uuid, slug or case-insensitive name. Returns (obj | None, ambiguous)."""
        needle = text.strip().lower()
        by_id = [c for c in candidates if str(c.id) == needle]
        if by_id:
            return by_id[0], False
        by_slug = [c for c in candidates if c.slug.lower() == needle]
        if len(by_slug) == 1:
            return by_slug[0], False
        by_name = [c for c in candidates if c.name.strip().lower() == needle]
        if len(by_name) == 1:
            return by_name[0], False
        if len(by_name) > 1:
            return None, True
        return None, False

    def find_main(self, text):
        return self._find(self.mains, text)

    def find_sub(self, parent, text):
        return self._find(self.children.get(parent.id, []), text)


def _name_key(name, category_id, unit):
    return (name.strip().lower(), str(category_id), (unit or '').strip().lower())


def validate_rows(rows, mode='create_only', create_categories=False):
    """Validate every row. Returns a list of RowResult (in file order). Writes nothing."""
    if mode not in MODES:
        raise BulkImportFileError(f"Invalid mode '{mode}'.")

    catalog = _Catalog()

    # ---- existing products (one query) ---------------------------------------------------
    existing_by_id, existing_by_sku, existing_name_keys = {}, {}, {}
    for p in Product.objects.only('id', 'sku', 'name', 'category_id', 'subcategory_id', 'weight', 'price',
                                  'discount_price', 'barcode'):
        existing_by_id[str(p.id)] = p
        if p.sku:
            existing_by_sku[p.sku.lower()] = p
        existing_name_keys[_name_key(p.name, p.category_id, p.weight)] = p

    barcodes_in_db = {}
    file_barcodes = {r[1].get('barcode', '').strip() for r in rows if r[1].get('barcode', '').strip()}
    if file_barcodes:
        barcodes_in_db = {b: str(pid) for pid, b in Product.objects.filter(barcode__in=file_barcodes).values_list('id', 'barcode')}

    seen_ids, seen_skus, seen_name_keys, seen_barcodes = {}, {}, {}, {}
    planned_new_mains = {}      # lower name -> display name
    planned_new_subs = {}       # (main lower name, sub lower name) -> display name
    results = []

    for row_number, data in rows:
        result = RowResult(row=row_number, data=dict(data))
        results.append(result)

        # ---- blank rows and '#' comment rows (the template's example row) are ignored explicitly
        if not any(v.strip() for v in data.values()):
            result.ignored = True
            continue
        name = data.get('name', '').strip()
        if name.startswith('#'):
            result.ignored = True
            continue

        cleaned = result.cleaned

        # ---- identity -------------------------------------------------------------------
        raw_id = data.get('id', '').strip()
        sku = data.get('sku', '').strip()
        existing = None

        if raw_id:
            try:
                raw_id = str(uuid.UUID(raw_id))
            except ValueError:
                result.add_error('id', 'is not a valid product id')
            else:
                existing = existing_by_id.get(raw_id)
                if existing is None:
                    result.add_error('id', 'no product with this id exists')
                elif raw_id in seen_ids:
                    result.add_error('id', f'duplicate of row {seen_ids[raw_id]} in this file')
                else:
                    seen_ids[raw_id] = row_number
        if sku:
            if len(sku) > 64:
                result.add_error('sku', 'is longer than 64 characters')
            else:
                lowered = sku.lower()
                match = existing_by_sku.get(lowered)
                if lowered in seen_skus:
                    result.add_error('sku', f'duplicate of row {seen_skus[lowered]} in this file')
                else:
                    seen_skus[lowered] = row_number
                if existing is None and not raw_id:
                    existing = match
                elif existing is not None and match is not None and match.pk != existing.pk:
                    result.add_error('sku', 'belongs to a different product than the given id')
                cleaned['sku'] = sku

        # ---- mode rules -------------------------------------------------------------------
        if existing is not None:
            if mode == 'create_only':
                result.add_error('sku' if sku else 'id', 'product already exists - choose "update" or "create or update" mode to change it')
            else:
                result.action = 'update'
                result.existing_id = str(existing.id)
        else:
            if mode == 'update_only':
                result.add_error('sku' if sku else 'id',
                                 'no existing product matches - an id or SKU of an existing product is required in update mode'
                                 if not (sku or raw_id) else 'no existing product matches this id/SKU')
            elif not result.errors.get('id'):
                result.action = 'create'
        is_update = result.action == 'update'

        # ---- name ---------------------------------------------------------------------------
        if not name:
            result.add_error('name', 'is required')
        elif len(name) > 255:
            result.add_error('name', 'is longer than 255 characters')
        else:
            cleaned['name'] = name

        # ---- category / subcategory ---------------------------------------------------------
        category_text = data.get('category', '').strip()
        subcategory_text = data.get('subcategory', '').strip()
        category_obj = None
        pending_main = ''

        if category_text:
            found, ambiguous = catalog.find_main(category_text)
            if found is not None:
                category_obj = found
                if not found.is_active:
                    result.warnings.append(f"Category '{found.name}' is inactive - customers will not see this product until it is activated.")
            elif ambiguous:
                result.add_error('category', f"'{category_text}' matches more than one category - use the category slug or id")
            elif catalog.all_by_id.get(category_text.lower()) is not None or any(
                    c.name.strip().lower() == category_text.lower() for subs in catalog.children.values() for c in subs):
                result.add_error('category', f"'{category_text}' is a subcategory - put it in the subcategory column")
            elif create_categories:
                pending_main = planned_new_mains.setdefault(category_text.lower(), category_text)
                result.new_category = pending_main
            else:
                result.add_error('category', f"unknown category '{category_text}'")
        elif is_update:
            category_obj = None  # keep the product's current category
        else:
            result.add_error('category', 'is required')

        effective_category = category_obj
        if is_update and not category_text:
            current = existing_by_id.get(result.existing_id)
            effective_category = catalog.all_by_id.get(str(current.category_id)) if current else None

        subcategory_obj = None
        if subcategory_text:
            if effective_category is not None:
                found, ambiguous = catalog.find_sub(effective_category, subcategory_text)
                if found is not None:
                    subcategory_obj = found
                    if not found.is_active:
                        result.warnings.append(f"Subcategory '{found.name}' is inactive - customers will not see this product until it is activated.")
                elif ambiguous:
                    result.add_error('subcategory', f"'{subcategory_text}' matches more than one subcategory - use the slug or id")
                elif create_categories:
                    key = (effective_category.name.lower(), subcategory_text.lower())
                    result.new_subcategory = planned_new_subs.setdefault(key, subcategory_text)
                else:
                    result.add_error('subcategory', f"'{subcategory_text}' is not a subcategory of '{effective_category.name}'")
            elif pending_main and create_categories:
                key = (pending_main.lower(), subcategory_text.lower())
                result.new_subcategory = planned_new_subs.setdefault(key, subcategory_text)
            elif 'category' not in result.errors:
                result.add_error('subcategory', 'needs a valid category')
        elif not is_update or category_text:
            result.warnings.append('No subcategory - the product will be listed under "Other items" in its category.')

        if category_obj is not None:
            cleaned['category_id'] = category_obj.id
        if subcategory_obj is not None:
            cleaned['subcategory_id'] = subcategory_obj.id
        if is_update and category_text and not subcategory_text:
            current = existing_by_id.get(result.existing_id)
            if current and category_obj is not None and current.category_id != category_obj.id:
                cleaned['subcategory_id'] = None     # old subcategory no longer fits
                result.warnings.append('Main category changed - the previous subcategory was cleared.')
        if pending_main:
            cleaned['_new_category'] = pending_main
        if result.new_subcategory:
            cleaned['_new_subcategory'] = result.new_subcategory

        # ---- stock_unit, variants & next day delivery -----------------------------------------
        effective_price = None

        stock_unit_text = data.get('stock_unit', '').strip() or 'pcs'
        cleaned['stock_unit'] = stock_unit_text[:20]

        variants_text = data.get('variants', '').strip()
        if variants_text:
            parsed_variants = parse_variants(variants_text, stock_unit=cleaned['stock_unit'])
            if not parsed_variants:
                result.add_error('variants', "Could not parse variants. Use format: '1kg: 60, 500g: 35' or '1kg: 60: 50, 500g: 35: 30' (Weight: Price: DiscountPrice)")
            else:
                # Check for invalid discount prices (e.g. discount >= price)
                invalid_discount = next((v for v in parsed_variants if v.get('discount_price') is not None and v.get('discount_price') >= v.get('price', 0)), None)
                if invalid_discount:
                    result.add_error('variants', f"Variant '{invalid_discount['weight']}' discount price ({invalid_discount['discount_price']}) must be less than regular price ({invalid_discount['price']})")
                else:
                    # Cleanly format variants_text
                    cleaned['variants_text'] = ', '.join(
                        f"{v.get('weight')}: {int(v.get('price')) if float(v.get('price', 0)).is_integer() else v.get('price')}"
                        + (f": {int(v.get('discount_price')) if float(v.get('discount_price', 0)).is_integer() else v.get('discount_price')}" if v.get('discount_price') is not None else "")
                        for v in parsed_variants if v.get('weight') and v.get('price')
                    )
                    cleaned['variants'] = parsed_variants
                    if parsed_variants[0].get('price'):
                        cleaned['price'] = Decimal(str(parsed_variants[0]['price']))
                        effective_price = cleaned['price']
                    if parsed_variants[0].get('discount_price') and not data.get('discount_price', '').strip():
                        cleaned['discount_price'] = Decimal(str(parsed_variants[0]['discount_price']))
                        effective_price = cleaned['discount_price']
                    if not data.get('unit', '').strip() and parsed_variants[0].get('weight'):
                        cleaned['weight'] = parsed_variants[0]['weight']

        next_day_text = data.get('is_next_day_delivery', '').strip()
        if next_day_text:
            try:
                cleaned['is_next_day_delivery'] = _parse_bool(next_day_text)
            except ValueError as exc:
                result.add_error('is_next_day_delivery', str(exc))
        elif not is_update:
            cleaned['is_next_day_delivery'] = False

        # ---- price ----------------------------------------------------------------------------
        current_product = existing_by_id.get(result.existing_id) if is_update else None
        price_text = data.get('price', '').strip()

        # For updates, use the existing price if no new price or variant price is supplied.
        if not price_text and effective_price is None and current_product is not None:
            effective_price = current_product.price
        if price_text:
            try:
                cleaned['price'] = _parse_decimal(price_text, 'price', Decimal('99999999.99'))
                effective_price = cleaned['price']
            except ValueError as exc:
                result.add_error('price', str(exc))
        elif 'price' in cleaned:
            effective_price = cleaned['price']
        elif not is_update:
            result.add_error('price', 'is required (or provide variants)')

        discount_text = data.get('discount_price', '').strip()
        if discount_text:
            if discount_text.lower() in ('0', '0.0', '0.00', 'none', '-'):
                if is_update:
                    cleaned['discount_price'] = None     # explicit "remove the discount"
            else:
                try:
                    discount = _parse_decimal(discount_text, 'discount_price', Decimal('99999999.99'))
                except ValueError as exc:
                    result.add_error('discount_price', str(exc))
                else:
                    if effective_price is not None and discount >= effective_price:
                        result.add_error('discount_price', 'must be lower than the price')
                    else:
                        cleaned['discount_price'] = discount
        elif 'price' in cleaned and current_product and current_product.discount_price is not None \
                and current_product.discount_price >= cleaned['price']:
            result.add_error('discount_price', 'the existing discount price would be higher than the new price - set a new discount price (or 0 to remove it)')

        # ---- stock / unit ----------------------------------------------------------------------
        stock_text = data.get('stock_quantity', '').strip()
        if stock_text:
            try:
                cleaned['stock'] = _parse_decimal(stock_text, 'stock_quantity', Decimal('99999999.99'), allow_zero=True, places=2)
            except ValueError as exc:
                result.add_error('stock_quantity', str(exc))
        elif not is_update:
            cleaned['stock'] = Decimal('0.00')

        unit_text = data.get('unit', '').strip()
        if unit_text:
            if len(unit_text) > 50:
                result.add_error('unit', 'is longer than 50 characters')
            else:
                cleaned['weight'] = unit_text
        elif not is_update and 'weight' not in cleaned:
            cleaned['weight'] = '1 unit'

        # ---- optional fields ---------------------------------------------------------------------
        description = data.get('description', '').strip()
        if description:
            cleaned['description'] = description
        elif not is_update and cleaned.get('name'):
            cleaned['description'] = cleaned['name']

        active_text = data.get('is_active', '').strip()
        if active_text:
            try:
                cleaned['is_active'] = _parse_bool(active_text)
            except ValueError as exc:
                result.add_error('is_active', str(exc))
        elif not is_update:
            cleaned['is_active'] = True

        gst_text = data.get('gst_rate', '').strip()
        if gst_text:
            try:
                cleaned['gst_rate'] = _parse_decimal(gst_text, 'gst_rate', Decimal('100'), allow_zero=True)
            except ValueError as exc:
                result.add_error('gst_rate', str(exc))
        elif not is_update:
            cleaned['gst_rate'] = Decimal('0.00')

        limit_text = data.get('discount_limit', '').strip()
        if limit_text:
            try:
                cleaned['discount_limit'] = _parse_int(limit_text, maximum=10 ** 6)
            except ValueError as exc:
                result.add_error('discount_limit', str(exc))

        barcode = data.get('barcode', '').strip()
        if barcode:
            if len(barcode) > 100:
                result.add_error('barcode', 'is longer than 100 characters')
            else:
                owner = barcodes_in_db.get(barcode)
                if (owner and owner != result.existing_id) or barcode in seen_barcodes:
                    result.add_error('barcode', 'is already used by another product' if owner else f'duplicate of row {seen_barcodes[barcode]} in this file')
                else:
                    seen_barcodes[barcode] = row_number
                    cleaned['barcode'] = barcode

        # Multiple image URLs support (separated by comma, pipe, semicolon, or newline)
        image_url_raw = data.get('image_url', '').strip()
        if image_url_raw:
            urls, err = _parse_image_urls(image_url_raw)
            if err:
                result.add_error('image_url', err)
            else:
                cleaned['image_urls'] = urls
                cleaned['image_url'] = urls[0] if urls else ''

        # ---- duplicate protection for rows without any identifier ----------------------------------
        if result.action == 'create' and not sku and not raw_id and cleaned.get('name') and category_obj is not None:
            key = _name_key(cleaned['name'], category_obj.id, cleaned.get('weight', ''))
            if key in existing_name_keys:
                result.add_error('name', 'a product with the same name, category and unit already exists - add a SKU (or id) and use update mode to change it')
            elif key in seen_name_keys:
                result.add_error('name', f'duplicate of row {seen_name_keys[key]} in this file')
            else:
                seen_name_keys[key] = row_number
        elif result.action == 'create' and not sku and not raw_id and cleaned.get('name') and pending_main:
            key = _name_key(cleaned['name'], 'new:' + pending_main.lower(), cleaned.get('weight', ''))
            if key in seen_name_keys:
                result.add_error('name', f'duplicate of row {seen_name_keys[key]} in this file')
            else:
                seen_name_keys[key] = row_number

    return results


def summarise(results, ignored_columns=None):
    valid = [r for r in results if r.valid]
    invalid = [r for r in results if r.errors and not r.ignored]
    new_mains = {r.new_category.lower() for r in valid if r.new_category}
    new_subs = {(r.cleaned.get('_new_category', '').lower(), r.new_subcategory.lower()) for r in valid if r.new_subcategory}
    return {
        'total_rows': len(results) - sum(1 for r in results if r.ignored),
        'valid_rows': len(valid),
        'invalid_rows': len(invalid),
        'ignored_rows': sum(1 for r in results if r.ignored),
        'to_create': sum(1 for r in valid if r.action == 'create'),
        'to_update': sum(1 for r in valid if r.action == 'update'),
        'categories_to_create': len(new_mains) + len(new_subs),
        'rows_with_warnings': sum(1 for r in valid if r.warnings),
        'ignored_columns': ignored_columns or [],
    }


# --------------------------------------------------------------------------- commit
def _unique_slug(model, base, exclude_pk=None):
    base = slugify(base) or 'item'
    slug, counter = base, 1
    while model.objects.filter(slug=slug).exclude(pk=exclude_pk).exists():
        slug = f'{base}-{counter}'
        counter += 1
    return slug


def commit_rows(results, error_policy='abort', create_categories=False):
    """
    Writes the valid rows. Returns dict(created, updated, failed, imported, failures, aborted).
    * error_policy 'abort': if ANY row is invalid (or fails), nothing is written.
    * error_policy 'skip' : valid rows are written; invalid rows are reported and skipped.
    """
    if error_policy not in ERROR_POLICIES:
        raise BulkImportFileError(f"Invalid error policy '{error_policy}'.")

    invalid = [r for r in results if r.errors and not r.ignored]
    valid = [r for r in results if r.valid]

    if invalid and error_policy == 'abort':
        return {'created': 0, 'updated': 0, 'failed': len(invalid), 'imported': False, 'aborted': True, 'failures': []}
    if not valid:
        return {'created': 0, 'updated': 0, 'failed': len(invalid), 'imported': False, 'aborted': False, 'failures': []}

    created = updated = 0
    failures = []

    with transaction.atomic():
        # ---- categories explicitly approved by the admin ----------------------------------------
        new_main_cache, new_sub_cache = {}, {}
        if create_categories:
            for r in valid:
                if r.new_category and r.new_category.lower() not in new_main_cache:
                    existing = Category.objects.filter(parent__isnull=True, name__iexact=r.new_category).first()
                    new_main_cache[r.new_category.lower()] = existing or Category.objects.create(
                        name=r.new_category, slug=_unique_slug(Category, r.new_category))
            for r in valid:
                if r.new_subcategory:
                    main_name = (r.cleaned.get('_new_category') or '').lower()
                    parent = new_main_cache.get(main_name)
                    if parent is None and r.cleaned.get('category_id'):
                        parent = Category.objects.get(pk=r.cleaned['category_id'])
                    if parent is None:
                        continue
                    key = (str(parent.id), r.new_subcategory.lower())
                    if key not in new_sub_cache:
                        existing = Category.objects.filter(parent=parent, name__iexact=r.new_subcategory).first()
                        new_sub_cache[key] = existing or Category.objects.create(
                            name=r.new_subcategory, parent=parent, slug=_unique_slug(Category, r.new_subcategory))

        # ---- rows --------------------------------------------------------------------------------------
        for r in valid:
            try:
                with transaction.atomic():   # savepoint per row
                    fields = {k: v for k, v in r.cleaned.items() if not k.startswith('_') and k not in ('image_url', 'image_urls')}

                    if r.cleaned.get('_new_category'):
                        fields['category_id'] = new_main_cache[r.cleaned['_new_category'].lower()].id
                    if r.cleaned.get('_new_subcategory'):
                        parent_id = fields.get('category_id')
                        if parent_id is None and r.existing_id:
                            parent_id = Product.objects.values_list('category_id', flat=True).get(pk=r.existing_id)
                        fields['subcategory_id'] = new_sub_cache[(str(parent_id), r.cleaned['_new_subcategory'].lower())].id

                    if r.action == 'create':
                        product = Product(**fields)
                        product.save()
                        image_urls = r.cleaned.get('image_urls', [])
                        for idx, url in enumerate(image_urls):
                            ProductImage.objects.create(product=product, image=url, is_primary=(idx == 0))
                        created += 1
                    else:
                        product = Product.objects.get(pk=r.existing_id)
                        for key, value in fields.items():
                            setattr(product, key, value)
                        product.save()
                        image_urls = r.cleaned.get('image_urls', [])
                        if image_urls:
                            existing_imgs = set(product.images.values_list('image', flat=True))
                            has_primary = product.images.filter(is_primary=True).exists()
                            for idx, url in enumerate(image_urls):
                                if url not in existing_imgs:
                                    is_p = (idx == 0 and not has_primary)
                                    ProductImage.objects.create(product=product, image=url, is_primary=is_p)
                                    has_primary = has_primary or is_p
                        updated += 1
            except Exception as exc:  # noqa: BLE001 - report any row failure, never crash the whole request
                failures.append({'row': r.row, 'messages': [f'Could not save this row: {exc}']})

        if failures and error_policy == 'abort':
            transaction.set_rollback(True)
            return {'created': 0, 'updated': 0, 'failed': len(failures) + len(invalid), 'imported': False,
                    'aborted': True, 'failures': failures}

    return {'created': created, 'updated': updated, 'failed': len(invalid) + len(failures),
            'imported': bool(created or updated), 'aborted': False, 'failures': failures}


# --------------------------------------------------------------------------- reporting
def _csv_safe(value):
    """Neutralise spreadsheet formula injection in text we send back to the admin."""
    text = '' if value is None else str(value)
    if text[:1] in ('=', '+', '-', '@', '\t', '\r'):
        return "'" + text
    return text


def build_error_report_csv(results, extra_failures=None):
    columns = [c for c in EXPORT_COLUMNS]
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(['row'] + columns + ['errors'])
    for r in results:
        if r.errors and not r.ignored:
            writer.writerow([r.row] + [_csv_safe(r.data.get(c, '')) for c in columns] +
                            [_csv_safe('; '.join(f'{k}: {v}' for k, v in r.errors.items()))])
    for failure in extra_failures or []:
        writer.writerow([failure['row']] + [''] * len(columns) + [_csv_safe('; '.join(failure['messages']))])
    return buffer.getvalue()


def serialise_results(results):
    errors = [{
        'row': r.row,
        'name': r.data.get('name', ''),
        'sku': r.data.get('sku', ''),
        'fields': r.errors,
        'messages': [f'{k}: {v}' for k, v in r.errors.items()],
    } for r in results if r.errors and not r.ignored]
    warnings = [{'row': r.row, 'name': r.data.get('name', ''), 'messages': r.warnings}
                for r in results if r.valid and r.warnings]
    preview = [{
        'row': r.row, 'action': r.action, 'name': r.cleaned.get('name', ''), 'sku': r.cleaned.get('sku', ''),
        'category': r.data.get('category', ''), 'subcategory': r.data.get('subcategory', ''),
        'price': str(r.cleaned['price']) if 'price' in r.cleaned else '',
        'stock': str(r.cleaned.get('stock', '')),
        'stock_unit': r.cleaned.get('stock_unit', 'pcs'),
        'variants': r.cleaned.get('variants_text', ''),
        'images_count': len(r.cleaned.get('image_urls', [])),
    } for r in results if r.valid][:25]
    return {
        'errors': errors[:MAX_ERRORS_IN_RESPONSE],
        'errors_truncated': len(errors) > MAX_ERRORS_IN_RESPONSE,
        'warnings': warnings[:MAX_ERRORS_IN_RESPONSE],
        'preview': preview,
    }