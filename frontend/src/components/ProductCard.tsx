import { Link } from 'react-router-dom';
import type { Product } from '../types';
import { optimizeImageUrl } from '../config/cloudinary';
import { getEffectivePrice } from '../utils/colorMap';
import { hasActiveDiscount } from '../utils/productFilters';

interface Props {
  product: Product;
}

function BagIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.5}
        d="M15.75 10.5V6a3.75 3.75 0 10-7.5 0v4.5m-3.878 1.043l1.286 9A2.25 2.25 0 007.89 22.5h8.22a2.25 2.25 0 002.232-1.957l1.286-9A2.25 2.25 0 0017.394 9H6.606a2.25 2.25 0 00-2.234 2.543z"
      />
    </svg>
  );
}

function StarIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M12 2.25l2.832 5.738 6.334.921-4.583 4.466 1.082 6.31L12 16.708l-5.665 2.977 1.082-6.31L2.834 8.91l6.334-.921L12 2.25z" />
    </svg>
  );
}

export default function ProductCard({ product }: Props) {
  const totalStock = Object.values(product.stock).reduce((sum, s) => sum + s, 0);
  const isOutOfStock = totalStock === 0;
  const onSale = hasActiveDiscount(product);
  const displayPrice = getEffectivePrice(product.price, product.discountPercent);
  const productPath = `/producto/${product.id}`;

  return (
    <article className="group overflow-hidden rounded-lg border border-[#E6E0D6] bg-[#FFFFFF] transition-colors hover:border-[#D4AF37]/55">
      <Link to={productPath} className="relative block aspect-[4/5] overflow-hidden bg-[#F4F1EB]">
        <img
          src={optimizeImageUrl(product.images[0], 480)}
          srcSet={`${optimizeImageUrl(product.images[0], 320)} 320w, ${optimizeImageUrl(product.images[0], 480)} 480w, ${optimizeImageUrl(product.images[0], 640)} 640w`}
          sizes="(max-width: 640px) 50vw, 25vw"
          alt={product.name}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
        />

        {isOutOfStock && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#FAF9F6]/70">
            <span className="rounded-[3px] border border-[#E6E0D6] bg-[#FFFFFF] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest text-[#1A1A1A]">
              Agotado
            </span>
          </div>
        )}

        {onSale && (
          <span className="absolute left-2.5 top-2.5 rounded-[3px] bg-[#D4AF37] px-2 py-0.5 text-[10px] font-semibold text-[#1A1A1A]">
            Novedad
          </span>
        )}

        {onSale && (
          <span className="absolute right-2.5 top-2.5 text-[#D4AF37]" aria-label="Destacado">
            <StarIcon />
          </span>
        )}
      </Link>

      <div className="flex items-center justify-between px-3.5 py-3">
        <Link to={productPath} className="min-w-0 pr-3">
          <p className="truncate text-xs text-[#5E5A54]">{product.name}</p>
          <div className="mt-0.5 flex items-baseline gap-2">
            <p className="text-sm font-semibold tabular-nums text-[#1A1A1A]">
              {displayPrice.toFixed(0)}€
            </p>
            {onSale && (
              <span className="text-xs tabular-nums text-[#5E5A54] line-through">
                {product.price.toFixed(0)}€
              </span>
            )}
          </div>
        </Link>

        <Link
          to={productPath}
          className="shrink-0 p-1.5 text-[#1A1A1A] transition-colors hover:text-[#D4AF37]"
          aria-label={`Ver ${product.name} para añadir al carrito`}
          onClick={(e) => e.stopPropagation()}
        >
          <BagIcon />
        </Link>
      </div>
    </article>
  );
}
