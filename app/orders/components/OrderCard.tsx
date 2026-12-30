import React, { useState } from 'react';
import { motion } from 'motion/react';
import { formatOrderCode } from '@/lib/orders/order-code';
import { fechaCompleta } from '@/lib/dates/relative-time';
import {
  Package,
  Truck,
  CheckCircle2,
  XCircle,
  Clock,
  MapPin,
  CreditCard,
  Wallet,
  Image as ImageIcon,
  RotateCcw,
  LifeBuoy,
  FileText,
  Eye,
  Star,
  PencilLine,
} from 'lucide-react';
import { ActionMenu, type ActionMenuItem } from '@/components/ui/action-menu';
import { BuyerCancelOrderModal } from '@/features/orders/components/buyer/BuyerCancelOrderModal';
import Link from 'next/link';
import { InvoiceLink } from '@/features/orders/components/InvoiceLink';

import {
  OrderDetail,
  OrderStatus,
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
} from '../types/order.types';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils/cn';
import { BuyerOrderDetailModal as OrderDetailModal } from '@/features/orders/components/buyer/BuyerOrderDetailModal';
import { PAYMENT_STATUS_CONFIG } from '@/features/orders/components/buyer/payment-status-config';
import { OrderSavings } from '@/features/orders/components/buyer/OrderSavings';
import { ReorderModal } from './ReorderModal';
import { ConfirmModal } from '@/components/ui/confirm-modal/ConfirmModal';
import { useEditUnpaidOrder } from '../hooks/useEditUnpaidOrder';
import { usePayOrder, isPayable } from '@/features/orders/hooks/use-pay-order';
import { PqrsFormModal } from '@/features/pqrs/components/PqrsFormModal';
import { orderItemQtyLabel } from '@/lib/orders/item-image';
import { ProductThumb } from '@/components/ui/product-thumb';
import { ChangeAddressLink } from '@/features/orders/components/buyer/ChangeAddressLink';

interface OrderCardProps {
  order: OrderDetail;
  onRate?: (storeId: string) => void;
  /** Algo del pedido cambió (la dirección): vuelve a cargar la lista. */
  onChanged?: () => void;
}

export const ORDER_STATUS_CONFIG: Record<OrderStatus, { color: string; icon: any }> = {
  pending: { color: 'bg-warnl text-warn', icon: Clock },
  confirmed: { color: 'bg-bluel text-blue', icon: CheckCircle2 },
  paid: { color: 'bg-okl text-ok', icon: CreditCard },
  packing: { color: 'bg-bluel text-blue', icon: Package },
  at_collection: { color: 'bg-purple-100 text-purple-600', icon: MapPin },
  dispatched: { color: 'bg-purple-100 text-purple-600', icon: Truck },
  delivered: { color: 'bg-okl text-ok', icon: CheckCircle2 },
  cancelled: { color: 'bg-rl text-r', icon: XCircle },
  returned: { color: 'bg-mm-gbg text-mm-txw', icon: XCircle },
};


// En móvil los botones del pie se reparten el ancho en vez de ir en una fila
// que no cabe; desde `sm` recuperan su tamaño natural.
const FOOTER_BUTTON_CLASS = 'flex-1 sm:flex-none whitespace-nowrap';

export function OrderCard({
  order,
  onRate,
  onChanged,
}: OrderCardProps) {
  const [avisoCambio, setAvisoCambio] = useState<string | null>(null);
  const alCambiarDireccion = (mensaje: string) => {
    setAvisoCambio(mensaje);
    onChanged?.();
  };
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: 'COP',
      minimumFractionDigits: 0,
    }).format(amount);
  };

  const statusInfo = order.status
    ? { label: ORDER_STATUS_LABELS[order.status], ...ORDER_STATUS_CONFIG[order.status] }
    : { label: 'Desconocido', color: 'bg-mm-gbg text-mm-txw', icon: Clock };

  const paymentStatusInfo = order.payment_status
    ? { label: PAYMENT_STATUS_LABELS[order.payment_status], ...PAYMENT_STATUS_CONFIG[order.payment_status] }
    : { label: 'Desconocido', color: 'bg-mm-gbg text-mm-txw', icon: Clock };

  const products = (order.products as any[]) || [];

  const [showDetail, setShowDetail] = useState(false);
  const [showReorder, setShowReorder] = useState(false);
  const [showReport, setShowReport] = useState(false);
  /** Código del caso recién radicado, para confirmarlo en la tarjeta. */
  const [reportedCode, setReportedCode] = useState<string | null>(null);
  const { pay, paying, error: payError } = usePayOrder();
  const payable = isPayable(order.payable_until);
  /**
   * Un pedido de varias tiendas se ve como una tarjeta por tienda —cada una
   * tiene su estado y se le reclama por separado—, pero se paga una sola vez.
   * El botón de pagar va solo en la primera, y el total a pagar es el del
   * pedido completo menos el saldo a favor apartado: lo que cobra la pasarela.
   * `order.total` son solo los productos de la tienda de la tarjeta.
   */
  const compartido = (order.store_count ?? 1) > 1;
  const muestraPago = payable && (!compartido || order.split_index === 1);
  const totalDelPedido = Number(order.order_total ?? order.total ?? 0);
  const [showCancel, setShowCancel] = useState(false);
  const cancelOptions = order.cancel_options ?? { part: false, whole: false };
  const puedeCancelar = !!order.order_id && (cancelOptions.part || cancelOptions.whole);
  const primeraEsDetalle = !muestraPago && !(order.status === 'delivered' && onRate && order.store_id);
  const aPagar = totalDelPedido - Number(order.credit_applied ?? 0);
  // «Modificar pedido» va una vez por pedido, en la tarjeta que cobra.
  const puedeModificar = !!order.order_id && !!order.edit_unpaid && (!compartido || order.split_index === 1);
  const pagoEnCurso = !!order.payment_in_process && (!compartido || order.split_index === 1);
  const [showEdit, setShowEdit] = useState(false);
  const { edit, editing, error: editError, clearError: clearEditError } = useEditUnpaidOrder(() => onChanged?.());
  const codigoDelPedido = formatOrderCode(order.parent_code ?? order.order_code, order.order_id);

  const menuItems: ActionMenuItem[] = [
    ...(primeraEsDetalle ? [] : [{ label: 'Ver detalles', icon: Eye, onSelect: () => setShowDetail(true) }]),
    // La recompra parte del pedido, no del carrito, así que se ofrece incluso
    // en pedidos cancelados: el comprador puede querer repetirlo.
    ...(products.length > 0 && order.order_id
      ? [{ label: 'Recomprar', icon: RotateCcw, onSelect: () => setShowReorder(true) }]
      : []),
    // En cualquier estado: el formulario ofrece solo los motivos que aplican.
    ...(order.order_id
      ? [{ label: 'Reportar un problema', icon: LifeBuoy, onSelect: () => setShowReport(true) }]
      : []),
    ...(puedeModificar
      ? [{ label: 'Modificar pedido', icon: PencilLine, onSelect: () => setShowEdit(true) }]
      : []),
    ...(puedeCancelar
      ? [{ label: 'Cancelar pedido', icon: XCircle, danger: true, onSelect: () => setShowCancel(true) }]
      : []),
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-white rounded-3xl sm:rounded-[32px] border border-mm-crd shadow-sm overflow-hidden"
    >
      {/* HEADER */}
      <div className="p-4 sm:p-6 border-b border-mm-crd flex flex-wrap items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <div className="w-10 h-10 sm:w-12 sm:h-12 bg-mm-gbg rounded-xl sm:rounded-2xl flex items-center justify-center overflow-hidden border border-mm-crd shadow-inner shrink-0">
            <img
              src={`https://api.dicebear.com/7.x/initials/svg?seed=${order.store_name}`}
              alt={order.store_name || 'Comercio'}
              className="w-full h-full object-cover"
            />
          </div>

          <div className="min-w-0">
            <h3 className="font-bold text-mm-g break-words">
              {order.store_name}
            </h3>

            <p className="text-xs text-mm-txw">
              Pedido {formatOrderCode(order.order_code, order.order_id)} •{' '}
              {order.created_at ? fechaCompleta(order.created_at) : ''}
            </p>
            {compartido && (
              <p className="text-xs text-mm-txs mt-0.5">
                Parte de la compra {order.parent_code} con {order.store_count} comercios · llega en una sola entrega
              </p>
            )}
          </div>
        </div>

        <div
          className={cn(
            'px-3 sm:px-4 py-1.5 rounded-full text-xs font-bold flex items-center gap-2 shrink-0',
            statusInfo.color
          )}
        >
          <statusInfo.icon className="w-4 h-4" />
          {statusInfo.label}
        </div>
      </div>

      {/* CONTENT */}
      <div className="p-4 sm:p-6 grid md:grid-cols-2 gap-6 sm:gap-8">
        {/* PRODUCTS */}
        <div>
          <p className="text-xs text-mm-txw font-bold uppercase tracking-widest mb-3 sm:mb-4">
            Productos
          </p>

          <div className="space-y-3">
            {products.map(
              (item: any, idx: number) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-3 text-sm"
                >
                  {/* min-w-0 + flex-1: un nombre largo se recorta a dos líneas en vez de empujar el precio. */}
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <ProductThumb
                      src={item.image_url}
                      alt={item.catalog_name}
                      className="h-8 w-8 rounded-lg border border-mm-crd/50 bg-mm-gbg"
                      fallback={<ImageIcon className="w-4 h-4 text-mm-txw" />}
                    />

                    <span className="text-mm-txs font-medium line-clamp-2 break-words">
                      <span className="font-mono text-xs text-mm-txw">
                        {orderItemQtyLabel(item.quantity, item.unit_name)}
                      </span>{' '}
                      {item.catalog_name}
                    </span>
                  </div>

                  <span className="shrink-0 whitespace-nowrap text-right">
                    {/* El precio de lista, tachado, cuando la oferta lo rebajó. */}
                    {Number(item.list_unit_price) > Number(item.unit_price) && (
                      <span className="mr-1.5 text-xs text-mm-txw line-through decoration-r">
                        {formatCurrency(Number(item.list_unit_price) * Number(item.quantity))}
                      </span>
                    )}
                    <span className="font-bold text-mm-g">
                      {formatCurrency(
                        item.total_price
                      )}
                    </span>
                  </span>
                </div>
              )
            )}
          </div>
        </div>

        {/* INFO */}
        <div className="space-y-4">
          {/* ADDRESS */}
          <div className="flex items-start gap-3">
            <MapPin className="w-5 h-5 text-mm-txw shrink-0 mt-0.5" />

            <div className="min-w-0">
              <p className="text-xs text-mm-txw font-bold uppercase tracking-widest">
                Entrega en
              </p>

              <p className="text-sm text-mm-txs break-words">
                {order.address_line},{' '}
                {order.neighborhood},{' '}
                {order.municipality}
              </p>
              <ChangeAddressLink
                orderId={order.order_id}
                until={order.address_change_until}
                onChanged={alCambiarDireccion}
              />
              {avisoCambio && <p className="mt-1 text-xs font-semibold text-salvia">{avisoCambio}</p>}
            </div>
          </div>

          {/* PAYMENT METHOD */}
          <div className="flex items-start gap-3">
            <Wallet className="w-5 h-5 text-mm-txw shrink-0 mt-0.5" />

            <div>
              <p className="text-xs text-mm-txw font-bold uppercase tracking-widest">
                Método de pago
              </p>

              <p className="text-sm text-mm-txs font-medium">
                {order.payment_method_label || 'No especificado'}
              </p>
            </div>
          </div>

          {/* PAYMENT STATUS */}
          <div className="flex items-start gap-3">
            <CreditCard className="w-5 h-5 text-mm-txw shrink-0 mt-0.5" />

            <div>
              <p className="text-xs text-mm-txw font-bold uppercase tracking-widest">
                Estado del pago
              </p>

              <div
                className={cn(
                  'inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold mt-1',
                  paymentStatusInfo.color
                )}
              >
                <paymentStatusInfo.icon className="w-3 h-3" />
                {paymentStatusInfo.label}
              </div>
            </div>
          </div>

          {/* La factura es del pedido completo: en un pedido de varias tiendas
              todas las tarjetas muestran la misma. */}
          {order.invoice && (
            <div className="flex items-start gap-3">
              <FileText className="w-5 h-5 text-mm-txw shrink-0 mt-0.5" />

              <div>
                <p className="text-xs text-mm-txw font-bold uppercase tracking-widest">
                  Factura
                </p>
                <InvoiceLink invoice={order.invoice} />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* FOOTER */}
      {/* En móvil el total va arriba y los botones debajo: los tres juntos no caben en una fila de ~330px. */}
      <div className="p-4 sm:p-6 bg-mm-gbg/30 border-t border-mm-crd flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <div className="flex items-baseline justify-between sm:flex-col sm:items-start">
            <span className="text-xs text-mm-txw font-bold uppercase tracking-widest">
              {muestraPago
                ? compartido
                  ? 'Total a pagar (todos los comercios)'
                  : 'Total a pagar'
                : compartido
                  ? 'Productos de este comercio'
                  : 'Total Pagado'}
            </span>

            {/* Con varias tiendas, cada tarjeta muestra lo suyo y solo la que
                cobra muestra el total: sumar las tarjetas no daría lo cobrado,
                porque el domicilio y las comisiones son del pedido. */}
            <span className="text-xl sm:text-2xl font-display text-mm-g whitespace-nowrap">
              {formatCurrency(muestraPago ? aPagar : compartido ? Number(order.total || 0) : totalDelPedido)}
            </span>
          </div>

          <OrderSavings amount={Number(order.discount_total ?? 0)} className="mt-1" />
        </div>

        {/* Una sola acción a la vista, la que toca según el estado; las demás
            en «Más». Con cinco botones sueltos la tarjeta no se leía. */}
        <div className="flex gap-2 sm:gap-3">
          {muestraPago && order.order_id ? (
            <Button
              size="sm"
              className={FOOTER_BUTTON_CLASS}
              disabled={paying}
              onClick={() => pay(order.order_id!, compartido ? `${order.store_count} comercios` : order.store_name)}
            >
              <CreditCard className="w-3.5 h-3.5" />
              {paying ? 'Abriendo pago…' : 'Pagar'}
            </Button>
          ) : order.status === 'delivered' && onRate && order.store_id ? (
            <Button size="sm" className={FOOTER_BUTTON_CLASS} onClick={() => onRate(order.store_id!)}>
              <Star className="w-3.5 h-3.5" />
              Calificar
            </Button>
          ) : (
            <Button variant="outline" size="sm" className={FOOTER_BUTTON_CLASS} onClick={() => setShowDetail(true)}>
              Ver detalles
            </Button>
          )}

          <ActionMenu className={FOOTER_BUTTON_CLASS} items={menuItems} />
        </div>
      </div>

      {pagoEnCurso && (
        <p className="px-4 sm:px-6 pb-4 text-sm text-mm-txs" role="status">
          Hay un pago en curso en ZonaPagos. En unos minutos se confirma o se libera; mientras tanto no se puede
          modificar ni cancelar el pedido.
        </p>
      )}

      {payError && (
        <p className="px-4 sm:px-6 pb-4 text-sm text-r" role="alert">
          {payError}
        </p>
      )}

      {reportedCode && (
        <p className="px-4 sm:px-6 pb-4 text-sm text-mm-txs" role="status">
          Radicamos tu caso <span className="font-bold text-mm-g">{reportedCode}</span>.{' '}
          <Link href="/pqrs" className="font-bold text-mm-g underline underline-offset-2">
            Ver mis PQRSF
          </Link>
        </p>
      )}

      <OrderDetailModal
        isOpen={showDetail}
        onClose={() => setShowDetail(false)}
        order={order}
        onAddressChanged={alCambiarDireccion}
        onReport={() => {
          setShowDetail(false);
          setShowReport(true);
        }}
      />

      {order.order_id && (
        <PqrsFormModal
          isOpen={showReport}
          onClose={() => setShowReport(false)}
          as="buyer"
          orderId={order.order_id}
          // El reclamo es contra la tienda de esta tarjeta, no contra la
          // primera del pedido.
          storeOrderId={order.store_order_id ?? null}
          onCreated={(created) => {
            setShowReport(false);
            setReportedCode(created.code);
          }}
        />
      )}

      {order.order_id && puedeCancelar && (
        <BuyerCancelOrderModal
          isOpen={showCancel}
          onClose={() => setShowCancel(false)}
          onCancelled={() => onChanged?.()}
          orderId={order.order_id}
          storeOrderId={order.store_order_id ?? null}
          orderCode={formatOrderCode(order.parent_code ?? order.order_code, order.order_id)}
          storeName={order.store_name ?? 'este comercio'}
          storeCount={order.store_count ?? 1}
          paid={order.payment_status === 'approved'}
          creditApplied={Number(order.credit_applied ?? 0)}
          options={cancelOptions}
        />
      )}

      {order.order_id && puedeModificar && (
        <ConfirmModal
          isOpen={showEdit}
          onClose={() => {
            setShowEdit(false);
            clearEditError();
          }}
          onConfirm={async () => {
            if (await edit(order.order_id!)) setShowEdit(false);
          }}
          title="Modificar pedido"
          message={
            <>
              Se cancela el pedido {codigoDelPedido} y sus productos pasan a tu canasta, para que los cambies y vuelvas a
              pagar. No se te cobró nada.
              <span className="mt-2 block">Lo que tengas ahora en la canasta se reemplaza.</span>
              {editError && (
                <span className="mt-2 block text-r" role="alert">
                  {editError}
                </span>
              )}
            </>
          }
          confirmText="Modificar"
          cancelText="Volver"
          variant="info"
          isLoading={editing}
        />
      )}

      {order.order_id && (
        <ReorderModal
          isOpen={showReorder}
          onClose={() => setShowReorder(false)}
          orderId={order.order_id}
        />
      )}
    </motion.div>
  );
}
