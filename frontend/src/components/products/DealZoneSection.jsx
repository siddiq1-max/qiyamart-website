import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiChevronRight, FiPercent } from 'react-icons/fi';
import api from '../../services/api';
import { ProductCard } from './ProductCard';

export const DealZoneSection = ({
  cartItems = [],
  onAddToCart,
  onUpdateQuantity,
}) => {
  const [deals, setDeals] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();

    (async () => {
      try {
        const res = await api.get('/catalog/products/', {
          params: {
            limit: 40,
            is_active: 'true',
            storefront: 'true',
          },
          signal: controller.signal,
        });

        const list = res.data?.results || (Array.isArray(res.data) ? res.data : []);
        const discounted = list
          .filter((p) => {
            if (!p || p.is_active === false) return false;
            const mrp = Number(p.price || 0);
            const disc = Number(p.discount_price || 0);
            return disc > 0 && mrp > disc;
          })
          .sort((a, b) => {
            const pctA = (Number(a.price) - Number(a.discount_price)) / Number(a.price);
            const pctB = (Number(b.price) - Number(b.discount_price)) / Number(b.price);
            return pctB - pctA;
          })
          .slice(0, 12);

        if (!controller.signal.aborted) {
          setDeals(discounted);
        }
      } catch (err) {
        if (controller.signal.aborted || err?.code === 'ERR_CANCELED') return;
        setDeals([]);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    })();

    return () => controller.abort();
  }, []);

  if (!loading && deals.length === 0) {
    return null;
  }

  return (
    <section id="deal-zone" className="py-3 bg-white border-b border-gray-100 scroll-mt-16" aria-label="Deal Zone">
      <div className="px-4 flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className="w-6 h-6 rounded-lg bg-emerald-600 text-white flex items-center justify-center shadow-2xs">
            <FiPercent className="text-xs stroke-[2.5]" />
          </span>
          <h2 className="text-base sm:text-lg font-extrabold text-gray-900 tracking-tight">
            Deal Zone
          </h2>
        </div>
        <Link
          to="/shop"
          className="flex items-center text-[11px] font-bold text-emerald-600 hover:text-emerald-700 hover:underline shrink-0"
        >
          View all
          <FiChevronRight className="ml-0.5" />
        </Link>
      </div>

      {loading ? (
        <div className="flex gap-3 px-4 pt-1 pb-2 overflow-hidden" aria-busy="true">
          {[...Array(4)].map((_, idx) => (
            <div
              key={idx}
              className="shrink-0 w-[132px] sm:w-[164px] md:w-48 h-56 rounded-2xl bg-gray-50 border border-gray-100 p-2.5 animate-pulse"
            />
          ))}
        </div>
      ) : (
        <div className="flex overflow-x-auto gap-3 px-4 pt-1 pb-2 scrollbar-none snap-x snap-mandatory">
          {deals.map((product) => (
            <div
              key={product.id}
              className="shrink-0 w-[132px] sm:w-[164px] md:w-48 snap-start"
            >
              <ProductCard
                product={product}
                cartItem={cartItems.find((item) => String(item.product?.id) === String(product.id))}
                variant="grid"
                layout="minutes"
                onAddToCart={onAddToCart}
                onUpdateQuantity={onUpdateQuantity}
              />
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

export default DealZoneSection;
