import type { Product } from '../types';
import ProductCard from './ProductCard';

interface Props {
  products: Product[];
}

export default function ProductGrid({ products }: Props) {
  if (products.length === 0) {
    return (
      <div className="rounded-lg border border-[#E6E0D6] bg-[#FFFFFF] px-6 py-16 text-center">
        <p className="text-base text-[#1A1A1A]">No se encontraron productos.</p>
        <p className="mt-2 text-sm text-[#5E5A54]">Prueba con otro filtro o amplía la franja de precio.</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
      {products.map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </div>
  );
}
