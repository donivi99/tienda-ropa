import { useEffect, useMemo, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import type { Product } from '../types';
import { productMatchesColorFilters } from '../utils/colorMap';
import { getProductSalePrice, hasActiveDiscount, isProductActive, productMatchesPrenda } from '../utils/productFilters';
import { getFirebaseDb } from '../config/firebase';
import ProductGrid from './ProductGrid';
import FilterSidebar, { type Filters } from './FilterSidebar';

const DEFAULT_FILTERS: Filters = {
  prenda: [],
  tipo: [],
  sizes: [],
  colors: [],
  soloDescuento: false,
  priceRange: [0, 999],
};

function getPageMeta(category: 'mujer' | 'hombre' | 'niños') {
  if (category === 'mujer') {
    return {
      eyebrow: 'Colección femenina',
      title: 'Mujer',
      description: 'Piezas con silueta, textura y presencia para un armario más refinado.',
      metric: 'Selección curada',
    };
  }
  if (category === 'niños') {
    return {
      eyebrow: 'Colección infantil',
      title: 'Niños',
      description: 'Prendas cómodas y resistentes para el día a día, con colores vivos y tejidos suaves.',
      metric: 'Mini estilos',
    };
  }
  return {
    eyebrow: 'Colección masculina',
    title: 'Hombre',
    description: 'Una lectura más sobria y contemporánea, con prendas versátiles y premium.',
    metric: 'Estilo esencial',
  };
}

interface CollectionPageProps {
  category: 'mujer' | 'hombre' | 'niños';
}

export default function CollectionPage({ category }: CollectionPageProps) {
  const pageMeta = getPageMeta(category);

  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadProducts() {
      setLoading(true);
      setError('');

      try {
        const db = getFirebaseDb();
        const q = query(collection(db, 'products'), where('genero', '==', category));
        const snapshot = await getDocs(q);
        if (cancelled) return;

        const products = snapshot.docs
          .map((doc) => ({ id: doc.id, ...doc.data() }) as Product)
          .filter(isProductActive);

        setAllProducts(products);
        setFilters(DEFAULT_FILTERS);
      } catch (err) {
        if (!cancelled) {
          setError('Error al cargar productos');
          console.error(err);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadProducts();

    return () => {
      cancelled = true;
    };
  }, [category]);

  const priceStats = useMemo(() => {
    if (allProducts.length === 0) return { min: 0, max: 100 };
    const prices = allProducts.map((p) => getProductSalePrice(p));
    return { min: Math.floor(Math.min(...prices)), max: Math.ceil(Math.max(...prices)) };
  }, [allProducts]);

  const filteredProducts = useMemo(() => {
    let result = [...allProducts];

    if (filters.prenda.length > 0) {
      result = result.filter((p) =>
        filters.prenda.some((prenda) => productMatchesPrenda(p.category, prenda))
      );
    }
    if (filters.tipo.length > 0) result = result.filter((p) => filters.tipo.includes(p.tipo || ''));
    if (filters.sizes.length > 0) result = result.filter((p) => p.sizes?.some((s) => filters.sizes.includes(s)));
    if (filters.colors.length > 0) {
      result = result.filter((p) => productMatchesColorFilters(p.colors, filters.colors));
    }
    if (filters.soloDescuento) {
      result = result.filter((p) => hasActiveDiscount(p));
    }
    if (filters.priceRange[0] > priceStats.min || filters.priceRange[1] < priceStats.max) {
      result = result.filter((p) => {
        const price = getProductSalePrice(p);
        return price >= filters.priceRange[0] && price <= filters.priceRange[1];
      });
    }

    return result.sort((a, b) => getProductSalePrice(a) - getProductSalePrice(b));
  }, [allProducts, filters, priceStats]);

  const activeFiltersCount =
    filters.prenda.length +
    filters.tipo.length +
    filters.sizes.length +
    filters.colors.length +
    (filters.soloDescuento ? 1 : 0) +
    (filters.priceRange[0] > priceStats.min || filters.priceRange[1] < priceStats.max ? 1 : 0);

  const handleFilterChange = (newFilters: Filters) => {
    setFilters({
      ...newFilters,
      priceRange: [
        newFilters.priceRange[0] === 0 ? priceStats.min : newFilters.priceRange[0],
        newFilters.priceRange[1] === 999 ? priceStats.max : newFilters.priceRange[1],
      ],
    });
  };

  const handleResetFilters = () => {
    setFilters({
      prenda: [],
      tipo: [],
      sizes: [],
      colors: [],
      soloDescuento: false,
      priceRange: [priceStats.min, priceStats.max],
    });
  };

  return (
    <div className="bg-[#FAF9F6]">
      <div className="mx-auto max-w-7xl px-6 py-10 lg:py-12">
        <section className="mb-10 border border-[#E6E0D6] bg-[#EDE6DB] p-8 lg:p-10">
          <div className="space-y-4">
            <span className="inline-flex w-fit rounded-[4px] bg-[#D4AF37] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest text-[#1A1A1A]">
              {pageMeta.eyebrow}
            </span>
            <div className="max-w-3xl space-y-3">
              <h1 className="font-heading text-4xl text-[#1A1A1A] sm:text-5xl">{pageMeta.title}</h1>
              <p className="max-w-2xl text-sm leading-7 text-[#5E5A54] sm:text-base">{pageMeta.description}</p>
            </div>
            <p className="text-xs uppercase tracking-widest text-[#5E5A54]">{pageMeta.metric}</p>
          </div>
        </section>

        {error && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-sm text-[#5E5A54]">
            <span>{filteredProducts.length} productos encontrados</span>
            {activeFiltersCount > 0 && (
              <span className="border-b-2 border-[#1A1A1A] pb-0.5 text-xs font-medium text-[#1A1A1A]">
                {activeFiltersCount} filtros activos
              </span>
            )}
          </div>
          {!loading && allProducts.length > 0 && (
            <div className="flex flex-wrap gap-4 text-xs text-[#5E5A54]">
              <span>Precio desde {priceStats.min}€</span>
              <span>Hasta {priceStats.max}€</span>
            </div>
          )}
        </div>

        <div className="grid gap-10 lg:grid-cols-[280px_minmax(0,1fr)] lg:items-start xl:grid-cols-[300px_minmax(0,1fr)]">
          <div className="hidden lg:block">
            {!loading && (
              <FilterSidebar
                products={allProducts}
                filters={filters}
                onFilterChange={handleFilterChange}
                onReset={handleResetFilters}
                activeFiltersCount={activeFiltersCount}
              />
            )}
          </div>

          <div className="space-y-8">
            {loading ? (
              <div className="py-20 text-center">
                <div className="inline-block h-8 w-8 animate-spin rounded-full border-2 border-[#E6E0D6] border-t-[#D4AF37]" />
                <p className="mt-4 text-sm text-[#5E5A54]">Cargando colección…</p>
              </div>
            ) : (
              <ProductGrid products={filteredProducts} />
            )}
          </div>
        </div>
      </div>

      {!loading && (
        <button
          onClick={() => setMobileFiltersOpen(true)}
          className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-[4px] border border-[#E6E0D6] bg-[#FFFFFF] px-6 py-3 text-xs font-semibold uppercase tracking-widest text-[#1A1A1A] lg:hidden"
        >
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
          </svg>
          Filtros
          {activeFiltersCount > 0 && (
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#D4AF37] text-[10px] font-bold text-[#1A1A1A]">
              {activeFiltersCount}
            </span>
          )}
        </button>
      )}

      {mobileFiltersOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-[#1A1A1A]/40" onClick={() => setMobileFiltersOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[85vh]">
            <div className="flex flex-col rounded-t-xl border-t border-[#E6E0D6] bg-[#FAF9F6]">
              <div className="flex justify-center pb-2 pt-3">
                <div className="h-1 w-10 rounded-full bg-[#E6E0D6]" />
              </div>
              <div className="flex items-center justify-between border-b border-[#E6E0D6] px-5 py-3">
                <h2 className="text-sm font-semibold uppercase tracking-widest text-[#1A1A1A]">Filtros</h2>
                <button
                  onClick={() => setMobileFiltersOpen(false)}
                  className="p-1.5 text-[#5E5A54] transition-colors hover:text-[#1A1A1A]"
                >
                  <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
              <div className="overflow-y-auto overscroll-contain p-5" style={{ maxHeight: 'calc(85vh - 140px)' }}>
                <FilterSidebar
                  products={allProducts}
                  filters={filters}
                  onFilterChange={handleFilterChange}
                  onReset={handleResetFilters}
                  activeFiltersCount={activeFiltersCount}
                />
              </div>
              <div className="border-t border-[#E6E0D6] p-4">
                <button
                  onClick={() => setMobileFiltersOpen(false)}
                  className="w-full rounded-[4px] bg-[#D4AF37] py-3.5 text-xs font-semibold uppercase tracking-widest text-[#1A1A1A] transition-colors hover:bg-[#BE9A2C]"
                >
                  Ver {filteredProducts.length} productos
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
