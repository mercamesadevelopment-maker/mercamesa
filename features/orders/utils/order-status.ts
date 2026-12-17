import {
  Bell, Loader2, Truck, CheckCircle2, XCircle, History, ClipboardList,
  type LucideIcon,
} from 'lucide-react';
import { OrderStatus } from '@/features/orders/types/order.types';
import { STORE_STATUS_LABELS } from '@/lib/orders/status-labels';
import { courierOwnsStep } from '@/lib/orders/status-transitions';

export interface OrderStatusConfig {
  label: string;
  icon: LucideIcon;
  /** Badge sólido de la tarjeta en el listado. */
  badgeColor: string;
  /** Pill suave del encabezado del detalle. */
  pillColor: string;
  /** Texto corto del botón de avance en la tarjeta. */
  action: string | null;
  /** Texto largo del botón de avance en el detalle. */
  detailAction: string | null;
  next: OrderStatus | null;
  /** Por qué no hay botón: el paso lo da el mensajero de Picap. */
  courierNote?: string;
}

/**
 * Etiqueta, colores y siguiente paso de cada estado en el panel de vendedor/admin.
 * Antes estaba copiado en `OrdersView` y en `OrderDetailModal`.
 */
export function getStatusConfig(
  status: OrderStatus,
  deliveryMode?: string | null,
  /** Si se sabe: hay mensajero de Picap vigente y quién mira. Sin esto, el botón sale como siempre. */
  courier?: { courierActive: boolean; isAdmin: boolean }
): OrderStatusConfig {
  const base = baseStatusConfig(status);
  // Con domiciliario propio del comercio no hay «Listo Recogida»: el comercio lo
  // saca a entregar y lo marca entregado él mismo.
  if (deliveryMode === 'store' && status === 'packing') {
    return { ...base, action: 'Salió a entregar', detailAction: 'Salió a entregar', next: 'dispatched' };
  }
  // Con mensajero de Picap, «En camino» y «Entregado» los ponen sus avisos: el
  // comercio no tiene botón (`courierOwnsStep`; el servidor lo rechaza igual).
  if (
    courier &&
    base.next &&
    courierOwnsStep({ target: base.next, mode: deliveryMode, hasActiveCourier: courier.courierActive, isAdmin: courier.isAdmin })
  ) {
    return { ...base, action: null, detailAction: null, next: null, courierNote: COURIER_NOTE };
  }
  return base;
}

/** Lo que ve el comercio en vez del botón cuando el paso lo da Picap. */
export const COURIER_NOTE = 'Lo marca Picap con el mensajero';

function baseStatusConfig(status: OrderStatus): OrderStatusConfig {
  switch (status) {
    case 'pending':
      return {
        label: STORE_STATUS_LABELS.pending,
        icon: Bell,
        badgeColor: 'bg-mm-oro text-white',
        pillColor: 'bg-mm-orl text-mm-oro border-mm-oro/20',
        action: 'Confirmar',
        detailAction: 'Confirmar Pedido',
        next: 'confirmed',
      };
    case 'confirmed':
      return {
        label: STORE_STATUS_LABELS.confirmed,
        icon: CheckCircle2,
        badgeColor: 'bg-indigo-600 text-white',
        pillColor: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        action: 'Preparar',
        detailAction: 'Iniciar Empaque',
        next: 'packing',
      };
    case 'paid':
      return {
        label: STORE_STATUS_LABELS.paid,
        icon: CheckCircle2,
        badgeColor: 'bg-emerald-600 text-white',
        pillColor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        action: 'Preparar',
        detailAction: 'Iniciar Empaque',
        next: 'packing',
      };
    case 'packing':
      return {
        label: STORE_STATUS_LABELS.packing,
        icon: Loader2,
        badgeColor: 'bg-blue text-white',
        pillColor: 'bg-blue-50 text-blue-700 border-blue-200',
        action: 'Listo Recogida',
        detailAction: 'Listo para Recoger',
        next: 'at_collection',
      };
    case 'at_collection':
      return {
        label: STORE_STATUS_LABELS.at_collection,
        icon: ClipboardList,
        badgeColor: 'bg-purple-600 text-white',
        pillColor: 'bg-purple-50 text-purple-700 border-purple-200',
        action: 'Despachar',
        detailAction: 'Despachar Pedido',
        next: 'dispatched',
      };
    case 'dispatched':
      return {
        label: STORE_STATUS_LABELS.dispatched,
        icon: Truck,
        badgeColor: 'bg-mm-g text-white',
        pillColor: 'bg-amber-50 text-amber-700 border-amber-200',
        action: 'Entregado',
        detailAction: 'Marcar como Entregado',
        next: 'delivered',
      };
    case 'delivered':
      return {
        label: STORE_STATUS_LABELS.delivered,
        icon: CheckCircle2,
        badgeColor: 'bg-mm-gbg text-mm-txs',
        pillColor: 'bg-green-50 text-green-700 border-green-200',
        action: null,
        detailAction: null,
        next: null,
      };
    case 'returned':
      return {
        label: STORE_STATUS_LABELS.returned,
        icon: History,
        badgeColor: 'bg-slate-500 text-white',
        pillColor: 'bg-slate-50 text-slate-700 border-slate-200',
        action: null,
        detailAction: null,
        next: null,
      };
    default: // cancelled
      return {
        label: STORE_STATUS_LABELS.cancelled,
        icon: XCircle,
        badgeColor: 'bg-r text-white',
        pillColor: 'bg-red-50 text-red-700 border-red-200',
        action: null,
        detailAction: null,
        next: null,
      };
  }
}

/**
 * Estados a los que se puede regresar un pedido: los que ya aparecen en su
 * historial (en orden cronológico, sin repetir) más `pending`, que es el estado
 * de nacimiento, excluyendo el actual. Misma regla que valida
 * `revert_store_order_status` en la base.
 */
export function getRevertTargets(
  currentStatus: OrderStatus,
  history: { status: OrderStatus }[] = []
): OrderStatus[] {
  const seen = new Set<OrderStatus>(['pending']);
  const targets: OrderStatus[] = ['pending'];

  for (const h of history) {
    if (!seen.has(h.status)) {
      seen.add(h.status);
      targets.push(h.status);
    }
  }

  return targets.filter((s) => s !== currentStatus);
}
