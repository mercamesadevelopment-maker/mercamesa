import { useEffect, useState } from 'react';
import { AlertTriangle, PackageX } from 'lucide-react';
import { Modal } from '@/components/ui/modal/modal';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/form-fields';
import { formatCOP } from '@/lib/utils/format';
import { orderItemQtyLabel, orderItemUnit } from '@/lib/orders/item-image';
import { MIN_CANCEL_REASON, cancelQuantityError, remainingQuantity } from '@/lib/orders/cancel-part-rules';
import type { OrderItem } from '@/lib/orders/types';

interface CancelItemModalProps {
  /** La línea a cancelar; `null` cierra el modal. */
  item: OrderItem | null;
  /** Es la única línea viva de la parte: cancelarla completa cancela la parte (o el pedido). */
  isLastLine: boolean;
  onClose: () => void;
  /** Lanza si no se pudo: el motivo se muestra acá y el modal no se cierra. */
  onConfirm: (input: { quantity: number; reason: string }) => Promise<void>;
}

/**
 * El comercio no tiene un producto del pedido, o no todo lo pedido. Se cancela
 * esa cantidad y el resto del pedido sale.
 *
 * El motivo es obligatorio porque lo lee el comprador.
 */
export function CancelItemModal({ item, isLastLine, onClose, onConfirm }: CancelItemModalProps) {
  const queda = item ? remainingQuantity({ quantity: item.qty, refunded: item.cancelledQty ?? 0 }) : 0;
  const [cantidad, setCantidad] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setCantidad(item ? String(queda) : '');
    setReason('');
    setError(null);
    setIsSubmitting(false);
  }, [item, queda]);

  const quantity = Number(cantidad.replace(',', '.'));
  const errorCantidad = cantidad ? cancelQuantityError(quantity, queda) : null;
  const completa = !errorCantidad && quantity >= queda;
  const canSubmit = !!cantidad && !errorCantidad && reason.trim().length >= MIN_CANCEL_REASON && !isSubmitting;

  const handleConfirm = async () => {
    if (!canSubmit) return;
    try {
      setIsSubmitting(true);
      setError(null);
      await onConfirm({ quantity, reason: reason.trim() });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cancelar este producto.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal isOpen={!!item} onClose={onClose} title="No tengo este producto" maxWidth="max-w-md">
      {item && (
        <div className="p-6 space-y-5">
          <div className="rounded-2xl border border-mm-crd bg-mm-gbg/20 p-4">
            <p className="text-sm font-bold text-mm-g break-words">{item.name}</p>
            <p className="mt-1 font-mono text-[11px] text-mm-txs">
              Pedido: {orderItemQtyLabel(item.qty, item.unit)} · {formatCOP(item.price)} / {orderItemUnit(item.unit)}
              {(item.cancelledQty ?? 0) > 0 && ` · ya cancelado: ${orderItemQtyLabel(item.cancelledQty ?? 0, item.unit)}`}
            </p>
          </div>

          <Input
            label={`¿Cuánto no tienes? (${orderItemUnit(item.unit)})`}
            type="number"
            inputMode="decimal"
            min={0}
            step="any"
            value={cantidad}
            onChange={(e) => setCantidad(e.target.value)}
            error={errorCantidad ?? undefined}
            hint={`Quedan ${orderItemQtyLabel(queda, item.unit)} por despachar.`}
          />

          <div className="flex items-start gap-3 bg-amber-50 p-4 rounded-2xl border border-amber-200">
            <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900 font-semibold leading-relaxed space-y-1.5">
              {completa && isLastLine ? (
                <p>
                  Es lo único que queda de tu comercio en este pedido: se cancela todo lo tuyo y al comprador se le
                  devuelve lo que pagó como saldo a favor (con el domicilio, si ya no sale nada).
                </p>
              ) : (
                <p>
                  Al comprador se le devuelve lo que pagó por esto como saldo a favor y el resto del pedido sigue. Esta
                  cantidad no se te paga.
                </p>
              )}
              <p>No se puede deshacer. Recuerda actualizar tu inventario.</p>
            </div>
          </div>

          <Textarea
            label="Motivo (lo lee el comprador)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Ej: Se nos agotó y no nos llega hasta mañana."
            rows={3}
          />

          {error && (
            <p className="text-xs text-red-700 font-semibold bg-red-50 border border-red-200 rounded-xl p-3">{error}</p>
          )}

          <div className="flex justify-end gap-3 pt-1">
            <Button variant="outline" size="sm" onClick={onClose} disabled={isSubmitting} className="rounded-xl px-4 h-10 font-bold">
              Volver
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={handleConfirm}
              disabled={!canSubmit}
              loading={isSubmitting}
              className="rounded-xl px-5 h-10 font-bold text-xs"
            >
              <PackageX className="w-4 h-4 mr-1" />
              {completa && isLastLine ? 'Cancelar todo' : 'Cancelar producto'}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
