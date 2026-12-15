const WISHLIST_KEY = 'qiyam_wishlist';

export const getWishlist = () => {
  try {
    const data = localStorage.getItem(WISHLIST_KEY);
    return data ? JSON.parse(data) : [];
  } catch (err) {
    console.error('Error loading wishlist:', err);
    return [];
  }
};

export const isInWishlist = (productId) => {
  const list = getWishlist();
  return list.some((item) => item.id === productId);
};

export const toggleWishlist = (product) => {
  const list = getWishlist();
  const exists = list.some((item) => item.id === product.id);

  let updatedList;
  if (exists) {
    updatedList = list.filter((item) => item.id !== product.id);
  } else {
    updatedList = [...list, product];
  }

  try {
    localStorage.setItem(WISHLIST_KEY, JSON.stringify(updatedList));
  } catch (err) {
    console.error('Error saving wishlist:', err);
  }

  // Dispatch custom window event so other components (like navbar badge) update automatically
  window.dispatchEvent(new Event('wishlistUpdated'));

  return !exists; // Returns true if added, false if removed
};