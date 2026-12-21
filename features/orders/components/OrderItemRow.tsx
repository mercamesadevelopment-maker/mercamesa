import { MessageSquare, PackageX } from 'lucide-react';
import { ProductThumb } from '@/components/ui/product-thumb';
import { cn } from '@/lib/utils/cn';
import { formatCOP } from '@/lib/utils/format';
import { orderItemQtyLabel, orderItemUnit } from '@/lib/orders/item-image';
import { remainingQuantity } from '@/lib/orders/cancel-part-rules';
import type { OrderItem } from '@/lib/orders/types';

interface OrderItemRowProps {
  item: OrderItem;
  /** El comercio no lo tiene: abre la cancelación de esta línea. Sin ella no se ofrece. */
  onCancel?: (item: OrderItem) => void;
}

/**
 * Un producto del pedido, como lo ve quien lo arma. Lo cancelado se muestra
 * tachado para no empacarlo.
 */
export function OrderItemRow({ item, onCancel }: OrderItemRowProps) {
  const cancelado = item.cancelledQty ?? 0;
  const queda = remainingQuantity({ quantity: item.qty, refunded: cancelado });
  const todoCancelado = cancelado > 0 && queda <= 0;
  // Lo que se despacha; si se canceló todo, lo pedido, tachado.
  const mostrada = cancelado > 0 && !todoCancelado ? queda : item.qty;

  return (
    <div
      className={cn(
        'p-3.5 rounded-2xl border transition-all',
        todoCancelado ? 'bg-red-50/40 border-red-100' : 'bg-mm-gbg/10 border-mm-crd/40 hover:border-mm-g/20'
      )}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {/* La foto del catálogo, para reconocer el producto al empacarlo. Sin
              foto, el emoji de siempre. */}
          <ProductThumb
            src={item.image}
            alt={item.name}
            className={cn('h-14 w-14 rounded-xl border border-mm-crd/60 bg-white', todoCancelado && 'opacity-50')}
            fallback={
              <span className="text-2xl select-none" role="img" aria-label="Producto sin foto">
                {item.emoji || '📦'}
              </span>
            }
          />
          <div className="min-w-0">
            <p className={cn('text-sm font-bold text-mm-g line-clamp-2 break-words', todoCancelado && 'line-through opacity-60')}>
              {item.name}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span
                className={cn(
                  'rounded-lg bg-tinta px-2 py-0.5 font-mono text-[11px] font-bold text-hueso',
                  todoCancelado && 'line-through opacity-60'
                )}
              >
                {orderItemQtyLabel(mostrada, item.unit)}
              </span>
              <span className="font-mono text-[11px] text-mm-txs">
                {formatCOP(item.price)} / {orderItemUnit(item.unit)}
              </span>
              {cancelado > 0 && (
                <span className="rounded-lg bg-red-100 px-2 py-0.5 font-mono text-[11px] font-bold text-red-800">
                  {todoCancelado ? 'Cancelado' : `Cancelado ${orderItemQtyLabel(cancelado, item.unit)} de ${orderItemQtyLabel(item.qty, item.unit)}`}
                </span>
              )}
            </div>
          </div>
        </div>
        {/* En celular va debajo, para que el nombre del producto tenga todo el ancho. */}
        <div className="flex flex-row-reverse items-center justify-between gap-1.5 shrink-0 sm:flex-col sm:items-end">
          <span className={cn('text-sm font-black text-mm-g whitespace-nowrap', todoCancelado && 'line-through opacity-60')}>
            {formatCOP(item.price * mostrada)}
          </span>
          {onCancel && queda > 0 && (
            <button
              type="button"
              onClick={() => onCancel(item)}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-red-700 hover:underline underline-offset-2"
            >
              <PackageX className="w-3.5 h-3.5" /> No lo tengo
            </button>
          )}
        </div>
      </div>
      {/* La indicación del comprador para este producto. Va en ámbar, como las
          notas del pedido: es algo que el comercio tiene que leer antes de empacar. */}
      {item.notes && !todoCancelado && (
        <p className="mt-2.5 flex items-start gap-1.5 rounded-xl bg-amber-50 border border-amber-100 px-3 py-2 text-xs text-amber-900 font-medium">
          <MessageSquare className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-700" />
          <span>
            <span className="font-bold">Indicación del cliente:</span> {item.notes}
          </span>
        </p>
      )}
    </div>
  );
}
