"""Turn an admin's "where should this open?" choice into a path or URL (shared by custom notifications)."""
import re

LINK_NONE, LINK_CATEGORY, LINK_PRODUCT, LINK_PAGE, LINK_URL = 'NONE', 'CATEGORY', 'PRODUCT', 'PAGE', 'URL'
LINK_CHOICES = [
    (LINK_NONE, 'Open the notifications list'),
    (LINK_CATEGORY, 'Category / subcategory'),
    (LINK_PRODUCT, 'Product'),
    (LINK_PAGE, 'App page'),
    (LINK_URL, 'Web address'),
]
PAGE_PATH_RE = re.compile(r'^/[A-Za-z0-9/_\-.?=&%#]*$')
URL_RE = re.compile(r'^https?://\S+$', re.IGNORECASE)


def resolve_link(link_type, category=None, product=None, link_value=''):
    """Return the path/URL a tap should open ('/notifications' when nothing was chosen)."""
    if link_type == LINK_CATEGORY and category is not None:
        if category.parent_id:
            return f'/shop?category={category.parent.slug}&subcategory={category.slug}'
        return f'/shop?category={category.slug}'
    if link_type == LINK_PRODUCT and product is not None:
        return f'/product/{product.slug}'
    if link_type in (LINK_PAGE, LINK_URL) and link_value:
        return link_value
    return '/notifications'


def validate_link(link_type, category, product, link_value):
    """Returns a dict of field -> message (empty when the combination is valid)."""
    errors = {}
    value = (link_value or '').strip()
    if link_type == LINK_CATEGORY and category is None:
        errors['category'] = 'Choose the category or subcategory to open.'
    elif link_type == LINK_PRODUCT and product is None:
        errors['product'] = 'Choose the product to open.'
    elif link_type == LINK_PAGE and (not PAGE_PATH_RE.match(value) or value.startswith('//')):
        errors['link_value'] = 'Enter an app page path that starts with / (for example /shop or /wallet).'
    elif link_type == LINK_URL and (not URL_RE.match(value) or len(value) > 500):
        errors['link_value'] = 'Enter a full web address starting with http:// or https://.'
    return errors