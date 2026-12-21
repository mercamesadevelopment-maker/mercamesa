'use client';

import { useCartState } from '@/features/cart/cart-context';
import { ConfirmModal } from '@/components/ui/confirm-modal/ConfirmModal';
import { storeLimitReachedMessage } from '@/lib/offers/offer-limit';

export function CartStoreConflictModal() {
  const cartState = useCartState();
  const conflict = cartState.conflict;

  const handleClose = () => cartState.dispatch({ type: 'CLEAR_CART_STORE_CONFLICT' });

  return (
    <ConfirmModal
      isOpen={conflict !== null}
      onClose={handleClose}
      onConfirm={handleClose}
      title={conflict?.storeLimit ? 'Llegaste al máximo de comercios.' : 'Estos comercios no despachan juntos.'}
      message={
        conflict?.storeLimit ? (
          storeLimitReachedMessage(cartState.maxStores)
        ) : (
        <>
          Tu carrito tiene productos de{' '}
          <strong className="font-bold text-mm-g">
            {conflict?.currentStoreName ?? 'otro comercio'}
          </strong>
          . En un mismo pedido puedes juntar comercios de la misma plaza, porque
          salen en una sola entrega; este comercio despacha desde otro lugar.
          Termina tu pedido o vacía el carrito para comprar acá.
        </>
        )
      }
      confirmText="Entendido"
      cancelText="Cerrar"
      variant="warning"
    />
  );
}
