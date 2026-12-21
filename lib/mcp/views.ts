import type { StorePriceChange } from '@/lib/store-products/price-history';
import { PQRS_OUTCOME_LABELS, PQRS_STATUS_LABELS, type PqrsDetail, type PqrsSummary } from '@/lib/pqrs/types';
import type { InventoryItem } from '@/lib/store-products/store-inventory';
import type { toStorefrontItem } from '@/lib/store-products/storefront';
import { buyerInvoiceConcepts } from '@/lib/pricing/buyer-concepts';

/**
 * Lo que sale del MCP hacia Meteor, recortado a propósito: cada vista nombra
 * los campos que entrega en vez de pasar el objeto de la app. Así un campo
 * nuevo de la app no llega al chat sin que alguien lo decida.
 */

type StorefrontItem = ReturnType<typeof toStorefrontItem>;

export function toProductView(p: StorefrontItem, code: string | null = null) {
  return {
    id: p.id,
    // El de la tienda (MM-000123 o el suyo); con él o con `id` lo cambia actualizar_precio.
    codigo: code,
    nombre: p.catalog_products.name,
    categoria: p.catalog_products.categories?.name ?? null,
    tienda: p.stores.name,
    tienda_id: p.store_id,
    plaza: p.stores.marketplaces?.name ?? null,
    unidad: p.measurement_units?.abbreviation ?? null,
    precio: p.price_per_unit,
    precio_oferta: p.offer ? p.offer.finalPrice : null,
    oferta: p.offer?.label ?? null,
    // Más de esto no entra al pedido (`reglas_de_compra`).
    maximo_por_pedido: p.offer?.maxQtyPerOrder ?? null,
    // «Se vende desde 20 kg»: menos de esto no entra al pedido (`reglas_de_compra`).
    cantidad_minima: p.min_order_qty > 1 ? p.min_order_qty : null,
    existencias: p.stock,
    imagen: p.imageSignedUrl,
  };
}

export function toCaseSummaryView(c: PqrsSummary) {
  return {
    codigo: c.code,
    motivo: c.reasonLabel,
    estado: c.status,
    estado_texto: PQRS_STATUS_LABELS[c.status] ?? c.status,
    resultado: c.outcome ? PQRS_OUTCOME_LABELS[c.outcome] ?? c.outcome : null,
    tienda: c.storeName,
    pedido: c.orderCode,
    creado: c.createdAt,
    actualizado: c.updatedAt,
  };
}

/**
 * El caso como lo puede leer el comprador por el chat: sin mensajes internos,
 * sin nombres de quien atendió (solo si fue la tienda o MercaMesa) y sin
 * adjuntos, que llevan enlaces firmados.
 */
export function toCaseView(c: PqrsDetail) {
  return {
    ...toCaseSummaryView(c),
    descripcion: c.description,
    productos: c.items.map((i) => ({ nombre: i.name, cantidad: i.quantity, unidad: i.unit })),
    respuesta_de_la_tienda: c.storeResponse,
    resuelto: c.resolvedAt,
    notas_de_resolucion: c.resolutionNotes,
    conversacion: c.messages
      .filter((m) => !m.isInternal)
      .map((m) => ({ de: m.authorAs, mensaje: m.body, fecha: m.createdAt })),
    devolucion: c.refund
      ? { total: c.refund.total, metodo: c.refund.method, estado: c.refund.status, pagada: c.refund.moneyPaidAt }
      : null,
  };
}

type OrderSummary = import('@/lib/orders/buyer-orders').BuyerOrderSummary;
type OrderDetail = import('@/lib/orders/buyer-orders').BuyerOrderDetail;

export function toOrderSummaryView(o: OrderSummary) {
  return {
    codigo: o.code,
    fecha: o.createdAt,
    estado: o.status,
    estado_texto: o.statusLabel,
    pago: o.paymentStatus,
    pago_texto: o.paymentStatusLabel,
    total: o.total,
    // Un pedido de varias tiendas tiene una parte por tienda, cada una con su estado.
    partes: o.parts.map((p) => ({ codigo: p.code, tienda: p.storeName, estado: p.status, estado_texto: p.statusLabel })),
  };
}

export function toOrderDetailView(o: OrderDetail) {
  const conceptos = buyerInvoiceConcepts(o.subtotal, o.total, o.storeDelivery ?? null);
  return {
    ...toOrderSummaryView(o),
    // Los dos conceptos de la factura: lo del tendero y todo lo de MercaMesa
    // (domicilio, gastos administrativos y operativos). Nunca «servicio».
    valores: {
      productos_de_terceros: conceptos.thirdPartyProducts,
      domicilio: conceptos.delivery,
      // Con domiciliario propio del comercio: su domicilio va aparte y, si se
      // cobra por fuera, el comprador se lo paga al recibir.
      ...(conceptos.storeDelivery
        ? {
            domicilio_del_comercio: conceptos.storeDelivery.fee,
            domicilio_se_paga: conceptos.storeDelivery.collection === 'mercamesa' ? 'con_el_pedido' : 'al_recibir',
          }
        : {}),
      descuento: o.discount,
      saldo_a_favor_usado: o.creditApplied,
      total: o.total,
    },
    entrega: o.storeDelivery ? 'comercio' : 'pibox',
    direccion: o.deliveryAddress
      ? { municipio: o.deliveryAddress.municipality, barrio: o.deliveryAddress.neighborhood, direccion: o.deliveryAddress.addressLine }
      : null,
    partes: o.parts.map((p) => ({
      codigo: p.code,
      tienda: p.storeName,
      estado: p.status,
      estado_texto: p.statusLabel,
      productos: p.products.map((i) => ({
        nombre: i.name,
        cantidad: i.quantity,
        cantidad_cancelada: i.cancelledQuantity,
        unidad: i.unit,
        precio_unitario: i.unitPrice,
        total: i.total,
      })),
      historial: p.history.map((h) => ({ estado: h.status, estado_texto: h.statusLabel, fecha: h.at })),
      domicilio: p.delivery
        ? {
            estado: p.delivery.statusLabel,
            conductor: p.delivery.driverName,
            placa: p.delivery.vehiclePlates,
            seguimiento: p.delivery.trackingLink,
            actualizado: p.delivery.updatedAt,
            // Aproximados: el recorrido que estimó Pibox y, desde que el
            // conductor recogió el paquete, la hora a la que debería llegar.
            minutos_estimados: p.delivery.etaMinutes,
            llega_hacia: p.delivery.etaArrival,
          }
        : null,
    })),
  };
}

type PaymentStatus = import('@/lib/orders/buyer-payment').BuyerPaymentStatus;

/** El pago de un pedido: estado, qué hacer y devoluciones. Sin datos financieros. */
export function toPaymentStatusView(p: PaymentStatus) {
  return {
    pedido: p.orderCode,
    estado: p.status,
    estado_texto: p.statusLabel,
    que_hacer: p.help,
    total: p.total,
    saldo_a_favor_usado: p.creditApplied,
    devolucion_en_curso: p.refundInProgress,
    devoluciones: p.refunds.map((r) => ({
      parte: r.part,
      tienda: r.store,
      por: r.reason,
      caso: r.caseCode,
      total: r.total,
      como: r.method,
      estado: r.status,
      estado_texto: r.statusLabel,
      fecha: r.createdAt,
      consignada: r.moneyPaidAt,
    })),
  };
}

type BuyerAddress = import('@/lib/orders/coverage').BuyerAddress;
type Coverage = import('@/lib/orders/coverage').CoverageResult;

export function toAddressView(a: BuyerAddress) {
  return {
    id: a.id,
    nombre: a.label,
    direccion: a.addressLine,
    barrio: a.neighborhood,
    municipio: a.municipality,
    predeterminada: a.isDefault,
  };
}

/** Lo que llega a una dirección: por punto de recogida, sus tiendas y el domicilio. */
export function toCoverageView(c: Coverage) {
  return {
    direccion: { nombre: c.address.label, barrio: c.address.neighborhood, municipio: c.address.municipality },
    valor_cotizado: c.declaredValue,
    puntos: c.points.map((p) => ({
      plaza: p.marketplace,
      sale_de: p.from === 'plaza' ? 'la bahía de la plaza' : 'la dirección propia del comercio',
      domicilio: p.deliveryFee,
      // Recorrido estimado del domicilio de Pibox, aproximado. `null` si no hay.
      minutos_estimados: p.etaMinutes,
      // Lo entrega el domiciliario propio del comercio (sin Pibox), y si el
      // domicilio va en el pago o se le paga al comercio al recibir.
      entrega: p.storeDelivery ? 'comercio' : 'pibox',
      ...(p.storeDelivery
        ? { domicilio_se_paga: p.storeDelivery.collection === 'mercamesa' ? 'con_el_pedido' : 'al_recibir' }
        : {}),
      tiendas: p.stores.map((t) => ({ nombre: t.name, abierta: t.open, horario: t.hoursLabel })),
    })),
    incompleto: c.truncated,
  };
}

type StoreQueuePart = import('@/lib/orders/store-queue').StoreQueuePart;
type StoreStatement = import('@/lib/payouts/store-statement').StoreStatement;

/** Una parte de pedido como la ve el tendero por el chat: sin contacto del comprador y sin códigos. */
export function toStoreQueueView(p: StoreQueuePart) {
  return {
    codigo: p.code,
    pedido: p.orderCode,
    estado: p.status,
    estado_texto: p.statusLabel,
    siguiente: p.next ? { estado: p.next.status, texto: p.next.label } : null,
    fecha: p.createdAt,
    comprador: p.buyerFirstName,
    barrio: p.neighborhood,
    varias_tiendas: p.multiStore,
    venta_de_mostrador: p.inStore,
    refrigerado: p.refrigerated,
    notas_del_comprador: p.buyerNotes,
    notas_de_empaque: p.packingNotes,
    valor: p.subtotal,
    productos: p.products.map((i) => ({
      nombre: i.name,
      cantidad: i.quantity,
      cantidad_cancelada: i.cancelledQuantity,
      unidad: i.unit,
      precio_unitario: i.unitPrice,
      total: i.total,
    })),
    domicilio: p.delivery
      ? { estado: p.delivery.statusLabel, conductor: p.delivery.driverName, placa: p.delivery.vehiclePlates }
      : null,
  };
}

export function toStatementView(s: StoreStatement) {
  return {
    desde: s.from,
    hasta: s.to,
    vendido: { pedidos: s.sold.orders, valor: s.sold.amount },
    pagado: { valor: s.paid.amount, pagos: s.paid.payouts.map((p) => ({ fecha: p.date, valor: p.amount })) },
    // Aprobado y en el archivo del banco, pero todavía sin marcar como pagado.
    en_proceso: { pedidos: s.inProcess.orders, valor: s.inProcess.amount },
    proximo_pago: {
      fecha_de_liquidacion: s.nextPayout.date,
      valor: s.nextPayout.amount,
      pedidos: s.nextPayout.orders,
      descuentos: s.nextPayout.discounts,
    },
    retenido: s.held.map((h) => ({ razon: h.reason, explicacion: h.explanation, pedidos: h.orders, valor: h.amount })),
    retenciones: s.withholdings,
    nota: s.note,
  };
}

/** Un producto del inventario del tendero. */
export function toInventoryView(p: InventoryItem) {
  return {
    id: p.id,
    codigo: p.code,
    nombre: p.name,
    categoria: p.category,
    unidad: p.unit,
    precio: p.price,
    precio_mayorista: p.wholesalePrice,
    minimo_mayorista: p.wholesaleMin,
    existencias: p.stock,
    publicado: p.published,
    // Un producto en $0 no se publica: primero el precio.
    falta_precio: p.needsPrice,
  };
}

/** Un cambio de precio, para `historial_de_precios`. `quien` es null si lo hizo el sistema. */
export function toPriceChangeView(c: StorePriceChange) {
  return {
    producto_id: c.productId,
    producto: c.productName,
    codigo: c.productCode,
    campo: c.field === 'price' ? ('precio' as const) : ('precio_mayorista' as const),
    antes: c.oldValue,
    despues: c.newValue,
    quien: c.changedByName,
    origen: c.origin,
    fecha: c.createdAt,
  };
}
