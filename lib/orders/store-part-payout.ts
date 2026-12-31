import { payoutDeliveryAmount } from '@/lib/delivery/own-delivery';

/**
 * Lo que MercaMesa le paga al comercio por su parte de un pedido: lo mismo que
 * sale en la dispersión.
 *
 * - La dispersión paga `store_orders.subtotal` y, si el comercio entregó con su
 *   propio domiciliario y el comprador lo pagó con el pedido, ese domicilio
 *   (`build-draft.ts`, `payoutDeliveryAmount`).
 * - Lo cancelado con «No lo tengo» no baja el subtotal: se descuenta con un
 *   `store_charges` por cantidad × precio (`cancel-order-item.ts`). Acá se resta
 *   igual, para que el valor sea el que de verdad recibe.
 * - Una parte cancelada o devuelta no se paga.
 *
 * Los gastos administrativos, los mensajes y el domicilio de Pibox son de
 * MercaMesa: no entran.
 */

export interface StorePartPayoutInput {
  status: string;
  subtotal: number;
  items: { qty: number; cancelledQty?: number; price: number }[];
  order: {
    delivery_mode?: string | null;
    store_delivery_fee?: number | string | null;
    store_delivery_collection?: string | null;
  };
}

export interface StorePartPayout {
  products: number;
  /** El domicilio propio que MercaMesa cobró con el pedido y le paga al comercio. */
  ownDelivery: number;
  /** Lo cancelado por el comercio, que se le descuenta. */
  cancelledProducts: number;
  total: number;
}

const NOT_PAID = new Set(['cancelled', 'returned']);

export function storePartPayout(input: StorePartPayoutInput): StorePartPayout {
  const products = Math.max(0, Number(input.subtotal) || 0);
  const ownDelivery = payoutDeliveryAmount(input.order);
  const cancelledProducts = Math.round(
    input.items.reduce((suma, i) => suma + Math.max(0, Number(i.cancelledQty ?? 0)) * Number(i.price || 0), 0)
  );

  if (NOT_PAID.has(input.status)) {
    return { products, ownDelivery, cancelledProducts, total: 0 };
  }
  return {
    products,
    ownDelivery,
    cancelledProducts,
    total: Math.max(0, products + ownDelivery - cancelledProducts),
  };
}
