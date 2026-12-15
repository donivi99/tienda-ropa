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
      {/* Hero split editorial 50/50 — full viewport */}
      <section className="w-full min-h-[calc(100dvh-68px)]">
        <div className="grid min-h-[calc(100dvh-68px)] grid-cols-1 overflow-hidden md:grid-cols-2">
          <div className="flex flex-col justify-center bg-[#EDE6DB] px-8 py-12 sm:px-12 lg:px-20 lg:py-16">
            <span className="inline-flex w-fit rounded-[4px] bg-[#D4AF37] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest text-[#1A1A1A]">
              Nueva colección
            </span>
            <h1 className="font-heading mt-4 text-4xl text-[#1A1A1A] lg:text-5xl xl:text-6xl">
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

          <div className="relative min-h-[50vh] md:min-h-0">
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

      {/* Lo más vendido + filtros + grid */}
      <section className="mx-auto max-w-7xl px-6 py-14">
        <div className="mb-8 flex items-end justify-between gap-6">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-widest text-[#D4AF37]">Selección</p>
            <h2 className="font-heading mt-2 text-3xl text-[#1A1A1A] sm:text-4xl">Lo más vendido</h2>
          </div>
          <Link
            to="/categoria-destacados"
            className="hidden items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#5E5A54] transition-colors hover:text-[#1A1A1A] sm:inline-flex"
          >
            Ver todo
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 8l4 4m0 0l-4 4m4-4H3" />
            </svg>
          </Link>
        </div>

        <div className="mb-6 flex flex-wrap items-center gap-6" role="tablist" aria-label="Filtros rápidos">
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

        {loading ? (
          <div className="py-20 text-center">
            <div className="inline-block h-8 w-8 animate-spin rounded-full border-2 border-[#E6E0D6] border-t-[#D4AF37]" />
          </div>
        ) : (
          <ProductGrid products={filteredProducts} />
        )}

        <div className="mt-10 text-center sm:hidden">
          <Link
            to="/categoria-destacados"
            className="inline-flex items-center gap-2 border border-[#E6E0D6] px-6 py-3 text-xs font-semibold uppercase tracking-widest text-[#5E5A54] transition-colors hover:border-[#D4AF37] hover:text-[#1A1A1A]"
          >
            Ver todos los productos
          </Link>
        </div>
      </section>

      {/* Por qué elegirnos */}
      <section className="mx-auto max-w-7xl px-6">
        <div className="border border-[#E6E0D6] bg-[#FFFFFF] px-8 py-10 sm:px-12">
          <div className="grid items-center gap-10 lg:grid-cols-[1fr_auto_1fr]">
            <div className="space-y-2">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-[#D4AF37]">
                Por qué elegirnos
              </p>
              <h2 className="font-heading text-2xl text-[#1A1A1A] sm:text-3xl">Hecho para durar</h2>
            </div>

            <div className="hidden h-14 w-px bg-[#E6E0D6] lg:block" />

            <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
              {[
                { num: '160+', label: 'Productos' },
                { num: '5k+', label: 'Clientes' },
                { num: '4.9', label: 'Valoración' },
                { num: '48h', label: 'Envío' },
              ].map((s) => (
                <div key={s.label} className="text-center">
                  <p className="text-2xl font-semibold text-[#1A1A1A] sm:text-3xl">{s.num}</p>
                  <p className="mt-1 text-[10px] uppercase tracking-widest text-[#5E5A54]">{s.label}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Colecciones Mujer / Hombre */}
      <section className="mx-auto max-w-7xl px-6 py-14">
        <div className="grid gap-6 lg:grid-cols-2">
          <Link
            to="/categoria-mujer"
            className="group flex min-h-[300px] flex-col justify-between border border-[#E6E0D6] bg-[#EDE6DB] p-8 transition-colors hover:border-[#D4AF37]/50 lg:min-h-[360px] lg:p-10"
          >
            <span className="inline-flex w-fit rounded-[4px] bg-[#D4AF37] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest text-[#1A1A1A]">
              Colección
            </span>
            <div>
              <h2 className="font-heading text-4xl text-[#1A1A1A] sm:text-5xl">Mujer</h2>
              <p className="mt-3 max-w-sm text-sm leading-6 text-[#5E5A54]">
                Siluetas elegantes, tejidos selectos y una estética que habla por sí sola.
              </p>
              <div className="mt-6 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#1A1A1A] transition-all group-hover:gap-3">
                Descubrir
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 8l4 4m0 0l-4 4m4-4H3" />
                </svg>
              </div>
            </div>
          </Link>

          <Link
            to="/categoria-hombre"
            className="group flex min-h-[300px] flex-col justify-between border border-[#E6E0D6] bg-[#FFFFFF] p-8 transition-colors hover:border-[#D4AF37]/50 lg:min-h-[360px] lg:p-10"
          >
            <span className="inline-flex w-fit rounded-[4px] border border-[#E6E0D6] bg-[#FAF9F6] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest text-[#1A1A1A]">
              Colección
            </span>
            <div>
              <h2 className="font-heading text-4xl text-[#1A1A1A] sm:text-5xl">Hombre</h2>
              <p className="mt-3 max-w-sm text-sm leading-6 text-[#5E5A54]">
                Estilo sobrio, prendas versátiles y una propuesta visual limpia y premium.
              </p>
              <div className="mt-6 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#1A1A1A] transition-all group-hover:gap-3">
                Descubrir
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 8l4 4m0 0l-4 4m4-4H3" />
                </svg>
              </div>
            </div>
          </Link>
        </div>
      </section>

      {/* Free shipping strip */}
      <div className="pb-4 text-center">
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

      {/* Essentials de temporada */}
      <section className="mx-auto max-w-7xl px-6 pb-16 pt-10">
        <div className="overflow-hidden border border-[#E6E0D6] bg-[#FFFFFF]">
          <div className="grid lg:grid-cols-2">
            <div className="flex flex-col justify-center p-8 sm:p-10 lg:p-14">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-[#D4AF37]">
                Edición limitada
              </p>
              <h2 className="font-heading mt-4 text-3xl text-[#1A1A1A] sm:text-4xl">
                Essentials de temporada
              </h2>
              <p className="mt-4 max-w-md text-sm leading-7 text-[#5E5A54]">
                Prendas básicas elevadas con tejidos premium y acabados que marcan la diferencia. Piezas
                que no pasan de moda y que combinan con todo.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link
                  to="/categoria-mujer"
                  className="rounded-[4px] bg-[#D4AF37] px-7 py-3 text-xs font-semibold uppercase tracking-widest text-[#1A1A1A] transition-colors hover:bg-[#BE9A2C]"
                >
                  Mujer
                </Link>
                <Link
                  to="/categoria-hombre"
                  className="rounded-[4px] border border-[#E6E0D6] px-7 py-3 text-xs font-semibold uppercase tracking-widest text-[#1A1A1A] transition-colors hover:border-[#D4AF37]"
                >
                  Hombre
                </Link>
              </div>
            </div>
            <div className="relative min-h-[280px] bg-[#EDE6DB] lg:min-h-[360px]">
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="text-center">
                  <p className="font-heading text-6xl text-[#1A1A1A]/15">TR</p>
                  <p className="mt-2 text-[10px] uppercase tracking-[0.4em] text-[#5E5A54]/60">tiendaRopa</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
