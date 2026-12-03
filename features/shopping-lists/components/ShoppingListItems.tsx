'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { formatCOP } from '@/lib/utils/format';
import { displayPrice } from '@/lib/offers/display-price';
import { LIST_QTY_MAX } from '@/lib/shopping-lists/rules';
import { QuantityStepper } from '@/components/ui/quantity-stepper/QuantityStepper';
import { useSession } from '@/features/auth/session-context';
import { getProductPath } from '@/features/products/utils/share-link';
import type { ShoppingListItemView } from '../types/shopping-list.types';

interface ShoppingListItemsProps {
  items: ShoppingListItemView[];
  /** Sin estas dos, la lista es de solo lectura (la compartida). */
  onQtyChange?: (itemId: string, qty: number) => void;
  onRemove?: (itemId: string) => void;
}

/** Los renglones de una lista con el precio de hoy, o «No disponible». */
export function ShoppingListItems({ items, onQtyChange, onRemove }: ShoppingListItemsProps) {
  const session = useSession();

  if (items.length === 0) {
    return (
      <p className="rounded-3xl border border-dashed border-mm-crd bg-white py-10 text-center text-sm text-mm-txw">
        Esta lista está vacía. Agrega productos con el botón de lista de cada tarjeta.
      </p>
    );
  }

  const total = items.reduce((sum, i) => {
    if (!i.product) return sum;
    return sum + displayPrice(i.product, session.role).price * i.quantity;
  }, 0);

  return (
    <div className="space-y-2">
      <ul className="divide-y divide-mm-crd/60 rounded-3xl border border-mm-crd bg-white">
        {items.map((item) => {
          const p = item.product;
          const precio = p ? displayPrice(p, session.role) : null;
          const unit = p?.measurement_units?.abbreviation ?? '';
          return (
            <li key={item.id} className={cn('flex items-center gap-3 p-3 sm:p-4', !p && 'opacity-60')}>
              <ItemThumb src={p?.imageSignedUrl ?? null} />

              <div className="min-w-0 flex-1">
                {p ? (
                  <Link href={getProductPath(item.storeProductId)} className="line-clamp-1 text-sm font-semibold text-tinta hover:underline">
                    {item.name}
                  </Link>
                ) : (
                  <p className="line-clamp-1 text-sm font-semibold text-tinta">{item.name}</p>
                )}
                <p className="line-clamp-1 text-xs text-mm-txs">{item.storeName}</p>
                {precio ? (
                  <p className="font-mono text-[11px] text-mm-txw">
                    <span className={cn('font-bold', precio.hasDiscount ? 'text-arcilla-oscura' : 'text-tinta')}>
                      {formatCOP(precio.price)}
                    </span>
                    {unit && ` / ${unit}`}
                    {Number(p!.stock ?? 0) <= 0 && <span className="ml-2 font-bold text-r">Agotado</span>}
                  </p>
                ) : (
                  <p className="font-mono text-[11px] font-bold uppercase tracking-widest text-r">No disponible</p>
                )}
              </div>

              {onQtyChange ? (
                <QuantityStepper
                  qty={item.quantity}
                  onChange={(q) => onQtyChange(item.id, q)}
                  min={1}
                  max={LIST_QTY_MAX}
                  size="sm"
                />
              ) : (
                <span className="shrink-0 font-mono text-sm font-bold text-tinta">
                  {item.quantity} {unit}
                </span>
              )}

              {onRemove && (
                <button
                  type="button"
                  onClick={() => onRemove(item.id)}
                  aria-label={`Sacar ${item.name} de la lista`}
                  className="shrink-0 rounded-full p-2 text-mm-txw transition-colors hover:bg-rl hover:text-r"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <p className="text-right text-sm text-mm-txs">
        Total aproximado hoy: <span className="font-extrabold text-tinta">{formatCOP(total)}</span>
      </p>
    </div>
  );
}

/** La foto del producto o, si no hay o no carga, la caja. */
function ItemThumb({ src }: { src: string | null }) {
  const [rota, setRota] = useState(false);
  return (
    <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-hueso text-xl">
      {src && !rota ? (
        <img src={src} alt="" className="h-full w-full object-cover" loading="lazy" onError={() => setRota(true)} />
      ) : (
        '📦'
      )}
    </div>
  );
}
