import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { FiPlus, FiMinus, FiHeart, FiTruck, FiZap } from 'react-icons/fi';
import { FaHeart, FaStar } from 'react-icons/fa';
import { isInWishlist, toggleWishlist } from '../../utils/wishlist';
import { selectCartItems } from '../../redux/cartSlice';

export const ProductCard = ({
  product,
  cartItem,
  onAddToCart,
  onUpdateQuantity,
  variant = 'scroll',
  layout = 'default',
}) => {
  // Extract images array or construct array with fallback
  const images = product.images && product.images.length > 0 
    ? product.images.map(img => img.image || img) 
    : [product.image].filter(Boolean);

  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);

  // Variant support
  const hasVariants = Boolean(product.variants && Array.isArray(product.variants) && product.variants.length > 0);
  const [selectedVariantIndex, setSelectedVariantIndex] = useState(0);
  const activeVariant = hasVariants ? product.variants[selectedVariantIndex] : null;

  // Auto-slide images on hover if multiple images exist
  useEffect(() => {
    let interval;
    if (isHovered && images.length > 1) {
      interval = setInterval(() => {
        setCurrentImageIndex((prevIndex) => (prevIndex + 1) % images.length);
      }, 1200); // Slides every 1.2 seconds
    } else {
      setCurrentImageIndex(0);
    }

    return () => clearInterval(interval);
  }, [isHovered, images.length]);

  const displayedImage = images[currentImageIndex];
  
  // Calculate stock availability
  const multiplier = activeVariant?.unit_multiplier ? Number(activeVariant.unit_multiplier) : 1.0;
  const currentTotalStock = product.stock !== undefined && product.stock !== null ? Number(product.stock) : 0;
  const variantMaxUnits = multiplier > 0 ? Math.floor(currentTotalStock / multiplier) : currentTotalStock;
  const isOutOfStock = currentTotalStock <= 0 || (hasVariants && variantMaxUnits <= 0);

  // Look up matching cart item for this specific variant
  const allCartItems = useSelector(selectCartItems) || [];
  const matchingCartItem = hasVariants
    ? allCartItems.find((i) => 
        String(i.product?.id) === String(product.id) && 
        String(i.variant_weight || '').trim().toLowerCase() === String(activeVariant?.weight || '').trim().toLowerCase()
      )
    : (cartItem || allCartItems.find((i) => String(i.product?.id) === String(product.id)));

  const quantityInCart = matchingCartItem ? matchingCartItem.quantity : 0;

  // Active pricing calculations
  const variantPrice = activeVariant ? Number(activeVariant.price) : null;
  const variantDiscountPrice = activeVariant && activeVariant.discount_price ? Number(activeVariant.discount_price) : null;

  const discountAvailable = product.discount_available !== undefined
    ? product.discount_available
    : (product.discount_price ? true : false);

  const effectivePrice = variantDiscountPrice
    ? variantDiscountPrice
    : variantPrice !== null
      ? variantPrice
      : product.effective_price
        ? Number(product.effective_price)
        : (discountAvailable && product.discount_price)
          ? Number(product.discount_price)
          : Number(product.price);

  const currentPrice = effectivePrice.toFixed(0);

  const originalPrice = variantDiscountPrice
    ? variantPrice?.toFixed(0)
    : (discountAvailable && product.discount_price && !hasVariants)
      ? Number(product.price).toFixed(0)
      : null;

  const discountRemaining = (product.discount_limit > 0 && product.discount_available && !hasVariants)
    ? product.discount_limit - (product.discount_sold_count || 0)
    : null;

  // Local state for wishlist status
  const [isFavorited, setIsFavorited] = useState(false);

  useEffect(() => {
    if (product?.id) {
      setIsFavorited(isInWishlist(product.id));
    }
  }, [product?.id]);

  const handleToggleWishlist = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const newState = toggleWishlist(product);
    setIsFavorited(newState);
  };

  const getVariantPayload = () => {
    return {
      ...product,
      selectedVariant: activeVariant,
      variant_weight: activeVariant?.weight || '',
      variant_price: variantDiscountPrice
        ? variantDiscountPrice
        : (variantPrice !== null ? variantPrice : undefined),
      unit_multiplier: multiplier,
    };
  };

  const handleDecrease = (e) => {
    e.stopPropagation();
    if (onUpdateQuantity) {
      onUpdateQuantity(getVariantPayload(), quantityInCart - 1);
    }
  };

  const stockLimit = hasVariants ? variantMaxUnits : Number(product.stock);
  const hasStockLimit = Number.isFinite(stockLimit);
  const isAtStockLimit = hasStockLimit && quantityInCart >= stockLimit;

  const handleIncrease = (e) => {
    e.stopPropagation();
    if (onUpdateQuantity && !isAtStockLimit) {
      onUpdateQuantity(getVariantPayload(), hasStockLimit ? Math.min(quantityInCart + 1, stockLimit) : quantityInCart + 1);
    }
  };

  const handleAdd = (e) => {
    e.stopPropagation();
    if (onAddToCart) {
      onAddToCart(getVariantPayload());
    }
  };

  const rawRating = Number(product.average_rating ?? product.rating ?? 0);
  const displayRating = Number.isFinite(rawRating) && rawRating > 0 ? rawRating.toFixed(1) : null;
  const discountPercent =
    originalPrice && Number(originalPrice) > Number(currentPrice)
      ? Math.round(((Number(originalPrice) - Number(currentPrice)) / Number(originalPrice)) * 100)
      : 0;
  const displayWeight = activeVariant ? activeVariant.weight : (product.unit || product.weight || '1 unit');
  const deliveryEta = product.is_next_day_delivery ? 'Next Day' : (product.delivery_time || '10-15 MINS');

  if (layout === 'minutes') {
    return (
      <div
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className={`flex flex-col relative transition-all ${variant === 'scroll' ? 'w-36 flex-shrink-0 snap-start' : 'w-full'} ${isOutOfStock ? 'opacity-80' : ''}`}
      >
        {/* Image Box with Rating Badge (bottom-left) & Floating Add/Stepper (bottom-right) */}
        <div className="relative mb-2">
          <Link
            to={`/product/${product.slug || product.id}`}
            className="block w-full aspect-square bg-gray-50 rounded-2xl border border-gray-100 overflow-hidden flex items-center justify-center relative group"
          >
            {displayedImage ? (
              <img
                src={displayedImage}
                alt={product.name}
                loading="lazy"
                className={`w-full h-full object-cover transition-transform duration-300 group-hover:scale-105 ${isOutOfStock ? 'grayscale opacity-70' : ''}`}
              />
            ) : (
              <span className="text-2xl">📦</span>
            )}

            {/* Top-left Status Badge */}
            {isOutOfStock ? (
              <span className="absolute top-1.5 left-1.5 z-10 bg-rose-500 text-white text-[8px] font-black uppercase px-1.5 py-0.5 rounded-md shadow-xs">
                Out of Stock
              </span>
            ) : product.is_next_day_delivery ? (
              <span className="absolute top-1.5 left-1.5 z-10 bg-blue-600 text-white text-[8px] font-extrabold px-1.5 py-0.5 rounded-md shadow-xs flex items-center gap-0.5">
                <FiTruck className="text-[8px]" /> Next Day
              </span>
            ) : null}

            {/* Wishlist Heart (top-right) */}
            <button
              type="button"
              onClick={handleToggleWishlist}
              className="absolute top-1.5 right-1.5 z-10 p-1 rounded-full bg-white/85 backdrop-blur-xs text-rose-500 shadow-xs transition cursor-pointer active:scale-90"
              aria-label="Wishlist"
            >
              {isFavorited ? (
                <FaHeart className="text-[11px] text-rose-500" />
              ) : (
                <FiHeart className="text-[11px] text-gray-400 hover:text-rose-500" />
              )}
            </button>

            {/* Rating Pill (bottom-left) */}
            {displayRating && (
              <span className="absolute bottom-1.5 left-1.5 z-10 inline-flex items-center gap-0.5 bg-white/95 backdrop-blur-xs text-gray-900 text-[10px] font-extrabold px-1.5 py-0.5 rounded-md shadow-xs border border-gray-100">
                <span>{displayRating}</span>
                <FaStar className="text-[8px] text-emerald-600" />
              </span>
            )}
          </Link>

          {/* Floating Add / Quantity Stepper (bottom-right overlapping image) */}
          <div className="absolute -bottom-1.5 right-1 z-10">
            {isOutOfStock ? (
              <span className="inline-block bg-gray-100 text-gray-500 font-bold text-[10px] px-2 py-1 rounded-xl border border-gray-200 shadow-xs">
                Sold Out
              </span>
            ) : quantityInCart > 0 ? (
              <div className="flex items-center bg-emerald-600 text-white rounded-xl px-1 py-0.5 shadow-md border-2 border-white">
                <button
                  type="button"
                  onClick={handleDecrease}
                  className="p-1 hover:bg-emerald-700 active:scale-95 rounded-lg transition cursor-pointer"
                  aria-label="Decrease quantity"
                >
                  <FiMinus className="text-[11px] stroke-[3]" />
                </button>
                <span className="text-xs font-black px-1.5 min-w-[18px] text-center select-none">
                  {quantityInCart}
                </span>
                <button
                  type="button"
                  onClick={handleIncrease}
                  disabled={isAtStockLimit}
                  className={`p-1 rounded-lg transition ${
                    isAtStockLimit ? 'opacity-40 cursor-not-allowed' : 'hover:bg-emerald-700 active:scale-95 cursor-pointer'
                  }`}
                  aria-label="Increase quantity"
                >
                  <FiPlus className="text-[11px] stroke-[3]" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleAdd}
                disabled={isOutOfStock}
                className="bg-white hover:bg-emerald-50 text-emerald-700 font-extrabold text-xs px-3.5 py-1 rounded-xl border-2 border-emerald-600 shadow-sm active:scale-95 transition cursor-pointer"
              >
                Add
              </button>
            )}
          </div>
        </div>

        {/* Pack Weight Chip / Variant Selector */}
        {hasVariants ? (
          <div className="flex items-center gap-1 flex-wrap mb-1">
            {product.variants.slice(0, 3).map((v, i) => (
              <button
                key={i}
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setSelectedVariantIndex(i);
                }}
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md transition cursor-pointer ${
                  i === selectedVariantIndex
                    ? 'bg-emerald-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-emerald-50'
                }`}
              >
                {v.weight}
              </button>
            ))}
          </div>
        ) : (
          <span className="inline-block w-fit bg-gray-100 text-gray-700 text-[10px] font-bold px-2 py-0.5 rounded-md mb-1">
            {displayWeight}
          </span>
        )}

        {/* Title & Delivery Speed & Price */}
        <Link to={`/product/${product.slug || product.id}`} className="block space-y-1">
          <h3 className="text-xs font-bold text-gray-900 line-clamp-2 leading-snug min-h-[32px]">
            {product.name}
          </h3>

          <div className="flex items-center gap-1 text-[10px] font-bold text-emerald-700">
            <FiZap className="text-[10px] shrink-0 fill-emerald-600 text-emerald-600" />
            <span className="truncate lowercase first-letter:uppercase">{deliveryEta}</span>
          </div>

          <div className="pt-0.5">
            {discountPercent > 0 && (
              <div className="flex items-center gap-1 text-[10px] leading-none mb-0.5">
                <span className="font-extrabold text-emerald-600">{discountPercent}% OFF</span>
                <span className="text-gray-400 line-through">₹{originalPrice}</span>
              </div>
            )}
            <span className="text-sm font-black text-gray-900 leading-none block">
              ₹{currentPrice}
            </span>
          </div>
        </Link>
      </div>
    );
  }

  return (
    <div 
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={`bg-white border border-gray-100 rounded-2xl p-3 shadow-xs flex flex-col justify-between relative transition-all ${variant === 'scroll' ? 'w-40 flex-shrink-0 snap-start' : 'w-full'} ${isOutOfStock ? 'opacity-85' : 'hover:shadow-md'}`}
    >
      
      {/* Top Badges */}
      <div className="absolute top-2.5 left-2.5 z-10 flex flex-col gap-1 items-start max-w-[70%]">
        {isOutOfStock ? (
          <span className="bg-rose-500 text-white text-[9px] font-black tracking-wider uppercase px-2 py-0.5 rounded-md shadow-xs">
            Out of Stock
          </span>
        ) : null}

        {/* Next Day Delivery Badge */}
        {product.is_next_day_delivery && (
          <span className="bg-blue-600 text-white text-[8px] font-extrabold tracking-tight px-1.5 py-0.5 rounded-md shadow-xs flex items-center gap-1">
            <FiTruck className="text-[9px]" /> Next Day Delivery
          </span>
        )}

        {/* Discount Limit Badge */}
        {discountRemaining !== null && discountRemaining <= 10 && !isOutOfStock && !product.is_next_day_delivery && (
          <span className="bg-amber-500 text-white text-[8px] font-black tracking-wide uppercase px-1.5 py-0.5 rounded-md shadow-xs leading-tight">
            {discountRemaining <= 0 ? 'Offer Ended' : `${discountRemaining} left at ₹${Number(product.discount_price).toFixed(0)}`}
          </span>
        )}
      </div>

      {/* Wishlist Heart Button */}
      <button
        onClick={handleToggleWishlist}
        className="absolute top-2.5 right-2.5 z-10 p-1.5 rounded-full bg-white/80 backdrop-blur-xs hover:bg-white text-rose-500 shadow-xs transition cursor-pointer active:scale-90"
        aria-label="Wishlist"
      >
        {isFavorited ? (
          <FaHeart className="text-xs text-rose-500" />
        ) : (
          <FiHeart className="text-xs text-gray-400 hover:text-rose-500" />
        )}
      </button>

      {/* Product Image & Info */}
      <Link to={`/product/${product.slug || product.id}`} className="block group">
        <div className="w-full aspect-square bg-gray-50 rounded-xl mb-2.5 overflow-hidden flex items-center justify-center relative">
          {displayedImage ? (
            <img 
              src={displayedImage} 
              alt={product.name} 
              className={`w-full h-full object-cover transition-all duration-500 ease-in-out group-hover:scale-105 ${isOutOfStock ? 'grayscale opacity-70' : ''}`} 
            />
          ) : (
            <span className="text-2xl">📦</span>
          )}

          {/* Dots Indicator for Multiple Images on Hover */}
          {images.length > 1 && isHovered && (
            <div className="absolute bottom-1.5 flex gap-1 z-10">
              {images.map((_, idx) => (
                <span
                  key={idx}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    idx === currentImageIndex ? 'w-3 bg-emerald-600' : 'w-1.5 bg-gray-300/80'
                  }`}
                />
              ))}
            </div>
          )}
        </div>

        <h3 className="text-xs font-bold text-gray-800 line-clamp-2 leading-snug">{product.name}</h3>
        <span className="text-[10px] font-medium text-gray-400 block mt-0.5">
          {activeVariant ? activeVariant.weight : (product.unit || product.weight || '1 unit')}
        </span>
      </Link>

      {/* Variant Pills Selector if variants exist */}
      {hasVariants && (
        <div className="flex items-center gap-1 flex-wrap my-1.5 pt-0.5">
          {product.variants.map((v, i) => (
            <button
              key={i}
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setSelectedVariantIndex(i);
              }}
              className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md transition cursor-pointer border ${
                i === selectedVariantIndex
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                  : 'bg-gray-50 text-gray-600 border-gray-200 hover:border-emerald-400'
              }`}
            >
              {v.weight}
            </button>
          ))}
        </div>
      )}

      {/* Bottom Section: Price & Actions */}
      <div className="flex items-center justify-between gap-1 mt-2.5 pt-1">
        
        {/* Price Container */}
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-1 flex-wrap">
            <span className="text-xs font-black text-gray-900 truncate">
              ₹{currentPrice}
            </span>
            {originalPrice && (
              <span className="text-[10px] text-gray-400 line-through truncate">
                ₹{originalPrice}
              </span>
            )}
            {originalPrice && Number(originalPrice) > Number(currentPrice) && (
              <span className="text-[8px] font-black text-emerald-700 bg-emerald-50 px-1 py-0.5 rounded border border-emerald-100">
                {Math.round(((Number(originalPrice) - Number(currentPrice)) / Number(originalPrice)) * 100)}% OFF
              </span>
            )}
          </div>
          {product.discount_price && !discountAvailable && !hasVariants && (
            <span className="text-[9px] text-rose-500 font-bold block leading-none mt-0.5">
              Offer ended
            </span>
          )}
        </div>

        {/* Action Buttons */}
        <div className="shrink-0">
          {isOutOfStock ? (
            <span className="inline-block bg-rose-50 text-rose-500 font-extrabold text-[9px] px-2 py-1 rounded-lg border border-rose-100 cursor-not-allowed">
              UNAVAILABLE
            </span>
          ) : quantityInCart > 0 ? (
            <div className="flex items-center bg-emerald-600 text-white rounded-lg p-0.5 shadow-sm">
              <button
                onClick={handleDecrease}
                className="p-1 hover:bg-emerald-700 active:scale-95 rounded transition cursor-pointer"
                aria-label="Decrease quantity"
              >
                <FiMinus className="text-xs stroke-[3]" />
              </button>
              
              <span className="text-xs font-black px-1.5 min-w-[18px] text-center select-none">
                {quantityInCart}
              </span>
              
              <button
                onClick={handleIncrease}
                disabled={isAtStockLimit}
                title={isAtStockLimit ? `Only ${stockLimit} available in stock` : 'Increase quantity'}
                className={`p-1 rounded transition ${
                  isAtStockLimit
                    ? 'opacity-40 cursor-not-allowed'
                    : 'hover:bg-emerald-700 active:scale-95 cursor-pointer'
                }`}
                aria-label={isAtStockLimit ? `Maximum stock reached: ${stockLimit}` : 'Increase quantity'}
              >
                <FiPlus className="text-xs stroke-[3]" />
              </button>
            </div>
          ) : (
            <button
              onClick={handleAdd}
              disabled={isOutOfStock}
              className="bg-emerald-50 text-emerald-700 font-extrabold border border-emerald-200/80 text-xs px-3 py-1 rounded-lg hover:bg-emerald-600 hover:text-white hover:border-emerald-600 active:scale-95 transition-all cursor-pointer shadow-2xs disabled:opacity-50 disabled:cursor-not-allowed"
            >
              ADD
            </button>
          )}
        </div>

      </div>
    </div>
  );
};
