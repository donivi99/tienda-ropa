import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="border-t border-[#E6E0D6] bg-[#FAF9F6]">
      <div className="mx-auto max-w-7xl px-6">
        <div className="grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-4">
            <Link to="/" className="inline-block text-lg font-bold tracking-tight text-[#1A1A1A]">
              tiendaRopa
            </Link>
            <p className="text-sm leading-6 text-[#5E5A54]">
              Prendas atemporales de diseño contemporáneo. Calidad y estilo en tonos neutros.
            </p>
          </div>

          <div>
            <h4 className="mb-4 text-[11px] font-semibold uppercase tracking-widest text-[#1A1A1A]">Tienda</h4>
            <ul className="space-y-2.5 text-sm text-[#5E5A54]">
              <li><Link to="/categoria-mujer" className="transition-colors hover:text-[#1A1A1A]">Mujer</Link></li>
              <li><Link to="/categoria-hombre" className="transition-colors hover:text-[#1A1A1A]">Hombre</Link></li>
              <li><Link to="/categoria-ninos" className="transition-colors hover:text-[#1A1A1A]">Niños</Link></li>
              <li><Link to="/categoria-destacados" className="transition-colors hover:text-[#1A1A1A]">Destacados</Link></li>
              <li><Link to="/sobre-nosotros" className="transition-colors hover:text-[#1A1A1A]">Sobre nosotros</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="mb-4 text-[11px] font-semibold uppercase tracking-widest text-[#1A1A1A]">Ayuda</h4>
            <ul className="space-y-2.5 text-sm text-[#5E5A54]">
              <li><span>Envíos</span></li>
              <li><span>Devoluciones</span></li>
              <li><span>Guía de tallas</span></li>
              <li><span>Preguntas frecuentes</span></li>
            </ul>
          </div>

          <div>
            <h4 className="mb-4 text-[11px] font-semibold uppercase tracking-widest text-[#1A1A1A]">Contacto</h4>
            <ul className="space-y-2.5 text-sm text-[#5E5A54]">
              <li>hola@tiendaropa.com</li>
              <li>+34 600 123 456</li>
              <li>Lun - Vie, 9:00 - 18:00</li>
            </ul>
          </div>
        </div>

        <div className="flex flex-col items-center justify-between gap-4 border-t border-[#E6E0D6] py-6 sm:flex-row">
          <p className="text-xs text-[#5E5A54]">&copy; {new Date().getFullYear()} tiendaRopa. Todos los derechos reservados.</p>
          <div className="flex gap-5 text-xs text-[#5E5A54]">
            <span>Política de privacidad</span>
            <span>Términos y condiciones</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
