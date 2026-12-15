import { Link } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';

interface Props {
  open: boolean;
  onClose: () => void;
}

export default function CartDrawer({ open, onClose }: Props) {
  const { items, subtotal, shippingFee, totalFinal, deliveryMethod, updateQuantity, removeItem } = useCart();
  const { user } = useAuth();

  if (!open) return null;

  return (
    <>
      <div className="fixed inset-0 z-50 bg-[#1A1A1A]/40" onClick={onClose} />
      <div className="fixed right-0 top-0 z-50 flex h-full w-full max-w-md flex-col border-l border-[#E6E0D6] bg-[#FAF9F6]">
        <div className="flex items-center justify-between border-b border-[#E6E0D6] p-4">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-[#1A1A1A]">
            Carrito ({items.length})
          </h2>
          <button
            onClick={onClose}
            className="p-1 text-[#5E5A54] transition-colors hover:text-[#1A1A1A]"
            aria-label="Cerrar carrito"
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {items.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#5E5A54]">Tu carrito está vacío</p>
          ) : (
            items.map((item) => (
              <div
                key={`${item.productId}-${item.selectedSize}-${item.selectedColor}`}
                className="flex gap-3 border-b border-[#E6E0D6] pb-4"
              >
                <img
                  src={item.image}
                  alt={item.name}
                  className="h-24 w-20 rounded-[4px] object-cover bg-[#F4F1EB]"
                />
                <div className="flex-1">
                  <h3 className="text-sm font-medium text-[#1A1A1A]">{item.name}</h3>
                  <p className="text-xs text-[#5E5A54]">
                    {item.selectedSize} / {item.selectedColor}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-[#1A1A1A]">{item.price.toFixed(2)}€</p>
                  <div className="mt-2 flex items-center gap-2">
                    <button
                      onClick={() =>
                        updateQuantity(item.productId, item.selectedSize, item.selectedColor, item.quantity - 1)
                      }
                      className="flex h-6 w-6 items-center justify-center rounded-[4px] border border-[#E6E0D6] text-sm text-[#1A1A1A] transition-colors hover:border-[#D4AF37]"
                    >
                      -
                    </button>
                    <span className="text-sm text-[#1A1A1A]">{item.quantity}</span>
                    <button
                      onClick={() =>
                        updateQuantity(item.productId, item.selectedSize, item.selectedColor, item.quantity + 1)
                      }
                      disabled={item.quantity >= item.maxStock}
                      aria-label="Aumentar cantidad"
                      className="flex h-6 w-6 items-center justify-center rounded-[4px] border border-[#E6E0D6] text-sm text-[#1A1A1A] transition-colors hover:border-[#D4AF37] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      +
                    </button>
                    <button
                      onClick={() => removeItem(item.productId, item.selectedSize, item.selectedColor)}
                      className="ml-auto text-xs text-[#5E5A54] transition-colors hover:text-[#1A1A1A]"
                    >
                      Eliminar
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {items.length > 0 && (
          <div className="space-y-3 border-t border-[#E6E0D6] p-4">
            <div className="space-y-1">
              <div className="flex justify-between text-sm">
                <span className="text-[#5E5A54]">Subtotal</span>
                <span className="text-[#1A1A1A]">{subtotal.toFixed(2)}€</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-[#5E5A54]">Envío</span>
                <span className="text-[#1A1A1A]">{deliveryMethod ? `${shippingFee.toFixed(2)}€` : '-'}</span>
              </div>
            </div>
            <div className="flex justify-between border-t border-[#E6E0D6] pt-2 text-base font-semibold">
              <span className="text-[#1A1A1A]">Total</span>
              <span className="text-[#1A1A1A]">
                {deliveryMethod ? totalFinal.toFixed(2) : subtotal.toFixed(2)}€
              </span>
            </div>
            <Link
              to={user ? '/finalizar-compra' : '/iniciar-sesion'}
              onClick={onClose}
              className="block w-full rounded-[4px] bg-[#D4AF37] py-3 text-center text-xs font-semibold uppercase tracking-widest text-[#1A1A1A] transition-colors hover:bg-[#BE9A2C]"
            >
              Tramitar Pedido
            </Link>
          </div>
        )}
      </div>
    </>
  );
}
