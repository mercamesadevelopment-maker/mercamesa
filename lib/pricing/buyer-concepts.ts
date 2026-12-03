import { ownDeliveryCharge, type StoreDelivery } from '@/lib/delivery/own-delivery';

/**
 * Los conceptos que el comprador ve en la canasta y en el detalle del pedido,
 * los mismos de la factura electrónica:
 *
 * - **Productos de terceros**: lo del comerciante, los productos.
 * - **Domicilio**: todo lo de MercaMesa, el domicilio, los gastos
 *   administrativos y los gastos operativos (mensajes).
 * - **Domicilio del comercio** (`storeDelivery`): solo si el comercio entrega con
 *   su propio domiciliario. No es de MercaMesa: va aparte. Con cobro
 *   `mercamesa` está dentro del total; con `outside`, se paga al recibir.
 *
 * No se habla de «servicio»: un servicio lleva IVA.
 */
export function buyerInvoiceConcepts(productsSubtotal: number, total: number, storeDelivery: StoreDelivery | null = null) {
  const thirdPartyProducts = Math.max(0, productsSubtotal);
  const { inTotal, payOnDelivery } = ownDeliveryCharge(storeDelivery);
  return {
    thirdPartyProducts,
    delivery: Math.max(0, total - thirdPartyProducts - inTotal),
    storeDelivery: storeDelivery ? { fee: storeDelivery.fee, collection: storeDelivery.collection, inTotal, payOnDelivery } : null,
  };
}
