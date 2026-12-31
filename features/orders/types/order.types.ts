import type { OrderItem } from '@/lib/orders/types';
import type { StorePartPayout } from '@/lib/orders/store-part-payout';

export type OrderStatus = 'pending' | 'preparing' | 'on_the_way' | 'confirmed' | 'paid' | 'packing' | 'at_collection' | 'dispatched' | 'delivered' | 'cancelled' | 'returned';

export interface OrderStatusHistoryItem {
  id: string;
  status: OrderStatus;
  notes: string | null;
  createdAt: string;
  changedByName: string | null;
  /** Corrección manual (regreso a un estado anterior), no un avance del flujo. */
  isReversal?: boolean;
}

export interface Order {
  /**
   * En el panel de pedidos de la tienda y del admin es el id de la parte
   * (`store_orders.id`), no el del pedido: un pedido de varias tiendas tiene una
   * tarjeta por tienda y cada una necesita su propio id (ver `toStoreOrderCard`).
   */
  id: string;
  storeOrderId?: string;
  /** `orders.id`: el pedido completo, para cancelarlo entero. */
  orderId?: string;
  /** Cuántas partes (comercios) tiene el pedido, y cuántas siguen en pie. */
  partCount?: number;
  activePartCount?: number;
  /** Código visible del pedido de esta tienda: MM-2026-001017-1 */
  code?: string;
  /** Código de la compra completa, comun a todas las tiendas del carrito: MM-2026-001017 */
  parentCode?: string;
  /**
   * Cómo sale hacia el mensajero. `consolidated`: es un pedido de varias
   * tiendas; se junta en la bahía de la plaza y sale un solo mensajero, así que
   * la tienda no pide el domicilio.
   */
  fulfillment?: 'store' | 'consolidated';
  /**
   * `store`: lo entrega el domiciliario propio del comercio. No hay Pibox ni
   * «Listo Recogida»: de «Preparando» pasa a «En camino».
   */
  deliveryMode?: 'pibox' | 'store';
  /** El domicilio del comercio con domiciliario propio. */
  storeDeliveryFee?: number | null;
  /** `mercamesa`: lo pagó el comprador con el pedido. `outside`: lo cobra el comercio al entregar. */
  storeDeliveryCollection?: 'mercamesa' | 'outside' | null;
  /** En un pedido de varias tiendas, cómo operaba la plaza al comprarlo. */
  consolidation?: { runnerRequired: boolean; logisticsRequired: boolean };
  /** Cómo va empacada la parte de la tienda, escrito por el tendero. */
  packingNotes?: string | null;
  /** Cuándo el patinador la recogió en el local. */
  collectedAt?: string | null;
  /** Cuándo logística la recibió en la bahía. */
  bayReceivedAt?: string | null;
  date: string;
  storeId: number | string;
  storeName: string;
  storeEmoji: string;
  items: OrderItem[];
  total: number;
  status: OrderStatus;
  buyerId: string;
  address: string;
  /** Indicaciones del comprador para llegar a la puerta (piso, apartamento, referencia). */
  deliveryInstructions?: string | null;
  paymentMethod: string;
  buyerName?: string;
  buyerPhone?: string | null;
  buyerEmail?: string | null;
  buyerDocument?: string | null;
  notes?: string | null;
  paymentStatus?: string;
  discount?: number;
  deliveryFee?: number;
  subtotal?: number;
  /** Comisión de servicio (2,99%) cobrada al comprador. */
  serviceCommission?: number;
  /** Mensajes de seguimiento cobrados al comprador. */
  messagesAmount?: number;
  /** Comisión de plataforma (gastos administrativos sobre el neto). En la factura va dentro de «Domicilio». */
  platformCommission?: number;
  /**
   * El pedido completo, en una tarjeta de parte (panel del comercio y del admin):
   * `subtotal`, `discount`, `deliveryFee` y las comisiones de arriba son del pedido
   * entero; `orderSubtotal` y `orderTotal` también. `subtotal` y `total` de la
   * tarjeta son de la parte.
   */
  orderSubtotal?: number;
  orderTotal?: number;
  /** Lo que se le paga al comercio por su parte, igual que en la dispersión. */
  storePayout?: StorePartPayout;
  history?: OrderStatusHistoryItem[];
}
