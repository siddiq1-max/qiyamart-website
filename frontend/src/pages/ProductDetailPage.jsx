import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { 
  updateCartThunk, 
  fetchCartThunk, 
  selectCartItems 
} from '../redux/cartSlice';
import { FiArrowLeft, FiStar, FiPlus, FiMinus, FiShoppingBag, FiTruck } from 'react-icons/fi';
import api from '../services/api';
import { showConfirm, showSuccess, showError } from '../context/PopupContext';

// Review & Card Components
import RatingSummary from '../components/reviews/RatingSummary';
import ReviewCard from '../components/reviews/ReviewCard';
import WriteReviewModal from '../components/reviews/WriteReviewModal';

export const ProductDetailPage = () => {
  const { slug } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();

  const [product, setProduct] = useState(null);
  const [recommended, setRecommended] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedImage, setSelectedImage] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isUpdatingCart, setIsUpdatingCart] = useState(false);
  const [selectedVariantIndex, setSelectedVariantIndex] = useState(0);

  // Reviews state
  const [reviews, setReviews] = useState([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [sortOption, setSortOption] = useState('newest');
  const [isWriteModalOpen, setIsWriteModalOpen] = useState(false);

  // Current User ID extraction
  const user = JSON.parse(localStorage.getItem('user') || '{}');

  // Access cart items directly using slice selector
  const cartItems = useSelector(selectCartItems) || [];

  // Fetch Reviews list
  const fetchReviews = async (productSlug, sort = 'newest') => {
    try {
      setReviewsLoading(true);
      const res = await api.get(`/reviews/products/${productSlug}/`, {
        params: { sort }
      });
      setReviews(res.data || []);
    } catch (err) {
      console.error('Error fetching reviews:', err);
    } finally {
      setReviewsLoading(false);
    }
  };

  // Initial fetch for product details & cart state
  useEffect(() => {
    const fetchProductData = async () => {
      try {
        setLoading(true);
        setError(null);

        const response = await api.get(`/catalog/products/${slug}/`, { params: { storefront: 'true' } });
        const productData = response.data;
        if (!productData || productData.is_active === false) {
          setError('This product is currently unavailable.');
          setProduct(null);
          return;
        }
        setProduct(productData);
        setSelectedVariantIndex(0);

        fetchReviews(slug, sortOption);
        dispatch(fetchCartThunk());

        // Similar products
        try {
          const recRes = await api.get(`/catalog/products/${slug}/related/`, { params: { limit: 24, storefront: 'true' } });
          const recList = Array.isArray(recRes.data) ? recRes.data : recRes.data?.results || [];
          setRecommended(recList.filter((p) => p.is_active !== false));
        } catch (recErr) {
          console.error('Failed to load similar products:', recErr);
          setRecommended([]);
        }
      } catch (err) {
        console.error('Error loading product details:', err);
        setError('Failed to load product details.');
      } finally {
        setLoading(false);
      }
    };

    if (slug) {
      fetchProductData();
      window.scrollTo(0, 0);
    }
  }, [slug, dispatch]);

  const imagesList = product?.images && product.images.length > 0 
    ? product.images 
    : (product?.image ? [{ image: product.image }] : []);

  // Related-product serializers may return image, image_url, thumbnail, or
  // an images array. Resolve all supported shapes and absolute media URLs.
  const getRecommendedImage = (item) => {
    const firstImage = Array.isArray(item?.images) ? item.images[0] : null;
    let imageValue = item?.image_url || item?.image || item?.thumbnail ||
      firstImage?.image_url || firstImage?.image || firstImage?.url || firstImage;

    if (imageValue && typeof imageValue === 'object') {
      imageValue = imageValue.url || imageValue.src || imageValue.image || '';
    }
    if (typeof imageValue !== 'string' || !imageValue.trim()) return '';

    const imagePath = imageValue.trim();
    if (/^(https?:)?\/\//i.test(imagePath) || /^(data:|blob:)/i.test(imagePath)) {
      return imagePath;
    }

    const apiBase = api?.defaults?.baseURL || window.location.origin;
    try {
      const apiOrigin = new URL(apiBase, window.location.origin).origin;
      return new URL(imagePath.startsWith('/') ? imagePath : `/${imagePath}`, apiOrigin).href;
    } catch {
      return imagePath.startsWith('/') ? imagePath : `/${imagePath}`;
    }
  };

  // Auto-slide effect for primary product gallery when hovered
  useEffect(() => {
    let interval;
    if (isHovered && imagesList.length > 1) {
      interval = setInterval(() => {
        setSelectedImage((prevIndex) => (prevIndex + 1) % imagesList.length);
      }, 1200);
    }

    return () => clearInterval(interval);
  }, [isHovered, imagesList.length]);

  const hasVariants = Boolean(product?.variants && Array.isArray(product.variants) && product.variants.length > 0);
  const activeVariant = hasVariants ? product.variants[selectedVariantIndex] : null;

  // Handle Review Sort change
  const handleSortChange = (e) => {
    const newSort = e.target.value;
    setSortOption(newSort);
    if (slug) {
      fetchReviews(slug, newSort);
    }
  };

  // Handle Helpful Vote
  const handleHelpfulClick = async (reviewId) => {
    try {
      await api.post(`/reviews/${reviewId}/helpful/`);
      fetchReviews(slug, sortOption);
    } catch (err) {
      console.error('Failed to vote review:', err);
    }
  };

  // Handle Delete Own Review
  const handleDeleteReview = async (reviewId) => {
    const confirmed = await showConfirm({
      title: 'Delete Review?',
      message: 'Are you sure you want to delete your review?',
      confirmText: 'Delete',
      cancelText: 'Cancel',
      isDestructive: true,
    });
    if (!confirmed) return;
    try {
      await api.delete(`/reviews/${reviewId}/`);
      fetchReviews(slug, sortOption);
    } catch (err) {
      console.error('Failed to delete review:', err);
    }
  };

  const cartItem = product
    ? cartItems.find((item) => 
        String(item.product?.id) === String(product.id) &&
        (!hasVariants || String(item.variant_weight || '').trim().toLowerCase() === String(activeVariant?.weight || '').trim().toLowerCase())
      )
    : null;
    
  const currentQuantity = cartItem ? cartItem.quantity : 0;

  const currentPrice = activeVariant 
    ? (activeVariant.discount_price || activeVariant.price)
    : (product?.discount_price || product?.price);

  const currentOriginalPrice = activeVariant 
    ? (activeVariant.discount_price ? activeVariant.price : null)
    : (product?.discount_price ? product?.price : null);

  const currentWeight = activeVariant ? activeVariant.weight : (product?.weight || '1 unit');

  const handleCartAction = async (actionType, targetProductId = product.id) => {
    if (isUpdatingCart) return;
    setIsUpdatingCart(true);

    try {
      await dispatch(updateCartThunk({ 
        productId: targetProductId, 
        action: actionType,
        product,
        variantWeight: activeVariant?.weight || '',
        variantPrice: activeVariant?.discount_price
          ? Number(activeVariant.discount_price)
          : activeVariant?.price ? Number(activeVariant.price) : undefined,
      })).unwrap();
    } catch (err) {
      console.error(`Failed to execute cart action (${actionType}):`, err);
      dispatch(fetchCartThunk());
    } finally {
      setIsUpdatingCart(false);
    }
  };

  const handleRecommendedCartAction = async (actionType, recommendedProduct) => {
    try {
      const recFirstVar = recommendedProduct.variants?.[0];
      await dispatch(updateCartThunk({
        productId: recommendedProduct.id,
        action: actionType,
        product: recommendedProduct,
        variantWeight: recFirstVar?.weight || '',
        variantPrice: recFirstVar?.discount_price
          ? Number(recFirstVar.discount_price)
          : recFirstVar?.price ? Number(recFirstVar.price) : undefined,
      })).unwrap();
    } catch (err) {
      console.error(`Failed to update similar product cart (${actionType}):`, err);
      dispatch(fetchCartThunk());
    }
  };

  const handleAddToCart = () => handleCartAction('ADD');
  const handleIncreaseQuantity = () => handleCartAction('INCREMENT');
  const handleDecreaseQuantity = () => handleCartAction('DECREMENT');

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center font-poppins p-4">
        <div className="bg-white p-8 rounded-2xl border border-gray-100 text-center max-w-sm w-full shadow-sm">
          <div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Loading product details...</p>
        </div>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center font-poppins p-4">
        <div className="bg-rose-50 border border-rose-200 text-rose-600 p-6 rounded-2xl text-center max-w-md w-full shadow-sm">
          <p className="text-sm font-bold mb-3">{error || 'Product unavailable'}</p>
          <button 
            onClick={() => navigate('/')} 
            className="text-xs bg-rose-600 text-white px-5 py-2.5 rounded-xl font-bold hover:bg-rose-700 transition"
          >
            ← Back to Storefront
          </button>
        </div>
      </div>
    );
  }

  const displayCategory = product.category_detail?.name || 'General';
  const stockVal = Number(product.stock || 0);

  return (
    <div className="min-h-screen bg-gray-50 font-poppins pb-36 sm:pb-8">
      {/* Header */}
      <div className="bg-white border-b border-gray-100 sticky top-0 z-30 px-4 py-3 shadow-sm">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <button 
            onClick={() => navigate(-1)} 
            className="p-2 rounded-xl bg-gray-50 hover:bg-gray-100 text-gray-700 transition cursor-pointer"
          >
            <FiArrowLeft className="text-lg" />
          </button>
          <h2 className="text-xs font-bold text-gray-800 truncate max-w-[200px]">{product.name}</h2>
          <div className="w-8" />
        </div>
      </div>

      <div className="max-w-4xl mx-auto p-4 sm:p-8 space-y-8">
        {/* Breadcrumb: Home / Category / Subcategory / Product */}
        <nav
          aria-label="Breadcrumb"
          className="relative z-10 text-[11px] font-semibold text-gray-400 flex flex-wrap items-center gap-x-1.5 px-6 sm:px-8 pb-1"
        >
          <Link to="/" className="hover:text-emerald-600">Home</Link>
          {product.category_detail && (
            <>
              <span>/</span>
              <Link to={`/shop?category=${encodeURIComponent(product.category_detail.slug)}`} className="hover:text-emerald-600">
                {product.category_detail.name}
              </Link>
            </>
          )}
          {product.subcategory_detail && (
            <>
              <span>/</span>
              <Link 
                to={`/shop?category=${encodeURIComponent(product.category_detail?.slug || '')}&subcategory=${encodeURIComponent(product.subcategory_detail.slug)}`} 
                className="hover:text-emerald-600"
              >
                {product.subcategory_detail.name}
              </Link>
            </>
          )}
          <span>/</span>
          <span className="text-gray-600 truncate max-w-[220px]">{product.name}</span>
        </nav>

        {/* Main Product Card */}
        <div className="bg-white rounded-3xl p-6 border border-gray-100 shadow-sm grid grid-cols-1 md:grid-cols-2 gap-8">
          
          {/* Gallery View with Hover Slide */}
          <div 
            className="space-y-4"
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
          >
            <div className="aspect-square bg-gray-50 rounded-2xl overflow-hidden flex items-center justify-center border border-gray-100 relative">
              {imagesList.length > 0 ? (
                <img 
                  src={imagesList[selectedImage]?.image} 
                  alt={product.name} 
                  className="w-full h-full object-cover transition-all duration-300" 
                />
              ) : (
                <span className="text-6xl">📦</span>
              )}

              {product.discount_percentage > 0 && !hasVariants && (
                <span className="absolute top-3 left-3 bg-emerald-500 text-white text-[10px] font-black px-2.5 py-1 rounded-lg uppercase tracking-wider">
                  {product.discount_percentage}% OFF
                </span>
              )}
            </div>

            {imagesList.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {imagesList.map((img, idx) => (
                  <button
                    key={idx}
                    onClick={() => setSelectedImage(idx)}
                    className={`w-16 h-16 rounded-xl border-2 overflow-hidden bg-gray-50 transition cursor-pointer ${
                      selectedImage === idx ? 'border-emerald-500 scale-95' : 'border-gray-100 opacity-70'
                    }`}
                  >
                    <img src={img.image} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Details & Cart Controls */}
          <div className="flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 mb-2 flex-wrap">
                <span className="bg-emerald-50 text-emerald-600 text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider">
                  {displayCategory}
                </span>
                <span className="flex items-center gap-1 text-xs font-bold text-amber-500">
                  <FiStar className="fill-amber-500" /> {product.average_rating || product.rating || '5.0'}
                </span>
                {product.is_next_day_delivery && (
                  <span className="bg-blue-600 text-white text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider flex items-center gap-1">
                    <FiTruck /> Next Day Delivery
                  </span>
                )}
              </div>

              <h1 className="text-xl sm:text-2xl font-black text-gray-800 leading-tight">{product.name}</h1>

              {/* Variants Selector */}
              {hasVariants ? (
                <div className="mt-4">
                  <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wider mb-2">Select Variant / Quantity</p>
                  <div className="flex items-center gap-2 flex-wrap">
                    {product.variants.map((v, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setSelectedVariantIndex(i)}
                        className={`rounded-xl border px-3.5 py-2 text-left transition cursor-pointer ${
                          selectedVariantIndex === i
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-900 shadow-sm'
                            : 'border-gray-200 bg-white hover:border-emerald-300 text-gray-700'
                        }`}
                      >
                        <span className="block text-xs font-bold">{v.weight}</span>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="text-xs font-black text-emerald-600">
                            ₹{v.discount_price ? v.discount_price : v.price}
                          </span>
                          {v.discount_price && (
                            <span className="text-[10px] text-gray-400 line-through">
                              ₹{v.price}
                            </span>
                          )}
                          {v.discount_price && Number(v.price) > Number(v.discount_price) && (
                            <span className="text-[8px] bg-emerald-100 text-emerald-800 font-black px-1 rounded">
                              {Math.round(((Number(v.price) - Number(v.discount_price)) / Number(v.price)) * 100)}% OFF
                            </span>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="mt-3">
                  <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wider mb-1.5">Unit</p>
                  <span className="inline-block rounded-xl border border-emerald-500 bg-emerald-50/60 px-4 py-2 text-left">
                    <span className="block text-xs font-semibold text-gray-700">{currentWeight}</span>
                    <span className="block text-xs font-black text-gray-900">₹{currentPrice}</span>
                  </span>
                </div>
              )}

              {/* Price display */}
              <div className="mt-4 flex items-baseline gap-2">
                <span className="text-2xl font-black text-gray-900">₹{currentPrice}</span>
                {currentOriginalPrice && (
                  <span className="text-xs text-gray-400 line-through">₹{currentOriginalPrice}</span>
                )}
                {product.stock_unit && stockVal > 0 && (
                  <span className="text-xs text-gray-500 font-medium ml-2">
                    (Stock: {stockVal} {product.stock_unit} remaining)
                  </span>
                )}
              </div>


              <div className="mt-6 border-t border-gray-100 pt-4">
                <h3 className="text-xs font-bold text-gray-800 uppercase tracking-wider mb-1">Product Info</h3>
                <p className="text-xs text-gray-500 leading-relaxed">{product.description || 'Fresh quality product sourced for store customers.'}</p>
              </div>
            </div>

            {/* DYNAMIC TOGGLE BUTTON */}
            <div className="mt-8 pt-4 border-t border-gray-100">
              {currentQuantity === 0 ? (
                <button 
                  onClick={handleAddToCart}
                  disabled={isUpdatingCart || stockVal <= 0}
                  className="w-full py-3.5 px-6 rounded-2xl text-xs font-bold bg-emerald-500 hover:bg-emerald-600 text-white shadow-lg shadow-emerald-500/20 transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <FiShoppingBag className="text-base" />
                  {isUpdatingCart ? 'Adding...' : stockVal <= 0 ? 'Out of Stock' : `Add to Cart (${currentWeight} - ₹${parseFloat(currentPrice).toFixed(0)})`}
                </button>
              ) : (
                <div className={`w-full py-2 px-4 rounded-2xl bg-emerald-500 text-white shadow-lg shadow-emerald-500/20 flex items-center justify-between transition ${isUpdatingCart ? 'opacity-80' : ''}`}>
                  <button 
                    onClick={handleDecreaseQuantity}
                    disabled={isUpdatingCart}
                    className="p-2 hover:bg-emerald-600 rounded-xl transition cursor-pointer disabled:cursor-not-allowed"
                  >
                    <FiMinus className="text-sm font-bold" />
                  </button>

                  <div className="text-center">
                    <span className="text-sm font-black">{currentQuantity} in Cart</span>
                    <span className="block text-[10px] text-emerald-100 font-bold">
                      {currentWeight} • ₹{(currentPrice * currentQuantity).toFixed(0)}
                    </span>
                  </div>

                  <button 
                    onClick={handleIncreaseQuantity}
                    disabled={isUpdatingCart}
                    className="p-2 hover:bg-emerald-600 rounded-xl transition cursor-pointer disabled:cursor-not-allowed"
                  >
                    <FiPlus className="text-sm font-bold" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Similar products */}
        {recommended.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-end justify-between gap-3">
              <div>
                <h2 className="text-lg sm:text-xl font-black text-gray-900">Similar products</h2>
                <p className="text-xs text-gray-500 mt-1">You may also like these products</p>
              </div>
              <Link
                to={
                  product.subcategory_detail && product.category_detail
                    ? `/shop?category=${encodeURIComponent(product.category_detail.slug)}&subcategory=${encodeURIComponent(product.subcategory_detail.slug)}`
                    : product.category_detail
                      ? `/shop?category=${encodeURIComponent(product.category_detail.slug)}`
                      : '/shop'
                }
                className="text-xs font-bold text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
              >
                View all
              </Link>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
              {recommended.map((item) => {
                const itemCart = cartItems.find(
                  (ci) => String(ci.product?.id) === String(item.id)
                );
                const itemQty = itemCart?.quantity || 0;
                const itemPrice = Number(item.effective_price || item.discount_price || item.price || 0);
                const itemImage = getRecommendedImage(item);

                return (
                  <article
                    key={item.id}
                    className="min-w-0 bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden hover:shadow-md transition"
                  >
                    <Link to={`/product/${item.slug}`} className="block">
                      <div className="aspect-square bg-gray-50 flex items-center justify-center overflow-hidden">
                        {itemImage ? (
                          <img
                            src={itemImage}
                            alt={item.name || 'Product'}
                            loading="lazy"
                            onError={(event) => {
                              event.currentTarget.onerror = null;
                              event.currentTarget.style.display = 'none';
                            }}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-4xl">📦</span>
                        )}
                      </div>
                      <div className="p-3 pb-1">
                        <h3 className="text-xs sm:text-sm font-bold text-gray-800 line-clamp-2 min-h-[2.5rem]">
                          {item.name}
                        </h3>
                        {item.weight && (
                          <p className="text-[10px] text-gray-500 mt-1">{item.weight}</p>
                        )}
                        <p className="text-sm font-black text-gray-900 mt-2">
                          ₹{itemPrice.toFixed(2)}
                        </p>
                      </div>
                    </Link>

                    <div className="p-3 pt-2">
                      {itemQty > 0 ? (
                        <div className="flex items-center justify-between bg-emerald-500 text-white rounded-xl px-2 py-1">
                          <button
                            type="button"
                            onClick={() => handleRecommendedCartAction('DECREMENT', item)}
                            className="p-1.5 hover:bg-emerald-600 rounded-lg"
                            aria-label={`Decrease ${item.name} quantity`}
                          >
                            <FiMinus />
                          </button>
                          <span className="text-xs font-black">{itemQty}</span>
                          <button
                            type="button"
                            onClick={() => handleRecommendedCartAction('INCREMENT', item)}
                            className="p-1.5 hover:bg-emerald-600 rounded-lg"
                            aria-label={`Increase ${item.name} quantity`}
                          >
                            <FiPlus />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleRecommendedCartAction('ADD', item)}
                          className="w-full py-2 rounded-xl bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white text-xs font-bold transition"
                        >
                          <FiPlus className="inline mr-1" /> Add
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}


        {/* REVIEWS & RATINGS SECTION */}
        <div className="space-y-6 pt-2">
          <RatingSummary
            averageRating={product.average_rating || product.rating}
            totalReviews={product.total_reviews}
            ratingBreakdown={product.rating_breakdown}
            onWriteReviewClick={() => setIsWriteModalOpen(true)}
          />

          {reviews.length > 0 && (
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-extrabold text-gray-800 uppercase tracking-wider">
                All Reviews ({reviews.length})
              </span>
              <select
                value={sortOption}
                onChange={handleSortChange}
                className="bg-white border border-gray-200/80 rounded-xl px-3 py-1.5 text-xs font-bold text-gray-700 focus:outline-none focus:border-emerald-500 cursor-pointer"
              >
                <option value="newest">Newest First</option>
                <option value="highest_rating">Highest Rated</option>
                <option value="lowest_rating">Lowest Rated</option>
                <option value="most_helpful">Most Helpful</option>
              </select>
            </div>
          )}

          {reviewsLoading ? (
            <div className="text-center py-6 text-xs text-gray-400 font-bold">Loading reviews...</div>
          ) : reviews.length > 0 ? (
            <div className="space-y-3">
              {reviews.map((rev) => (
                <ReviewCard
                  key={rev.id}
                  review={rev}
                  currentUserId={user?.id}
                  onHelpfulClick={handleHelpfulClick}
                  onDeleteClick={handleDeleteReview}
                />
              ))}
            </div>
          ) : (
            <div className="bg-white p-6 rounded-2xl border border-gray-100 text-center text-xs text-gray-400 font-bold">
              No customer reviews yet. Be the first to write a review!
            </div>
          )}
        </div>
      </div>

      <WriteReviewModal
        isOpen={isWriteModalOpen}
        onClose={() => setIsWriteModalOpen(false)}
        product={product}
        onReviewSubmitted={() => {
          fetchReviews(slug, sortOption);
          api.get(`/catalog/products/${slug}/`, { params: { storefront: 'true' } }).then((res) => {
            if (res.data && res.data.is_active !== false) setProduct(res.data);
          });
        }}
      />
    </div>
  );
};

export default ProductDetailPage;
