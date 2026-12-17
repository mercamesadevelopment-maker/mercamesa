import React from 'react';
import { Modal } from '@/components/ui/modal/modal';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ProductThumb } from '@/components/ui/product-thumb';
import { cn } from '@/lib/utils/cn';
import { formatCOP } from '@/lib/utils/format';
import { Order, OrderStatus } from '@/features/orders/types/order.types';
import { formatOrderCode } from '@/lib/orders/order-code';
import { getStatusConfig, getRevertTargets } from '@/features/orders/utils/order-status';
import { OrderStatusTimeline } from './OrderStatusTimeline';
import { DeliveryTracking } from './DeliveryTracking';
import { useDeliveryTracking } from '../hooks/use-delivery-tracking';
import { useOrderInvoice } from '../hooks/use-order-invoice';
import { InvoiceLink } from './InvoiceLink';
import { PackingNotesCard } from './PackingNotesCard';
import { BayReceptionCard } from './BayReceptionCard';
import { StoreEvidenceCard } from './StoreEvidenceCard';
import { PayoutStatusCard } from './PayoutStatusCard';
import { useOrderPayoutStatus } from '../hooks/use-order-payout-status';
import { useBayReception } from '../hooks/use-bay-reception';
import { ConsolidatedNotice } from './ConsolidatedNotice';
import { OwnDeliveryCard } from './OwnDeliveryCard';
import { packingNotesEditable } from '@/lib/orders/packing-notes';
import { orderItemQtyLabel, orderItemUnit } from '@/lib/orders/item-image';

/** Estados en los que el pedido ya tiene (o tuvo) domiciliario. */
const DELIVERY_STATUSES: OrderStatus[] = ['at_collection', 'dispatched', 'delivered', 'returned'];
import {
  User, Phone, Mail, FileText, MapPin,
  CreditCard, Calendar, Clock, ShoppingBag,
  MessageSquare, ChevronRight, Undo2, LifeBuoy
} from 'lucide-react';

interface OrderDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: Order | null;
  onStartStatusChange: (orderId: string, status: OrderStatus, nextStatusLabel: string, actionLabel: string) => void;
  /** Abre la corrección a un estado anterior. Sin esta prop no se ofrece la opción. */
  onStartRevert?: (orderId: string) => void;
  /** Abre el formulario de PQRS del tendero sobre este pedido. Sin esta prop no se ofrece. */
  onReportProblem?: (order: Order) => void;
  /** La tienda no puede cumplir su parte de un pedido de varias tiendas. */
  onStartCancelPart?: (orderId: string) => void;
  /** Guarda cómo va empacada la parte. Sin esta prop la nota solo se lee. */
  onSavePackingNotes?: (orderId: string, notes: string) => Promise<void>;
}

/** Estados desde los que la tienda todavía puede decir que no cumple su parte. */
const PARTE_CANCELABLE: OrderStatus[] = ['confirmed', 'paid', 'packing', 'at_collection'];

export function OrderDetailModal({
  isOpen,
  onClose,
  order,
  onStartStatusChange,
  onStartRevert,
  onReportProblem,
  onStartCancelPart,
  onSavePackingNotes,
}: OrderDetailModalProps) {
  // Los hooks van antes del `return` temprano.
  // Con domiciliario propio del comercio no hay reserva de Pibox que seguir.
  const ownDelivery = order?.deliveryMode === 'store';
  const hasDelivery = !!order && !ownDelivery && DELIVERY_STATUSES.includes(order.status);
  const tracking = useDeliveryTracking(
    order?.storeOrderId ? { storeOrderId: String(order.storeOrderId) } : null,
    isOpen && hasDelivery
  );
  const invoice = useOrderInvoice(order?.storeOrderId ? String(order.storeOrderId) : null, isOpen);
  const evidencia = useBayReception(order?.storeOrderId ? String(order.storeOrderId) : null, isOpen);
  const pagoAlComercio = useOrderPayoutStatus(order?.storeOrderId ? String(order.storeOrderId) : null, isOpen);

  if (!order) return null;

  // Con mensajero de Picap vigente, «En camino» y «Entregado» los pone Picap. Mientras carga el domicilio no se
  // ofrece el paso: el admin lo ve al terminar de cargar.
  const statusConfig = getStatusConfig(
    order.status,
    order.deliveryMode,
    hasDelivery
      ? {
          courierActive: tracking.data ? Boolean(tracking.data.delivery?.isActive) : true,
          isAdmin: tracking.data?.viewer === 'admin',
        }
      : undefined
  );
  const canRevert = !!onStartRevert && getRevertTargets(order.status, order.history).length > 0;
  const formattedDate = new Date(order.date).toLocaleDateString([], {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const formattedTime = new Date(order.date).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  // En un pedido de varias tiendas, después de «Listo Recogida» el estado ya no
  // lo mueve la tienda: lo despacha logística o el mensajero desde la bahía.
  const compartido = order.fulfillment === 'consolidated';
  const esperaAlPatinador = compartido && order.status === 'at_collection';

  // Solo en pedidos compartidos: ahí cancelar una parte no tumba lo de las
  // demás tiendas. En un pedido de una sola tienda sería anular la venta. Y
  // solo mientras la parte siga en el local.
  const puedeCancelarParte =
    !!onStartCancelPart &&
    compartido &&
    PARTE_CANCELABLE.includes(order.status) &&
    !order.collectedAt &&
    !order.bayReceivedAt;

  const notasEditables =
    !!onSavePackingNotes &&
    packingNotesEditable({ status: order.status, collectedAt: order.collectedAt, bayReceivedAt: order.bayReceivedAt });

  const handleAction = () => {
    if (statusConfig.next && !esperaAlPatinador) {
      onStartStatusChange(
        order.id,
        statusConfig.next,
        getStatusConfig(statusConfig.next).label,
        statusConfig.detailAction || 'Confirmar'
      );
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Detalle de Pedido`}
      maxWidth="max-w-4xl"
    >
      <div className="p-8 space-y-8 bg-slate-50/50">

        {/* Top Header Panel */}
        <div className="bg-white rounded-3xl border border-mm-crd p-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 shadow-sm">
          <div>
            <div className="flex items-center gap-3 mb-1.5">
              <span className="text-xl font-bold text-mm-g">
                Pedido {formatOrderCode(order.code, order.storeOrderId)}
              </span>
              {/* La compra completa solo aporta información cuando el carrito se
                  repartió entre varias tiendas; si no, repite el mismo código. */}
              {order.parentCode && order.parentCode !== order.code && (
                <Badge variant="default" className="text-[10px] uppercase font-bold tracking-wider">
                  Compra: {order.parentCode}
                </Badge>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-mm-txs">
              <span className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-mm-txw" /> {formattedDate}
              </span>
              <span className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-mm-txw" /> {formattedTime}
              </span>
              <span>•</span>
              <span className="font-semibold text-mm-g">Comercio: {order.storeName}</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className={cn('px-4 py-1.5 rounded-2xl text-xs font-black uppercase tracking-wider border', statusConfig.pillColor)}>
              {statusConfig.label}
            </span>
          </div>
        </div>

        {compartido && order.consolidation && <ConsolidatedNotice config={order.consolidation} />}

        {/* Two Column Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">

          {/* Left Column (Products, Notes, History Timeline) - 7 cols */}
          <div className="lg:col-span-7 space-y-6">

            {/* Products List Card */}
            <div className="bg-white rounded-3xl border border-mm-crd p-6 shadow-sm">
              <div className="flex items-center gap-2.5 mb-6 border-b border-mm-crd/65 pb-4">
                <div className="w-9 h-9 bg-mm-gbg/45 rounded-xl flex items-center justify-center text-mm-g">
                  <ShoppingBag className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-mm-g text-base">Contenido del Pedido</h3>
                  <p className="text-[10px] text-mm-txw font-black uppercase tracking-wider">Productos solicitados</p>
                </div>
              </div>

              <div className="space-y-4">
                {order.items.map((item, idx) => (
                  <div
                    key={item.id || idx}
                    className="p-3.5 rounded-2xl bg-mm-gbg/10 border border-mm-crd/40 hover:border-mm-g/20 transition-all"
                  >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {/* La foto del catálogo, para reconocer el producto al
                          empacarlo. Sin foto, el emoji de siempre. */}
                      <ProductThumb
                        src={item.image}
                        alt={item.name}
                        className="h-14 w-14 rounded-xl border border-mm-crd/60 bg-white"
                        fallback={
                          <span className="text-2xl select-none" role="img" aria-label="Producto sin foto">
                            {item.emoji || '📦'}
                          </span>
                        }
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-mm-g line-clamp-2 break-words">{item.name}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="rounded-lg bg-tinta px-2 py-0.5 font-mono text-[11px] font-bold text-hueso">
                            {orderItemQtyLabel(item.qty, item.unit)}
                          </span>
                          <span className="font-mono text-[11px] text-mm-txs">
                            {formatCOP(item.price)} / {orderItemUnit(item.unit)}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="text-sm font-black text-mm-g shrink-0 whitespace-nowrap">
                      {formatCOP(item.price * item.qty)}
                    </div>
                  </div>
                  {/* La indicación del comprador para este producto. Va en
                      ámbar, como las notas del pedido: es algo que el tendero
                      tiene que leer antes de empacar. */}
                  {item.notes && (
                    <p className="mt-2.5 flex items-start gap-1.5 rounded-xl bg-amber-50 border border-amber-100 px-3 py-2 text-xs text-amber-900 font-medium">
                      <MessageSquare className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-700" />
                      <span>
                        <span className="font-bold">Indicación del cliente:</span> {item.notes}
                      </span>
                    </p>
                  )}
                  </div>
                ))}

                {order.items.length === 0 && (
                  <div className="text-center py-10 text-mm-txw">
                    No hay productos asociados a este comercio.
                  </div>
                )}
              </div>
            </div>

            {ownDelivery && (
              <OwnDeliveryCard fee={order.storeDeliveryFee ?? 0} collection={order.storeDeliveryCollection} />
            )}

            {/* El domicilio de Pibox: existe desde «Listo Recogida». */}
            {hasDelivery && (
              <DeliveryTracking
                delivery={tracking.data?.delivery ?? null}
                viewer={tracking.data?.viewer ?? null}
                loading={tracking.loading}
                error={tracking.error}
                history={tracking.data?.history}
                timeline={tracking.data?.timeline}
                requesting={tracking.requesting}
                onRequestAnother={
                  order.storeOrderId
                    ? () => tracking.requestAnother(String(order.storeOrderId))
                    : undefined
                }
              />
            )}

            <StoreEvidenceCard evidence={evidencia.store} />

            <PayoutStatusCard status={pagoAlComercio} />
            <BayReceptionCard reception={evidencia.reception} />

            <PackingNotesCard
              notes={order.packingNotes ?? null}
              onSave={notasEditables ? (notes) => onSavePackingNotes!(order.id, notes) : undefined}
            />

            {/* Notes Card */}
            {order.notes && (
              <div className="bg-amber-50/50 rounded-3xl border border-amber-100 p-6 shadow-sm">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 bg-amber-100/70 rounded-xl flex items-center justify-center text-amber-700 flex-shrink-0">
                    <MessageSquare className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-amber-950 mb-1">Notas e Instrucciones del Cliente</h4>
                    <p className="text-xs text-amber-900 leading-relaxed font-medium italic">
                      "{order.notes}"
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Activity History Timeline Card */}
            <div className="bg-white rounded-3xl border border-mm-crd p-6 shadow-sm space-y-6">
              <div className="flex items-center gap-2.5 border-b border-mm-crd/65 pb-4">
                <div className="w-9 h-9 bg-mm-gbg/45 rounded-xl flex items-center justify-center text-mm-g">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-mm-g text-base">Historial de Actividad</h3>
                  <p className="text-[10px] text-mm-txw font-black uppercase tracking-wider">Línea de tiempo de cambios de estado</p>
                </div>
              </div>

              <OrderStatusTimeline
                history={order.history || []}
                currentStatus={order.status}
                getLabel={(s) => getStatusConfig(s).label}
                showAuthor
              />
            </div>

          </div>

          {/* Right Column (Client Info, Billing Summary) - 5 cols */}
          <div className="lg:col-span-5 space-y-6">

            {/* Customer Details Card */}
            <div className="bg-white rounded-3xl border border-mm-crd p-6 shadow-sm">
              <div className="flex items-center gap-2.5 mb-6 border-b border-mm-crd/65 pb-4">
                <div className="w-9 h-9 bg-mm-gbg/45 rounded-xl flex items-center justify-center text-mm-g">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-mm-g text-base">Datos del Cliente</h3>
                  <p className="text-[10px] text-mm-txw font-black uppercase tracking-wider">Información de contacto</p>
                </div>
              </div>

              <div className="space-y-4 text-xs font-semibold text-mm-g">

                {/* Initials & Name */}
                <div className="flex items-center gap-3 pb-3 border-b border-mm-crd/30">
                  <div className="w-12 h-12 bg-mm-gbg text-mm-g font-black text-base rounded-2xl flex items-center justify-center border border-mm-crd shadow-inner">
                    {(order.buyerName || 'CL').substring(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <p className="text-[10px] text-mm-txw font-black uppercase tracking-widest leading-none mb-1">Nombre Completo</p>
                    <p className="text-sm font-bold text-mm-g leading-tight">{order.buyerName || 'Cliente'}</p>
                  </div>
                </div>

                {/* Document */}
                {order.buyerDocument && (
                  <div className="flex items-center gap-3">
                    <FileText className="w-4 h-4 text-mm-txw flex-shrink-0" />
                    <div>
                      <p className="text-[9px] text-mm-txw font-black uppercase tracking-wider leading-none mb-0.5">Identificación / Cédula</p>
                      <p className="text-xs text-mm-g font-bold">{order.buyerDocument}</p>
                    </div>
                  </div>
                )}

                {/* Phone */}
                {order.buyerPhone && (
                  <div className="flex items-center gap-3">
                    <Phone className="w-4 h-4 text-mm-txw flex-shrink-0" />
                    <div>
                      <p className="text-[9px] text-mm-txw font-black uppercase tracking-wider leading-none mb-0.5">Teléfono</p>
                      <a
                        href={`tel:${order.buyerPhone}`}
                        className="text-xs text-mm-g hover:text-mm-gm underline underline-offset-2 transition-colors font-bold"
                      >
                        {order.buyerPhone}
                      </a>
                    </div>
                  </div>
                )}

                {/* Email */}
                {order.buyerEmail && (
                  <div className="flex items-center gap-3">
                    <Mail className="w-4 h-4 text-mm-txw flex-shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[9px] text-mm-txw font-black uppercase tracking-wider leading-none mb-0.5">Correo Electrónico</p>
                      <a
                        href={`mailto:${order.buyerEmail}`}
                        className="text-xs text-mm-g hover:text-mm-gm underline underline-offset-2 transition-colors font-bold truncate block"
                      >
                        {order.buyerEmail}
                      </a>
                    </div>
                  </div>
                )}

                {/* Delivery Address */}
                <div className="flex items-start gap-3 pt-3 border-t border-mm-crd/30">
                  <MapPin className="w-4 h-4 text-mm-txw mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="text-[9px] text-mm-txw font-black uppercase tracking-wider leading-none mb-1">Dirección de Entrega</p>
                    <p className="text-xs text-mm-txs font-medium leading-relaxed">{order.address}</p>
                    {/* Lo que el comprador escribió para que lo encuentren: piso,
                        apartamento, punto de referencia. */}
                    {order.deliveryInstructions && (
                      <p className="mt-1 text-xs text-mm-txs italic leading-relaxed">
                        {order.deliveryInstructions}
                      </p>
                    )}
                  </div>
                </div>

              </div>
            </div>

            {/* Financial Summary & Payment */}
            <div className="bg-white rounded-3xl border border-mm-crd p-6 shadow-sm space-y-5">

              {/* Payment Info */}
              <div className="flex justify-between items-center bg-slate-50 p-3 rounded-2xl border border-mm-crd/40">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-mm-txw" />
                  <span className="text-[10px] text-mm-txw font-black uppercase tracking-wider">Pago</span>
                </div>
                <div className="flex flex-col items-end">
                  <span className="text-xs font-bold text-mm-g leading-tight">{order.paymentMethod}</span>
                  <span className={`text-[9px] font-black uppercase tracking-wider mt-0.5 ${order.paymentStatus === 'approved' || order.paymentStatus === 'paid'
                      ? 'text-green-600'
                      : 'text-amber-500'
                    }`}>
                    {order.paymentStatus === 'approved' || order.paymentStatus === 'paid' ? 'Aprobado' : 'Pendiente'}
                  </span>
                </div>
              </div>

              {/* Solo admin y superadmin: al tendero la ruta le responde 403 y no se muestra. */}
              {invoice && (
                <div className="flex flex-col gap-2 bg-slate-50 p-3 rounded-2xl border border-mm-crd/40">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-mm-txw" />
                    <span className="text-[10px] text-mm-txw font-black uppercase tracking-wider">Factura</span>
                  </div>
                  <InvoiceLink invoice={invoice} />
                </div>
              )}

              {/* Billing breakdown */}
              <div className="space-y-3 border-t border-mm-crd/40 pt-4 text-xs font-semibold text-mm-txw">
                <div className="flex justify-between">
                  <span>Productos de terceros</span>
                  <span className="text-mm-g font-bold">{formatCOP(order.subtotal || order.total)}</span>
                </div>

                {order.discount !== undefined && order.discount > 0 && (
                  <div className="flex justify-between text-red-500 font-bold">
                    <span>Descuento Aplicado</span>
                    <span>-{formatCOP(order.discount)}</span>
                  </div>
                )}

                {/* El detalle de lo que en la factura va como «Domicilio», para que
                    el vendedor pueda explicarle al comprador de dónde sale cada
                    peso. Nunca «servicio»: un servicio lleva IVA. */}
                {order.serviceCommission !== undefined && order.serviceCommission > 0 && (
                  <div className="flex justify-between">
                    <span>Gastos administrativos</span>
                    <span className="text-mm-g font-bold">{formatCOP(order.serviceCommission)}</span>
                  </div>
                )}

                {order.messagesAmount !== undefined && order.messagesAmount > 0 && (
                  <div className="flex justify-between">
                    <span>Gastos operativos (mensajes)</span>
                    <span className="text-mm-g font-bold">{formatCOP(order.messagesAmount)}</span>
                  </div>
                )}

                {order.deliveryFee !== undefined && order.deliveryFee > 0 && (
                  <div className="flex justify-between">
                    <span>Domicilio</span>
                    <span className="text-mm-g font-bold">{formatCOP(order.deliveryFee)}</span>
                  </div>
                )}

                {ownDelivery && (
                  <div className="flex justify-between">
                    <span>
                      Domicilio del comercio
                      {order.storeDeliveryCollection === 'outside' ? ' (se cobra al entregar)' : ''}
                    </span>
                    <span className="text-mm-g font-bold">{formatCOP(order.storeDeliveryFee ?? 0)}</span>
                  </div>
                )}

                {order.platformCommission !== undefined && order.platformCommission > 0 && (
                  <div className="flex justify-between">
                    <span>Gastos administrativos (sobre el neto)</span>
                    <span className="text-mm-g font-bold">{formatCOP(order.platformCommission)}</span>
                  </div>
                )}

                <div className="flex justify-between items-center text-mm-g border-t border-mm-crd/40 pt-4">
                  <span className="text-sm font-bold">Total a Cobrar</span>
                  <span className="text-2xl font-black">{formatCOP(order.total)}</span>
                </div>
              </div>
            </div>

          </div>
        </div>

        {/* Footer Actions */}
        <div className="border-t border-mm-crd/60 pt-6 flex flex-col sm:flex-row justify-end items-center gap-3">
          {/* Corrección para casos extremos: queda a la izquierda y en tono
              secundario para que no compita con el avance normal del pedido. */}
          {canRevert && (
            <Button
              variant="outline"
              size="md"
              onClick={() => onStartRevert?.(order.id)}
              className="w-full sm:w-auto sm:mr-auto rounded-2xl h-12 text-sm border-amber-200 text-amber-700 hover:bg-amber-50 transition-colors font-bold"
            >
              <Undo2 className="w-4 h-4 mr-1" />
              Regresar estado
            </Button>
          )}

          {onReportProblem && (
            <Button
              variant="outline"
              size="md"
              onClick={() => onReportProblem(order)}
              className={cn(
                'w-full sm:w-auto rounded-2xl h-12 text-sm border-mm-crd text-mm-txs hover:bg-mm-gbg hover:text-mm-g transition-colors font-bold',
                !canRevert && 'sm:mr-auto'
              )}
            >
              <LifeBuoy className="w-4 h-4 mr-1" />
              Reportar un problema
            </Button>
          )}

          {puedeCancelarParte && (
            <Button
              variant="outline"
              size="md"
              onClick={() => onStartCancelPart?.(order.id)}
              className="w-full sm:w-auto rounded-2xl h-12 text-sm border-red-200 text-red-700 hover:bg-red-50 transition-colors font-bold"
            >
              No puedo cumplir mi parte
            </Button>
          )}

          <Button
            variant="outline"
            size="md"
            onClick={onClose}
            className="w-full sm:w-auto rounded-2xl h-12 text-sm border-mm-crd text-mm-txw hover:bg-mm-gbg hover:text-mm-g transition-colors font-bold"
          >
            Cerrar Detalle
          </Button>

          {statusConfig.courierNote && tracking.data && (
            <p className="w-full sm:w-auto text-sm font-bold text-mm-txs self-center">{statusConfig.courierNote}</p>
          )}

          {statusConfig.next && !esperaAlPatinador && (
            <Button
              variant="primary"
              size="md"
              onClick={handleAction}
              className="w-full sm:w-auto rounded-2xl h-12 text-sm font-bold shadow-lg shadow-mm-g/10 bg-mm-g text-white hover:bg-mm-gm"
            >
              {statusConfig.detailAction}
              <ChevronRight className="w-4 h-4 ml-1" />
            </Button>
          )}
        </div>

      </div>
    </Modal>
  );
}
