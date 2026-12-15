import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { getFirebaseDb } from '../config/firebase';
import type { Product } from '../types';
import ProductGrid from '../components/ProductGrid';
import { hasActiveDiscount, isProductActive, normalizeProductCategory } from '../utils/productFilters';

export default function Home() {
  return <HomeLanding />;
}

const FEATURED_LIMIT = 8;

const HERO_SLIDES = [
  {
    src: 'https://images.unsplash.com/photo-1539109136881-3be0616acf4b?auto=format&fit=crop&w=1400&q=80',
    alt: 'Modelo con trench beige frente a arquitectura clásica',
  },
  {
    src: 'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=1400&q=80',
    alt: 'Editorial de moda en tonos neutros',
  },
  {
    src: 'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=1400&q=80',
    alt: 'Colección contemporánea en estilos atemporales',
  },
];

type QuickFilter = 'todo' | 'camisetas' | 'pantalones' | 'destacados';

const QUICK_FILTERS: { id: QuickFilter; label: string }[] = [
  { id: 'todo', label: 'Todo' },
  { id: 'camisetas', label: 'Camisetas' },
  { id: 'pantalones', label: 'Pantalones' },
  { id: 'destacados', label: 'Destacados' },
];

function HomeLanding() {
  const [featured, setFeatured] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState<QuickFilter>('todo');
  const [slide, setSlide] = useState(0);

  useEffect(() => {
    const fetchFeatured = async () => {
      try {
        const db = getFirebaseDb();
        const snapshot = await getDocs(
          query(collection(db, 'products'), orderBy('price', 'asc'), limit(FEATURED_LIMIT * 3))
        );
        const active = snapshot.docs
          .map((doc) => ({ id: doc.id, ...doc.data() }) as Product)
          .filter(isProductActive)
          .slice(0, FEATURED_LIMIT);
        setFeatured(active);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchFeatured();
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSlide((current) => (current + 1) % HERO_SLIDES.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, []);

  const filteredProducts = useMemo(() => {
    if (activeFilter === 'todo') return featured;
    if (activeFilter === 'destacados') return featured.filter((p) => hasActiveDiscount(p));
    return featured.filter((p) => normalizeProductCategory(p.category) === activeFilter);
  }, [featured, activeFilter]);

  return (
    <>
      {/* Hero split editorial 50/50 */}
      <section className="mx-auto max-w-7xl px-6 pt-6 md:pt-8">
        <div className="grid grid-cols-1 overflow-hidden md:grid-cols-2 md:h-[480px] lg:h-[520px]">
          <div className="flex flex-col justify-center bg-[#EDE6DB] p-10 lg:p-16">
            <span className="inline-flex w-fit rounded-[4px] bg-[#D4AF37] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest text-[#1A1A1A]">
              Nueva colección
            </span>
            <h1 className="font-heading mt-4 text-4xl text-[#1A1A1A] lg:text-5xl">
              Elegancia en tonos neutros
            </h1>
            <p className="mt-3 text-sm text-[#5E5A54] lg:text-base">
              Prendas atemporales de diseño contemporáneo
            </p>
            <Link
              to="/categoria-mujer"
              className="mt-7 inline-flex w-fit rounded-[4px] bg-[#D4AF37] px-6 py-3 text-xs font-semibold uppercase tracking-widest text-[#1A1A1A] transition-colors hover:bg-[#BE9A2C]"
            >
              Ver colección
            </Link>
          </div>

          <div className="relative min-h-[320px] md:min-h-0">
            {HERO_SLIDES.map((item, index) => (
              <img
                key={item.src}
                src={item.src}
                alt={item.alt}
                className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${
                  index === slide ? 'opacity-100' : 'opacity-0'
                }`}
              />
            ))}
            <div className="absolute bottom-5 left-1/2 z-10 flex -translate-x-1/2 gap-2">
              {HERO_SLIDES.map((_, index) => (
                <button
                  key={index}
                  type="button"
                  aria-label={`Ir a diapositiva ${index + 1}`}
                  onClick={() => setSlide(index)}
                  className={`h-1.5 w-1.5 rounded-full transition-colors ${
                    index === slide ? 'bg-[#FAF9F6]' : 'bg-[#FAF9F6]/45'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Quick filters */}
      <div className="mx-auto max-w-7xl px-6 pb-5 pt-8">
        <div className="flex flex-wrap items-center gap-6" role="tablist" aria-label="Filtros rápidos">
          {QUICK_FILTERS.map((filter) => {
            const active = activeFilter === filter.id;
            return (
              <button
                key={filter.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveFilter(filter.id)}
                className={`pb-1 text-sm transition-colors ${
                  active
                    ? 'border-b-2 border-[#1A1A1A] font-medium text-[#1A1A1A]'
                    : 'border-b-2 border-transparent text-[#5E5A54] hover:text-[#1A1A1A]'
                }`}
              >
                {filter.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Product grid */}
      <section className="mx-auto max-w-7xl px-6 pb-4">
        {loading ? (
          <div className="py-20 text-center">
            <div className="inline-block h-8 w-8 animate-spin rounded-full border-2 border-[#E6E0D6] border-t-[#D4AF37]" />
          </div>
        ) : (
          <ProductGrid products={filteredProducts} />
        )}
      </section>

      {/* Free shipping strip */}
      <div className="py-8 text-center">
        <p className="inline-flex items-center gap-2 text-xs text-[#5E5A54]">
          <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.5}
              d="M8.25 18.75a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 01-1.125-1.125V14.25m0 0V8.625c0-.621.504-1.125 1.125-1.125H9.75v6.75M3.375 14.25h5.625m0 0h6.375m0 0V7.5c0-.621.504-1.125 1.125-1.125h2.25c.357 0 .688.169.895.45l2.4 3.2c.17.227.255.5.255.787v2.313c0 .621-.504 1.125-1.125 1.125H18m0 0a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0"
            />
          </svg>
          Envío gratuito en pedidos superiores a 60 €
        </p>
      </div>
    </>
  );
}
