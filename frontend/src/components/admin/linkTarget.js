// Constants and helpers for the "when tapped, open..." destination chooser (LinkTargetPicker).

export const PAGE_OPTIONS = [
  ['/', 'Home'],
  ['/shop', 'All categories'],
  ['/orders', 'My orders'],
  ['/wishlist', 'Wishlist'],
  ['/wallet', 'Wallet'],
  ['/addresses', 'Saved addresses'],
  ['/support', 'Help & support'],
  ['/profile', 'Profile'],
];

export const LINK_TYPES = [
  ['NONE', 'Just open the notifications list'],
  ['CATEGORY', 'A category or subcategory'],
  ['PRODUCT', 'A product'],
  ['PAGE', 'A page in the app'],
  ['URL', 'A web address'],
];

export const EMPTY_TARGET = { link_type: 'NONE', category: '', product: '', productName: '', productSlug: '', pageChoice: '/shop', link_value: '' };

/** Fields to send to the API for a picked destination. */
export const targetPayload = (t) => ({
  link_type: t.link_type,
  category: t.link_type === 'CATEGORY' ? t.category || null : null,
  product: t.link_type === 'PRODUCT' ? t.product || null : null,
  link_value: t.link_type === 'PAGE' ? (t.pageChoice === 'custom' ? t.link_value.trim() : t.pageChoice)
    : t.link_type === 'URL' ? t.link_value.trim() : '',
});

/** Human-readable path a tap will open (for previews). */
export const describeTarget = (t, categories) => {
  if (t.link_type === 'CATEGORY' && t.category) {
    const cat = categories.find((c) => c.id === t.category);
    if (!cat) return '';
    const parent = cat.parent ? categories.find((c) => c.id === cat.parent) : null;
    return parent ? `/shop?category=${parent.slug}&subcategory=${cat.slug}` : `/shop?category=${cat.slug}`;
  }
  if (t.link_type === 'PRODUCT' && t.product) return t.productSlug ? `/product/${t.productSlug}` : t.productName;
  if (t.link_type === 'PAGE') return t.pageChoice === 'custom' ? t.link_value : t.pageChoice;
  if (t.link_type === 'URL') return t.link_value;
  return '/notifications';
};