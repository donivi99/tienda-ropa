import { useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { signOut } from 'firebase/auth';
import { getFirebaseAuth } from '../config/firebase';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { PROFILE_ROUTES } from '../constants/profileRoutes';
import CartDrawer from './CartDrawer';

const CATEGORIES = [
  { label: 'Inicio', path: '/' },
  { label: 'Hombre', path: '/categoria-hombre' },
  { label: 'Mujer', path: '/categoria-mujer' },
  { label: 'Niños', path: '/categoria-ninos' },
  { label: 'Destacados', path: '/categoria-destacados' },
  { label: 'Sobre Nosotros', path: '/sobre-nosotros' },
];

function SearchIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-4.35-4.35M11 18a7 7 0 100-14 7 7 0 000 14z" />
    </svg>
  );
}

function HeartIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.5}
        d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z"
      />
    </svg>
  );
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

function UserIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.5}
        d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z"
      />
    </svg>
  );
}

function MenuIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}

function CloseIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M6 18L18 6M6 6l12 12" />
    </svg>
  );
}

function navItemClass(isActive: boolean) {
  return isActive
    ? 'text-sm text-[#1A1A1A] pb-1 border-b-2 border-[#1A1A1A]'
    : 'text-sm text-[#5E5A54] hover:text-[#1A1A1A] transition-colors pb-1 border-b-2 border-transparent';
}

export default function Navbar() {
  const { totalItems } = useCart();
  const { user, isAdmin } = useAuth();
  const location = useLocation();
  const [cartOpen, setCartOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await signOut(getFirebaseAuth());
  };

  const isNavActive = (path: string) => {
    if (path === '/') return location.pathname === '/';
    return location.pathname === path || location.pathname.startsWith(`${path}/`);
  };

  return (
    <>
      <nav className="sticky top-0 z-40 border-b border-[#E6E0D6] bg-[#FAF9F6]">
        <div className="mx-auto flex h-[68px] max-w-7xl items-center justify-between px-6">
          <Link to="/" className="shrink-0 text-lg font-bold tracking-tight text-[#1A1A1A]">
            tiendaRopa
          </Link>

          <div className="hidden items-center gap-7 lg:flex">
            {CATEGORIES.map((cat) => (
              <Link key={cat.path} to={cat.path} className={navItemClass(isNavActive(cat.path))}>
                {cat.label}
              </Link>
            ))}
          </div>

          <div className="flex items-center gap-1 sm:gap-2">
            <button
              type="button"
              className="hidden p-2 text-[#1A1A1A] transition-colors hover:text-[#D4AF37] sm:inline-flex"
              aria-label="Buscar"
            >
              <SearchIcon />
            </button>

            <Link
              to="/categoria-destacados"
              className="hidden p-2 text-[#1A1A1A] transition-colors hover:text-[#D4AF37] sm:inline-flex"
              aria-label="Favoritos y destacados"
            >
              <HeartIcon />
            </Link>

            {user ? (
              <>
                {isAdmin && (
                  <Link
                    to="/administrador"
                    className="mr-1 hidden px-2 py-1 text-[11px] font-semibold uppercase tracking-widest text-[#5E5A54] transition-colors hover:text-[#D4AF37] md:inline"
                  >
                    Admin
                  </Link>
                )}
                <NavLink
                  to={PROFILE_ROUTES.overview}
                  className={({ isActive }) =>
                    `p-2 transition-colors ${isActive ? 'text-[#D4AF37]' : 'text-[#1A1A1A] hover:text-[#D4AF37]'}`
                  }
                  aria-label="Mi cuenta"
                >
                  <UserIcon />
                </NavLink>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="hidden px-2 py-1 text-[11px] font-semibold uppercase tracking-widest text-[#5E5A54] transition-colors hover:text-[#1A1A1A] md:inline"
                >
                  Salir
                </button>
              </>
            ) : (
              <Link
                to="/iniciar-sesion"
                className="p-2 text-[#1A1A1A] transition-colors hover:text-[#D4AF37]"
                aria-label="Iniciar sesión"
              >
                <UserIcon />
              </Link>
            )}

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="relative p-2 text-[#1A1A1A] transition-colors hover:text-[#D4AF37]"
              aria-label="Abrir carrito"
            >
              <BagIcon />
              {totalItems > 0 && (
                <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#D4AF37] px-1 text-[10px] font-semibold text-[#1A1A1A]">
                  {totalItems > 99 ? '99+' : totalItems}
                </span>
              )}
            </button>

            <button
              type="button"
              className="p-2 text-[#1A1A1A] lg:hidden"
              aria-label={mobileOpen ? 'Cerrar menú' : 'Abrir menú'}
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen((v) => !v)}
            >
              {mobileOpen ? <CloseIcon /> : <MenuIcon />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div className="border-b border-[#E6E0D6] bg-[#FAF9F6] lg:hidden">
            <div className="mx-auto flex max-w-7xl flex-col gap-1 px-6 py-4">
              {CATEGORIES.map((cat) => (
                <Link
                  key={cat.path}
                  to={cat.path}
                  onClick={() => setMobileOpen(false)}
                  className={`py-2 text-sm ${isNavActive(cat.path) ? 'font-medium text-[#1A1A1A]' : 'text-[#5E5A54]'}`}
                >
                  {cat.label}
                </Link>
              ))}
              {user && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    void handleLogout();
                  }}
                  className="mt-2 py-2 text-left text-sm text-[#5E5A54]"
                >
                  Salir
                </button>
              )}
            </div>
          </div>
        )}
      </nav>

      <CartDrawer open={cartOpen} onClose={() => setCartOpen(false)} />
    </>
  );
}
