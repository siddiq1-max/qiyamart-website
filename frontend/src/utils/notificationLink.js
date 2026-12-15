// Where a tapped notification should open. Links come from the server (admin-chosen or defaults) and are
// only ever an app path ("/shop?category=dairy") or a web address - anything else is ignored.

export const safeLink = (link) => {
  if (typeof link !== 'string') return '';
  const value = link.trim();
  if (/^https?:\/\/\S+$/i.test(value)) return value;
  if (value.startsWith('/') && !value.startsWith('//')) return value;
  return '';
};

export const openNotificationLink = (navigate, link, fallback = '/notifications') => {
  const target = safeLink(link) || fallback;
  if (/^https?:\/\//i.test(target)) {
    try {
      const url = new URL(target);
      if (url.origin === window.location.origin) {
        navigate(`${url.pathname}${url.search}${url.hash}`);   // a link to this same site stays inside the app
        return;
      }
    } catch {
      /* fall through to opening it as an external address */
    }
    window.open(target, '_blank', 'noopener,noreferrer');
    return;
  }
  navigate(target);
};