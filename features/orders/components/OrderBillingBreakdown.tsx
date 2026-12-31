import type { ReactNode } from 'react';
import type { Order } from '@/features/orders/types/order.types';
import { formatCOP } from '@/lib/utils/format';
import { cn } from '@/lib/utils/cn';

/**
 * Los valores de una parte de pedido en el panel del comercio y del admin, en dos
 * bloques que no se mezclan:
 *
 * - Lo que se le paga al comercio por su parte: el mismo valor de la dispersión.
 * - El pedido completo: lo que pagó el comprador, con los gastos de MercaMesa.
 *
 * Antes iban en una sola lista: los productos y el total eran de la parte y los
 * gastos del pedido entero, así que en un pedido de varios comercios no sumaban.
 */
export function OrderBillingBreakdown({ order }: { order: Order }) {
  const payout = order.storePayout;
  const varios = order.fulfillment === 'consolidated';
  const ownDelivery = order.deliveryMode === 'store';
  // El comerciante solo lee su parte: sin las demás, no se sabe cuántas son.
  const comercios = (order.partCount ?? 1) > 1 ? `${order.partCount} comercios` : 'varios comercios';
  const parteSinPago = order.status === 'cancelled' || order.status === 'returned';

  return (
    <div className="space-y-5 border-t border-mm-crd/40 pt-4 text-xs font-semibold text-mm-txw">
      {payout && (
        <section className="space-y-3">
          <Linea etiqueta={varios ? 'Productos de este comercio' : 'Productos'} valor={payout.products} />
          {payout.ownDelivery > 0 && <Linea etiqueta="Domicilio del comercio" valor={payout.ownDelivery} />}
          {payout.cancelledProducts > 0 && (
            <Linea etiqueta="Productos cancelados" valor={-payout.cancelledProducts} negativo />
          )}
          <div className="flex justify-between items-center text-mm-g border-t border-mm-crd/40 pt-3">
            <span className="text-sm font-bold">Total a pagar al comercio</span>
            <span className="text-2xl font-black">{formatCOP(payout.total)}</span>
          </div>
          {parteSinPago && (
            <p className="text-[11px] font-medium text-mm-txw">
              {order.status === 'cancelled' ? 'Cancelado' : 'Devuelto'}: no se le paga al comercio.
            </p>
          )}
        </section>
      )}

      <section className="space-y-3 rounded-2xl bg-mm-gbg/45 p-4">
        <h4 className="font-mono text-[10px] font-bold uppercase tracking-wider text-mm-txw">
          {varios ? `Pedido completo (${comercios})` : 'Pedido completo'}
        </h4>
        <Linea
          etiqueta={varios ? 'Productos de todos los comercios' : 'Productos de terceros'}
          valor={order.orderSubtotal ?? order.subtotal ?? order.total}
        />
        {(order.discount ?? 0) > 0 && <Linea etiqueta="Descuento aplicado" valor={-(order.discount ?? 0)} negativo />}
        {/* Lo que en la factura va como «Domicilio». Nunca «servicio»: un servicio lleva IVA. */}
        {(order.serviceCommission ?? 0) > 0 && (
          <Linea etiqueta="Gastos administrativos" valor={order.serviceCommission ?? 0} />
        )}
        {(order.messagesAmount ?? 0) > 0 && (
          <Linea etiqueta="Gastos operativos (mensajes)" valor={order.messagesAmount ?? 0} />
        )}
        {(order.deliveryFee ?? 0) > 0 && <Linea etiqueta="Domicilio" valor={order.deliveryFee ?? 0} />}
        {ownDelivery && (
          <Linea
            etiqueta={
              <>
                Domicilio del comercio
                {order.storeDeliveryCollection === 'outside' ? ' (se cobra al entregar)' : ''}
              </>
            }
            valor={order.storeDeliveryFee ?? 0}
          />
        )}
        {(order.platformCommission ?? 0) > 0 && (
          <Linea etiqueta="Gastos administrativos (sobre el neto)" valor={order.platformCommission ?? 0} />
        )}
        <div className="flex justify-between items-center text-mm-g border-t border-mm-crd/40 pt-3">
          <span className="text-sm font-bold">Total del pedido</span>
          <span className="text-base font-black">{formatCOP(order.orderTotal ?? order.total)}</span>
        </div>
      </section>
    </div>
  );
}

function Linea({ etiqueta, valor, negativo }: { etiqueta: ReactNode; valor: number; negativo?: boolean }) {
  return (
    <div className={cn('flex justify-between gap-3', negativo && 'text-red-500 font-bold')}>
      <span>{etiqueta}</span>
      <span className={cn('font-bold', !negativo && 'text-mm-g')}>
        {negativo ? `-${formatCOP(Math.abs(valor))}` : formatCOP(valor)}
      </span>
    </div>
  );
}
