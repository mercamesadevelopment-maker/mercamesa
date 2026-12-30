import { Database } from '@/types/database_generated';
import type { OrderInvoiceLink } from '@/lib/siigo/invoice-link';
import type { BuyerCancelOptions } from '@/lib/orders/cancel-part-rules';

export type OrderDetailRow = Database['public']['Views']['orders_detail_view']['Row'];

export interface OrderProduct {
  store_product_id: string;
  catalog_name: string;
  unit_name: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  /** Precio por unidad antes de la oferta. Nulo en pedidos viejos o sin descuento guardado. */
  list_unit_price?: number | null;
  image_url?: string;
}

export type OrderStatus = Database['public']['Enums']['order_status'];
export type PaymentStatus = Database['public']['Enums']['payment_status'];

// Viven en lib/ porque también los usa el servidor (el MCP de Meteor).
export { ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS } from '@/lib/orders/status-labels';

export interface OrderDetail extends Omit<OrderDetailRow, 'products'> {
  products: OrderProduct[] | null;
  /** La factura de Siigo del pedido, como la ve el comprador (`/api/orders/my-orders`). */
  invoice?: OrderInvoiceLink | null;
  /** Hasta cuándo el comprador puede cambiar la dirección (`lib/orders/address-change.ts`). */
  address_change_until?: string | null;
  /** Qué puede cancelar el comprador desde esta tarjeta (`buyerCancelOptions`). */
  cancel_options?: BuyerCancelOptions;
  /** Se puede devolver a la canasta para cambiarlo («Modificar pedido», `canEditUnpaid`). */
  edit_unpaid?: boolean;
  /** Tiene un pago abierto en ZonaPagos: mientras tanto no se modifica ni se cancela. */
  payment_in_process?: boolean;
}

export interface OrderStatusHistoryItem {
  id: string;
  status: OrderStatus;
  notes: string | null;
  createdAt: string;
  changedByName: string | null;
  /** Corrección manual (regreso a un estado anterior), no un avance del flujo. */
  isReversal?: boolean;
}

export interface PaginationMeta {
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface OrderStats {
  totalOrders: number;
  totalSpent: number;
  thisWeekOrders: number;
}
