import React, { useState, useEffect } from 'react';
import { FiHeart, FiTrash2, FiShoppingBag } from 'react-icons/fi';
import { getWishlist,toggleWishlist } from '../utils/wishlist';
import { ProductCard } from '../components/products/ProductCard';
import { BackButton } from '../components/common/BackButton';

export default function WishlistPage() {
  const [items, setItems] = useState([]);

  const loadItems = () => {
    setItems(getWishlist());
  };

  useEffect(() => {
    loadItems();
    window.addEventListener('wishlistUpdated', loadItems);
    return () => window.removeEventListener('wishlistUpdated', loadItems);
  }, []);

  const handleClear = () => {
    localStorage.removeItem('qiyam_wishlist');
    window.dispatchEvent(new Event('wishlistUpdated'));
  };

  return (
    <div className="min-h-screen bg-gray-50 p-4 font-poppins max-w-4xl mx-auto space-y-6 pb-36 sm:pb-10">
      <div className="flex items-center justify-between border-b border-gray-100 pb-4">
        <div className="flex items-center gap-3">
          <BackButton />
          <div>
            <h1 className="text-xl font-black text-gray-800 flex items-center gap-2">
              <FiHeart className="text-rose-500" /> My Wishlist
            </h1>
            <p className="text-xs text-gray-400 mt-0.5">{items.length} saved products</p>
          </div>
        </div>

        {items.length > 0 && (
          <button
            onClick={handleClear}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 text-rose-600 font-bold text-xs rounded-xl border border-rose-100 hover:bg-rose-100 transition cursor-pointer"
          >
            <FiTrash2 /> Clear All
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <div className="text-center py-16 space-y-3">
          <div className="w-16 h-16 bg-rose-50 text-rose-400 rounded-full flex items-center justify-center text-2xl mx-auto">
            <FiHeart />
          </div>
          <h2 className="text-sm font-bold text-gray-700">Your wishlist is empty</h2>
          <p className="text-xs text-gray-400">Save items you like by tapping the heart icon on any product.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {items.map((product) => (
            <ProductCard key={product.id} product={product} variant="grid" />
          ))}
        </div>
      )}
    </div>
  );
}