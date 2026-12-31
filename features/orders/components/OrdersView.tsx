import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Bell, Loader2, Truck, CheckCircle2, XCircle, History,
  Clock, ClipboardList, TrendingUp, Package
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils/cn';
import { formatCOP } from '@/lib/utils/format';
import { Order, OrderStatus } from '@/features/orders/types/order.types';
import { OrderDetailModal } from '@/features/orders/components/OrderDetailModal';
import { formatOrderCode, matchesOrderCode } from '@/lib/orders/order-code';
import { OrderCodeSearch } from './OrderCodeSearch';
import { getStatusConfig, getRevertTargets } from '@/features/orders/utils/order-status';
import { StatusNoteModal } from './StatusNoteModal';
import { StoreEvidenceModal, type StoreEvidenceForm } from './StoreEvidenceModal';
import { useStoreEvidenceGate } from '../hooks/use-store-evidence-gate';
import { uploadStoreEvidencePhotos } from '../services/store-evidence.service';
import type { StoreEvidencePayload } from '../services/update-order-status.service';
import { isPaymentApproved, UNPAID_STATUS_CHANGE_WARNING } from '@/features/orders/utils/payment-status';
import { RevertStatusModal } from './RevertStatusModal';
import { CancelPartModal } from './CancelPartModal';
import { CancelItemModal } from './CancelItemModal';
import { remainingQuantity } from '@/lib/orders/cancel-part-rules';
import type { OrderItem } from '@/lib/orders/types';
import { PqrsFormModal } from '@/features/pqrs/components/PqrsFormModal';

interface StoreOption {
  id: string;
  name: string;
}

interface OrdersViewProps {
  variant: 'admin' | 'seller';
  filteredOrders: Order[];
  filterStatus: OrderStatus | 'all';
  setFilterStatus: (status: OrderStatus | 'all') => void;
  stats: Record<string, number>;
  updateOrderStatus: (orderId: string, status: OrderStatus, notes?: string, evidence?: StoreEvidencePayload) => Promise<void>;
  revertOrderStatus: (orderId: string, status: OrderStatus, notes: string) => Promise<void>;
  /** Cancela la parte del comercio (o el pedido, si es solo suyo). Lanza si no se pudo. */
  cancelPart: (orderId: string, reason: string) => Promise<void>;
  /** Cancela una línea que el comercio no tiene. Lanza si no se pudo. */
  cancelItem: (orderId: string, input: { orderItemId: string; quantity: number; reason: string }) => Promise<void>;
  /**
   * Solo MercaMesa: cancela el pedido entero (también uno sin pagar). Sin esta
   * prop, en el detalle solo se ofrece cancelar la parte del comercio.
   */
  cancelWholeOrder?: (orderId: string, reason: string) => Promise<void>;
  /** Guarda cómo va empacada la parte. Solo el tendero: sin ella la nota se lee. */
  savePackingNotes?: (orderId: string, notes: string) => Promise<void>;
  stores: StoreOption[];
  selectedStoreId: string;
  setSelectedStoreId: (id: string) => void;
  loading?: boolean;
}

export function OrdersView({
  variant,
  filteredOrders: loadedOrders,
  filterStatus,
  setFilterStatus,
  stats,
  updateOrderStatus,
  revertOrderStatus,
  cancelPart,
  cancelItem,
  cancelWholeOrder,
  savePackingNotes,
  stores,
  selectedStoreId,
  setSelectedStoreId,
  loading = false,
}: OrdersViewProps) {
  const [currentPage, setCurrentPage] = React.useState(1);
  const [search, setSearch] = React.useState('');
  // Por número de pedido (el de la parte o el de la compra), y el más reciente
  // arriba. Se ordena acá y no solo en la consulta: un cambio en tiempo real no
  // debe desordenar la lista.
  const filteredOrders = React.useMemo(
    () =>
      loadedOrders
        .filter((o) => matchesOrderCode(search, o.code, o.parentCode))
        .sort((a, b) => b.date.localeCompare(a.date) || (a.code ?? '').localeCompare(b.code ?? '')),
    [loadedOrders, search]
  );
  const [selectedOrderForDetail, setSelectedOrderForDetail] = React.useState<Order | null>(null);
  const [statusChangeRequest, setStatusChangeRequest] = React.useState<{
    orderId: string;
    nextStatus: OrderStatus;
    nextStatusLabel: string;
    actionLabel: string;
  } | null>(null);
  // Pedido cuyo estado se va a corregir hacia atrás (casos extremos).
  const [revertOrderId, setRevertOrderId] = React.useState<string | null>(null);
  const revertOrder = filteredOrders.find(o => o.id === revertOrderId) || null;
  // Pedido del que este comercio va a cancelar su parte (o entero, si es solo suyo).
  const [cancelOrderId, setCancelOrderId] = React.useState<string | null>(null);
  // MercaMesa cancela el pedido entero.
  const [cancelWhole, setCancelWhole] = React.useState(false);
  const cancelOrder = filteredOrders.find(o => o.id === cancelOrderId) || null;
  // Línea que el comercio no tiene.
  const [cancelItemRequest, setCancelItemRequest] = React.useState<{ orderId: string; item: OrderItem } | null>(null);
  const cancelItemOrder = cancelItemRequest ? filteredOrders.find(o => o.id === cancelItemRequest.orderId) ?? null : null;
  const lineasVivas = (cancelItemOrder?.items ?? []).filter(
    (i) => remainingQuantity({ quantity: i.qty, refunded: i.cancelledQty ?? 0 }) > 0
  );
  // Pedido sobre el que el tendero radica una PQRS. El admin no radica: resuelve.
  const [reportOrder, setReportOrder] = React.useState<Order | null>(null);
  const [reportedCode, setReportedCode] = React.useState<string | null>(null);

  // Avanzar un pedido sin pago aprobado descuenta inventario y compromete a la
  // tienda con algo que quizá nunca se pague. No se bloquea —el admin puede
  // tener razones—, pero se avisa antes de confirmar.
  const statusChangeOrder = statusChangeRequest
    ? filteredOrders.find(o => o.id === statusChangeRequest.orderId) ?? null
    : null;
  const statusChangeWarning =
    statusChangeOrder && !isPaymentApproved(statusChangeOrder.paymentStatus)
      ? UNPAID_STATUS_CHANGE_WARNING
      : null;

  // «Listo Recogida» en una parte que no recibe logística: el tendero deja
  // fotos antes de pedir el domiciliario. El admin no: puede destrabar sin foto.
  const pideEvidencia = useStoreEvidenceGate(
    variant === 'seller' ? statusChangeOrder?.storeOrderId ?? null : null,
    variant === 'seller' ? statusChangeRequest?.nextStatus ?? null : null
  );
  const conEvidencia = statusChangeRequest?.nextStatus === 'at_collection' && pideEvidencia === true;
  const esperandoEvidencia =
    variant === 'seller' && statusChangeRequest?.nextStatus === 'at_collection' && pideEvidencia === null;

  const handleConfirmWithEvidence = async (form: StoreEvidenceForm) => {
    if (!statusChangeRequest || !statusChangeOrder?.storeOrderId) return;
    const photos = await uploadStoreEvidencePhotos(statusChangeOrder.storeOrderId, form.files);
    const evidence: StoreEvidencePayload = { photos, observation: form.observation || null };
    await updateOrderStatus(statusChangeRequest.orderId, statusChangeRequest.nextStatus, form.notes, evidence);
    setStatusChangeRequest(null);
  };

  const ordersPerPage = 6;
  const storeFilterThreshold = variant === 'admin' ? 0 : 1;

  // Reset page to 1 if filter or store changes
  React.useEffect(() => {
    setCurrentPage(1);
  }, [filterStatus, selectedStoreId, search]);

  const totalPages = Math.ceil(filteredOrders.length / ordersPerPage);
  const startIndex = (currentPage - 1) * ordersPerPage;
  const paginatedOrders = filteredOrders.slice(startIndex, startIndex + ordersPerPage);

  const handleConfirmRevert = async (targetStatus: OrderStatus, notes: string) => {
    if (!revertOrderId) return;
    // Si falla, el error sube al modal para mostrarse; solo se cierra al lograrlo.
    await revertOrderStatus(revertOrderId, targetStatus, notes);
    setRevertOrderId(null);
  };

  const handleConfirmStatusChange = async (notes: string) => {
    if (statusChangeRequest) {
      await updateOrderStatus(
        statusChangeRequest.orderId,
        statusChangeRequest.nextStatus,
        notes
      );

      // Actualizar la orden seleccionada si el modal de detalle está abierto
      if (selectedOrderForDetail && selectedOrderForDetail.id === statusChangeRequest.orderId) {
        const updated = filteredOrders.find(o => o.id === statusChangeRequest.orderId);
        if (updated) {
          setSelectedOrderForDetail({
            ...updated,
            status: statusChangeRequest.nextStatus
          });
        }
      }

      setStatusChangeRequest(null);
    }
  };

  // Sincronizar el modal de detalle cuando cambian las órdenes en tiempo real
  React.useEffect(() => {
    if (selectedOrderForDetail) {
      const current = filteredOrders.find(o => o.id === selectedOrderForDetail.id);
      if (current) {
        setSelectedOrderForDetail(current);
      }
    }
  }, [filteredOrders, selectedOrderForDetail?.id]);

  return (
    <div className="p-6 lg:p-10 max-w-7xl mx-auto space-y-10">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h1 className="text-4xl font-display text-mm-g mb-2">
            Pedidos
          </h1>
          <p className="text-mm-txs">
            {variant === 'admin'
              ? 'Gestiona todos los pedidos de la plataforma en tiempo real.'
              : 'Gestiona el flujo de trabajo de tu comercio en tiempo real.'}
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-4">
          <div className="flex flex-col gap-1 min-w-[220px]">
            <label className="text-[10px] font-black uppercase tracking-widest text-mm-txw">Número de pedido</label>
            <OrderCodeSearch value={search} onSearch={setSearch} />
          </div>
          {stores.length > storeFilterThreshold && (
            <div className="flex flex-col gap-1 min-w-[200px]">
              <label className="text-[10px] font-black uppercase tracking-widest text-mm-txw">Filtrar por Comercio</label>
              <select
                value={selectedStoreId}
                onChange={(e) => setSelectedStoreId(e.target.value)}
                className="bg-white text-mm-g font-semibold text-sm border border-mm-crd rounded-xl px-4 py-2 shadow-sm focus:outline-none focus:ring-2 focus:ring-mm-g/20 cursor-pointer"
              >
                <option value="all">Todos los comercios</option>
                {stores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div data-tour="ordenes-estados" className="flex flex-col gap-1 min-w-[200px]">
            <label className="text-[10px] font-black uppercase tracking-widest text-mm-txw">Filtrar por Estado</label>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as any)}
              className="bg-white text-mm-g font-semibold text-sm border border-mm-crd rounded-xl px-4 py-2 shadow-sm focus:outline-none focus:ring-2 focus:ring-mm-g/20 cursor-pointer"
            >
              <option value="all">Todos los estados</option>
              <option value="pending">Nuevo</option>
              <option value="confirmed">Confirmado</option>
              <option value="paid">Pagado</option>
              <option value="packing">Empacando</option>
              <option value="at_collection">Listo Recojo</option>
              <option value="dispatched">En Ruta</option>
              <option value="delivered">Entregado</option>
              <option value="cancelled">Cancelado</option>
              <option value="returned">Devuelto</option>
            </select>
          </div>
        </div>
      </div>

      {/* Live Stats Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-6">
        {[
          { label: 'Nuevo', val: stats.pending, color: 'mm-oro', icon: Bell },
          { label: 'Confirmado', val: stats.confirmed, color: 'indigo', icon: CheckCircle2 },
          { label: 'Pagado', val: stats.paid, color: 'emerald', icon: ClipboardList },
          { label: 'Empacando', val: stats.packing, color: 'blue', icon: Package },
          { label: 'Listo Recojo', val: stats.at_collection, color: 'purple', icon: ClipboardList },
          { label: 'En Camino', val: stats.dispatched, color: 'mm-g', icon: Truck },
          { label: 'Entregado', val: stats.delivered, color: 'green', icon: CheckCircle2 },
          { label: 'Cancelado', val: stats.cancelled, color: 'red', icon: XCircle },
          { label: 'Devuelto', val: stats.returned, color: 'slate', icon: History },
          { label: 'Pedidos Hoy', val: stats.totalToday, color: 'mm-txw', icon: History },
        ].map((item, i) => (
          <div key={i} className="bg-white p-5 rounded-[24px] border border-mm-crd shadow-sm flex items-center gap-3.5 hover:shadow-md transition-shadow">
            <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 shadow-sm",
              item.color === 'mm-oro' ? 'bg-mm-orl text-mm-oro border border-mm-oro/10' :
                item.color === 'indigo' ? 'bg-indigo-50 text-indigo-600 border border-indigo-100' :
                  item.color === 'emerald' ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' :
                    item.color === 'blue' ? 'bg-bluel text-blue border border-blue/10' :
                      item.color === 'purple' ? 'bg-purple-50 text-purple-600 border border-purple-100' :
                        item.color === 'mm-g' ? 'bg-mm-gbg text-mm-g border border-mm-g/10' :
                          item.color === 'green' ? 'bg-green-50 text-green-600 border border-green-100' :
                            item.color === 'red' ? 'bg-red-50 text-red-600 border border-red-100' :
                              item.color === 'slate' ? 'bg-slate-100 text-slate-600 border border-slate-200' : 'bg-mm-crd/20 text-mm-txw border border-mm-crd/35'
            )}>
              <item.icon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xl font-bold text-mm-g leading-tight">{item.val}</p>
              <p className="text-[9px] font-black uppercase tracking-wider text-mm-txw truncate">{item.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Order Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
        {loading ? (
          <div className="col-span-full py-20 text-center">
            <Loader2 className="w-10 h-10 animate-spin mx-auto mb-4 text-mm-g" />
            <p className="text-sm font-semibold text-mm-txs">Cargando pedidos de la plataforma...</p>
          </div>
        ) : (
          <AnimatePresence mode="popLayout">
            {paginatedOrders.map(order => {
              // La tarjeta no carga el domicilio: para el comercio se asume que hay mensajero de Picap y el paso
              // que le toca a Picap se da desde el detalle, que sí sabe (si no hay mensajero, ahí sale el botón).
              const config = getStatusConfig(order.status, order.deliveryMode, {
                courierActive: true,
                isAdmin: variant === 'admin',
              });
              return (
                <motion.div
                  key={order.id}
                  layout
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  className="bg-white rounded-[40px] border border-mm-crd shadow-sm overflow-hidden flex flex-col group hover:shadow-xl transition-all duration-500"
                >
                  <div className="p-8 pb-4 relative">
                    <div className="flex justify-between items-start mb-6">
                      <div className="w-14 h-14 bg-mm-gbg rounded-2xl flex items-center justify-center text-3xl shadow-inner border border-mm-crd">
                        📦
                      </div>
                      <Badge className={cn("px-4 py-1 rounded-xl font-black uppercase text-[10px] tracking-widest", config.badgeColor)}>
                        {config.label}
                      </Badge>
                    </div>
                    <h3 className="text-xl font-bold text-mm-g mb-1">
                      Pedido {formatOrderCode(order.code, order.storeOrderId)}
                    </h3>
                    <div className="flex flex-wrap items-center gap-2.5 text-xs text-mm-txs">
                      <span className="flex items-center gap-1.5">
                        <Clock className="w-3 h-3" />
                        {new Date(order.date).toLocaleDateString([], { day: '2-digit', month: '2-digit', year: 'numeric' })}{' '}
                        {new Date(order.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                      {stores.length > storeFilterThreshold && (
                        <span className="bg-mm-gbg text-mm-g px-2 py-0.5 rounded-lg text-[10px] font-extrabold border border-mm-crd/50">
                          🏪 {order.storeName}
                        </span>
                      )}
                    </div>
                    <div className="absolute top-8 right-16 opacity-0 group-hover:opacity-10 shadow-2xl transition-opacity">
                      <TrendingUp className="w-24 h-24 text-mm-g -rotate-12" />
                    </div>
                  </div>

                  <div className="px-8 flex-grow space-y-4">
                    <div className="bg-mm-gbg/30 p-4 rounded-3xl border border-mm-crd/50">
                      <p className="text-[10px] font-black text-mm-txw uppercase tracking-widest mb-3">Contenido</p>
                      <div className="space-y-2">
                        {order.items.slice(0, 3).map((item, idx) => (
                          <div key={idx} className="flex justify-between text-xs font-bold text-mm-g">
                            <span className="truncate pr-4">{item.qty}{item.unit} {item.name}</span>
                            <span className="shrink-0">{formatCOP(item.price * item.qty)}</span>
                          </div>
                        ))}
                        {order.items.length > 3 && (
                          <p className="text-[10px] text-mm-txw font-bold italic">+{order.items.length - 3} productos más...</p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 px-1">
                      <div className="w-8 h-8 rounded-full bg-mm-gbg flex items-center justify-center text-[10px] font-black border border-mm-crd">
                        {order.buyerId.substring(0, 2).toUpperCase()}
                      </div>
                      <div className="overflow-hidden">
                        <p className="text-[10px] font-black text-mm-txw uppercase tracking-widest leading-none mb-1">Entregar en</p>
                        <p className="text-[11px] text-mm-txs truncate font-medium">{order.address}</p>
                      </div>
                    </div>
                  </div>

                  <div className="p-8 pt-6 mt-4 border-t border-mm-crd/50 flex items-center justify-between bg-mm-gbg/10">
                    <div>
                      <p className="text-[10px] font-black text-mm-txw uppercase tracking-widest mb-1">A pagar al comercio</p>
                      <p className="text-xl font-bold text-mm-g">{formatCOP(order.storePayout?.total ?? order.total)}</p>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="rounded-xl px-4 h-10 border border-mm-crd text-mm-txs hover:bg-mm-gbg hover:text-mm-g transition-colors font-bold"
                        onClick={() => setSelectedOrderForDetail(order)}
                      >
                        Ver Detalle
                      </Button>
                      {config.next && !(order.fulfillment === 'consolidated' && order.status === 'at_collection') && (
                        <Button
                          size="sm"
                          className="rounded-xl px-5 h-10 shadow-lg shadow-mm-g/10"
                          onClick={() => setStatusChangeRequest({
                            orderId: order.id,
                            nextStatus: config.next!,
                            nextStatusLabel: getStatusConfig(config.next!).label,
                            actionLabel: config.action!
                          })}
                        >
                          {config.action}
                        </Button>
                      )}
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        )}
        {!loading && filteredOrders.length === 0 && (
          <div className="col-span-full py-32 text-center opacity-30">
            <ClipboardList className="w-32 h-32 mx-auto mb-6" />
            <h3 className="text-2xl font-display">{search ? `Ningún pedido con «${search}»` : 'Bandeja de Entrada Vacía'}</h3>
            <p className="max-w-xs mx-auto mt-2 italic font-medium">Los nuevos pedidos aparecerán aquí automáticamente.</p>
          </div>
        )}
      </div>

      {/* Pagination Footer */}
      {!loading && totalPages > 1 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white px-8 py-5 rounded-[32px] border border-mm-crd shadow-sm mt-8">
          <span className="text-sm text-mm-txs">
            Página <span className="font-bold text-mm-g">{currentPage}</span> de <span className="font-bold text-mm-g">{totalPages}</span>
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
              disabled={currentPage <= 1}
              className="rounded-xl px-5 h-10 border border-mm-crd text-mm-txs hover:bg-mm-gbg hover:text-mm-g transition-colors font-bold disabled:opacity-50"
            >
              Anterior
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
              disabled={currentPage >= totalPages}
              className="rounded-xl px-5 h-10 border border-mm-crd text-mm-txs hover:bg-mm-gbg hover:text-mm-g transition-colors font-bold disabled:opacity-50"
            >
              Siguiente
            </Button>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      <OrderDetailModal
        isOpen={!!selectedOrderForDetail}
        onClose={() => setSelectedOrderForDetail(null)}
        order={selectedOrderForDetail}
        onStartStatusChange={(orderId, status, nextStatusLabel, actionLabel) => setStatusChangeRequest({
          orderId,
          nextStatus: status,
          nextStatusLabel,
          actionLabel
        })}
        onStartRevert={setRevertOrderId}
        onSavePackingNotes={
          savePackingNotes
            ? async (orderId, notes) => {
                await savePackingNotes(orderId, notes);
                setSelectedOrderForDetail((actual) => (actual ? { ...actual, packingNotes: notes || null } : actual));
              }
            : undefined
        }
        onStartCancelPart={(orderId) => {
          setSelectedOrderForDetail(null);
          setCancelWhole(false);
          setCancelOrderId(orderId);
        }}
        onStartCancelOrder={
          cancelWholeOrder
            ? (orderId) => {
                setSelectedOrderForDetail(null);
                setCancelWhole(true);
                setCancelOrderId(orderId);
              }
            : undefined
        }
        onStartCancelItem={(orderId, item) => {
          setSelectedOrderForDetail(null);
          setCancelItemRequest({ orderId, item });
        }}
        onReportProblem={
          variant === 'seller'
            ? (order) => {
                setSelectedOrderForDetail(null);
                setReportedCode(null);
                setReportOrder(order);
              }
            : undefined
        }
      />

      {variant === 'seller' && (
        <PqrsFormModal
          isOpen={!!reportOrder}
          onClose={() => setReportOrder(null)}
          as="seller"
          storeOrderId={reportOrder?.storeOrderId ?? null}
          onCreated={(created) => {
            setReportOrder(null);
            setReportedCode(created.code);
          }}
        />
      )}

      {reportedCode && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[260] max-w-[calc(100vw-2rem)] rounded-full bg-mm-g text-white text-sm font-medium px-5 py-3 shadow-xl flex items-center gap-3"
        >
          <span>Caso {reportedCode} radicado. Lo encuentras en «PQRSF».</span>
          <button type="button" onClick={() => setReportedCode(null)} className="font-bold underline underline-offset-2">
            Cerrar
          </button>
        </div>
      )}

      {/* La tienda no puede cumplir su parte de un pedido compartido */}
      <CancelPartModal
        isOpen={!!cancelOrder}
        onClose={() => setCancelOrderId(null)}
        onConfirm={async (reason) => {
          if (!cancelOrderId) return;
          // Si falla, el error sube al modal; solo se cierra al lograrlo.
          if (cancelWhole && cancelWholeOrder) await cancelWholeOrder(cancelOrderId, reason);
          else await cancelPart(cancelOrderId, reason);
          setCancelOrderId(null);
        }}
        subtotal={cancelOrder?.subtotal ?? cancelOrder?.total ?? 0}
        // Para MercaMesa cuenta si quedan otros comercios en pie; para el
        // comercio, si el pedido es de varios (sus textos no cambian).
        multiStore={
          variant === 'admin'
            ? (cancelOrder?.activePartCount ?? 1) > 1
            : cancelOrder?.fulfillment === 'consolidated'
        }
        actor={variant === 'admin' ? 'admin' : 'store'}
        wholeOrder={cancelWhole}
        paid={isPaymentApproved(cancelOrder?.paymentStatus)}
      />

      {/* El comercio no tiene un producto del pedido */}
      <CancelItemModal
        item={cancelItemRequest?.item ?? null}
        isLastLine={lineasVivas.length === 1 && lineasVivas[0].id === cancelItemRequest?.item.id}
        onClose={() => setCancelItemRequest(null)}
        onConfirm={async ({ quantity, reason }) => {
          if (!cancelItemRequest) return;
          await cancelItem(cancelItemRequest.orderId, { orderItemId: String(cancelItemRequest.item.id), quantity, reason });
          setCancelItemRequest(null);
        }}
      />

      {/* Corrección a un estado anterior */}
      <RevertStatusModal
        isOpen={!!revertOrder}
        onClose={() => setRevertOrderId(null)}
        onConfirm={handleConfirmRevert}
        currentStatus={revertOrder?.status ?? null}
        targets={revertOrder ? getRevertTargets(revertOrder.status, revertOrder.history) : []}
      />

      {/* Status Note Prompt Modal */}
      <StoreEvidenceModal
        isOpen={conEvidencia}
        items={statusChangeOrder?.items ?? []}
        orderCode={statusChangeOrder ? formatOrderCode(statusChangeOrder.code ?? null, statusChangeOrder.id) : ''}
        warning={statusChangeWarning}
        onClose={() => setStatusChangeRequest(null)}
        onConfirm={handleConfirmWithEvidence}
      />

      <StatusNoteModal
        isOpen={!!statusChangeRequest && !conEvidencia && !esperandoEvidencia}
        onClose={() => setStatusChangeRequest(null)}
        onConfirm={handleConfirmStatusChange}
        title="Cambiar Estado del Pedido"
        actionLabel={statusChangeRequest?.actionLabel || 'Confirmar'}
        nextStatusLabel={statusChangeRequest?.nextStatusLabel || ''}
        warning={statusChangeWarning}
      />
    </div>
  );
}
