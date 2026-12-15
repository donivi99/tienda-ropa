import { getEffectivePrice } from '../utils/colorMap';
import { formatProductCategoryLabel } from '../utils/productFilters';

interface ProductPriceProps {
  price: number;
  discountPercent?: number;
  /** sm = tarjeta catálogo, lg = ficha de producto */
  size?: 'sm' | 'lg';
  /** card = fila horizontal en tarjeta; inline = ficha de producto con badge */
  layout?: 'card' | 'inline';
  className?: string;
}

export function DiscountBadge({
  percent,
  variant = 'solid',
  className = '',
}: {
  percent: number;
  variant?: 'solid' | 'soft';
  className?: string;
}) {
  const styles =
    variant === 'solid'
      ? 'border border-[#D4AF37] bg-[#D4AF37] text-[#1A1A1A]'
      : 'border border-[#E6E0D6] bg-[#FFFFFF] text-[#1A1A1A]';

  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-[3px] px-2.5 py-1 text-[0.62rem] font-semibold uppercase tracking-widest ${styles} ${className}`}
    >
      −{percent}%
    </span>
  );
}

export default function ProductPrice({
  price,
  discountPercent,
  size = 'sm',
  layout = 'inline',
  className = '',
}: ProductPriceProps) {
  const hasDiscount = discountPercent != null && discountPercent > 0;
  const salePrice = getEffectivePrice(price, discountPercent);

  const saleClass =
    size === 'lg'
      ? 'text-2xl font-semibold text-[#1A1A1A] sm:text-3xl'
      : 'text-sm font-semibold leading-none text-[#1A1A1A]';

  const originalClass =
    size === 'lg'
      ? 'text-base text-[#5E5A54] line-through sm:text-lg'
      : 'text-xs text-[#5E5A54] line-through';

  if (!hasDiscount) {
    return (
      <p className={`${saleClass} tabular-nums ${className}`} aria-label={`Precio ${price.toFixed(2)} euros`}>
        {price.toFixed(2)}€
      </p>
    );
  }

  if (layout === 'card') {
    return (
      <div
        className={`flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 ${className}`}
        aria-label={`Precio rebajado ${salePrice.toFixed(2)} euros, antes ${price.toFixed(2)} euros`}
      >
        <span className={`${saleClass} tabular-nums`}>{salePrice.toFixed(2)}€</span>
        <span className={`${originalClass} tabular-nums`}>{price.toFixed(2)}€</span>
      </div>
    );
  }

  return (
    <div
      className={`flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1 ${className}`}
      aria-label={`Precio rebajado ${salePrice.toFixed(2)} euros, antes ${price.toFixed(2)} euros, descuento ${discountPercent} por ciento`}
    >
      <span className={`${saleClass} tabular-nums`}>{salePrice.toFixed(2)}€</span>
      <span className={`${originalClass} tabular-nums`}>{price.toFixed(2)}€</span>
      <DiscountBadge percent={discountPercent} variant="soft" />
    </div>
  );
}

function formatCategoryLabel(category: string) {
  return formatProductCategoryLabel(category);
}

export function ProductCardMeta({
  genero,
  tipo,
  category,
  className = '',
}: {
  genero: string;
  tipo: string;
  category: string;
  className?: string;
}) {
  return (
    <p
      className={`text-[0.65rem] uppercase leading-[1.6] tracking-[0.16em] text-[#5E5A54] ${className}`}
    >
      <span className="text-[#1A1A1A]">{genero}</span>
      <span aria-hidden className="mx-1.5 text-[#E6E0D6]">
        ·
      </span>
      <span>{tipo}</span>
      <span aria-hidden className="mx-1.5 text-[#E6E0D6]">
        ·
      </span>
      <span className="text-[#D4AF37]">{formatCategoryLabel(category)}</span>
    </p>
  );
}
