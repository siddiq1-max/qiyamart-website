import React from 'react';
import { Link } from 'react-router-dom';
import { FiChevronRight } from 'react-icons/fi';
import { ProductCard } from './ProductCard';

/**
 * One "Subcategory — View all" block with a horizontal row of product cards.
 * Uses the same card width / snap scrolling as the original home page product row.
 */
export const ProductSection = ({ title, total, viewAllTo, products, cartItems, onAddToCart, onUpdateQuantity }) => (
  <section className="py-3">
    <div className="px-4 flex justify-between items-center mb-3">
      <h3 className="text-sm font-bold text-gray-900">{title}</h3>
      {viewAllTo && (
        <Link to={viewAllTo} className="flex items-center text-[11px] font-bold text-emerald-600 hover:underline">
          View all{typeof total === 'number' && total > products.length ? ` (${total})` : ''}
          <FiChevronRight className="ml-0.5" />
        </Link>
      )}
    </div>
    <div className="flex overflow-x-auto gap-3 px-4 pb-3 scrollbar-none snap-x snap-mandatory">
      {products.map((product) => (
        <div
          key={product.id}
          className="shrink-0 w-[calc((100vw-3rem)/2.25)] sm:w-[calc((100vw-4rem)/3.25)] md:w-52 lg:w-60 snap-start"
        >
          <ProductCard
            product={product}
            cartItem={cartItems.find((item) => item.product?.id === product.id)}
            variant="grid"
            onAddToCart={onAddToCart}
            onUpdateQuantity={onUpdateQuantity}
          />
        </div>
      ))}
    </div>
  </section>
);

export const SectionSkeleton = ({ rows = 2 }) => (
  <div className="py-3 space-y-5" aria-busy="true" aria-label="Loading products">
    {[...Array(rows)].map((_, r) => (
      <div key={r}>
        <div className="px-4 mb-3 h-4 w-40 rounded bg-gray-200 animate-pulse" />
        <div className="flex gap-3 px-4 overflow-hidden">
          {[...Array(3)].map((__, i) => (
            <div key={i} className="shrink-0 w-[calc((100vw-3rem)/2.25)] md:w-52 h-56 rounded-3xl bg-white border border-gray-100 animate-pulse" />
          ))}
        </div>
      </div>
    ))}
  </div>
);