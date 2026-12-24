'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import { Modal } from '@/components/ui/modal/modal';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils/cn';
import { formatCOP } from '@/lib/utils/format';
import type { BuyerCancelOptions } from '@/lib/orders/cancel-part-rules';
import { cancelMyOrder } from '../../services/cancel-order.service';

interface BuyerCancelOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Ya se canceló: la lista se vuelve a cargar al cerrar. */
  onCancelled: () => void;
  orderId: string;
  storeOrderId: string | null;
  /** Código de la compra (MM-…), el que ve el comprador. */
  orderCode: string;
  storeName: string;
  storeCount: number;
  paid: boolean;
  /** Saldo a favor apartado para un pedido sin pagar: vuelve a su cuenta. */
  creditApplied: number;
  options: BuyerCancelOptions;
}

type Alcance = 'part' | 'whole';

/**
 * El comprador cancela su pedido. Sin pagar, siempre entero y sin plata de por
 * medio. Pagado, antes de que el comercio empiece a empacar, y lo pagado le
 * queda como saldo a favor: se le dice antes, porque no es un reembolso.
 */
export function BuyerCancelOrderModal({
  isOpen,
  onClose,
  onCancelled,
  orderId,
  storeOrderId,
  orderCode,
  storeName,
  storeCount,
  paid,
  creditApplied,
  options,
}: BuyerCancelOrderModalProps) {
  const [alcance, setAlcance] = useState<Alcance>(options.whole ? 'whole' : 'part');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [abonado, setAbonado] = useState<number | null>(null);

  useEffect(() => {
    if (isOpen) {
      setAlcance(options.whole ? 'whole' : 'part');
      setReason('');
      setError(null);
      setAbonado(null);
    }
  }, [isOpen, options.whole]);

  const varios = storeCount > 1;
  const eligeAlcance = paid && options.part && options.whole;

  const confirmar = async () => {
    try {
      setEnviando(true);
      setError(null);
      const r = await cancelMyOrder({
        orderId,
        storeOrderId: alcance === 'part' ? storeOrderId : null,
        reason: reason.trim(),
      });
      setAbonado(r.refunded);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cancelar el pedido.');
    } finally {
      setEnviando(false);
    }
  };

  const cerrar = () => {
    if (abonado !== null) onCancelled();
    onClose();
  };

  if (abonado !== null) {
    return (
      <Modal isOpen={isOpen} onClose={cerrar} title="Pedido cancelado" maxWidth="max-w-md">
        <div className="space-y-5 p-6">
          <div className="flex items-start gap-3 rounded-2xl border border-salvia/30 bg-mm-gbg p-4">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-salvia" />
            <p className="text-sm text-mm-g">
              {paid
                ? `Listo. Te abonamos ${formatCOP(abonado)} como saldo a favor: se usa solo en tu próxima compra.`
                : 'Listo, cancelamos tu pedido. No se te cobró nada.'}
            </p>
          </div>
          <div className="flex justify-end">
            <Button size="sm" onClick={cerrar}>
              Entendido
            </Button>
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Cancelar pedido" maxWidth="max-w-md">
      <div className="space-y-5 p-6">
        {eligeAlcance && (
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-semibold text-mm-g">¿Qué quieres cancelar?</legend>
            {(
              [
                ['part', `Solo lo de ${storeName}`, 'Los demás comercios siguen con tu pedido.'],
                ['whole', `Toda la compra (${storeCount} comercios)`, `Se cancela el pedido ${orderCode} completo, con el domicilio.`],
              ] as const
            ).map(([valor, titulo, ayuda]) => (
              <label
                key={valor}
                className={cn(
                  'flex cursor-pointer items-start gap-3 rounded-2xl border p-3 transition-colors',
                  alcance === valor ? 'border-mm-g bg-mm-gbg' : 'border-mm-crd hover:bg-mm-gbg/50'
                )}
              >
                <input
                  type="radio"
                  name="alcance"
                  value={valor}
                  checked={alcance === valor}
                  onChange={() => setAlcance(valor)}
                  className="mt-1 accent-mm-g"
                />
                <span>
                  <span className="block text-sm font-semibold text-mm-g">{titulo}</span>
                  <span className="block text-xs text-mm-txs">{ayuda}</span>
                </span>
              </label>
            ))}
          </fieldset>
        )}

        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div className="space-y-1.5 text-sm text-amber-900">
            {paid ? (
              <>
                <p>
                  {alcance === 'part'
                    ? `Se cancela lo de ${storeName}.`
                    : varios
                      ? `Se cancela el pedido ${orderCode} con sus ${storeCount} comercios.`
                      : `Se cancela el pedido ${orderCode}.`}
                </p>
                <p className="font-semibold">
                  Lo que pagaste por eso te queda como saldo a favor para tu próxima compra en MercaMesa. No se devuelve a
                  tu tarjeta ni a tu cuenta.
                </p>
              </>
            ) : (
              <>
                <p>
                  {varios
                    ? `Se cancela el pedido ${orderCode} completo, con sus ${storeCount} comercios.`
                    : `Se cancela el pedido ${orderCode}.`}{' '}
                  No se te cobró nada.
                </p>
                {creditApplied > 0 && (
                  <p>El saldo a favor que ibas a usar ({formatCOP(creditApplied)}) vuelve a tu cuenta.</p>
                )}
              </>
            )}
            <p>No se puede deshacer.</p>
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="motivo-cancelacion" className="ml-1 text-sm font-medium text-mm-txs">
            ¿Por qué lo cancelas? <span className="text-mm-txw">(opcional)</span>
          </label>
          <textarea
            id="motivo-cancelacion"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={500}
            placeholder="Ej: Me equivoqué de dirección."
            className="h-20 w-full resize-none rounded-xl border-1.5 border-mm-crd bg-white px-4 py-2.5 text-base text-mm-g outline-none transition-all placeholder:text-mm-txw focus:border-mm-g focus:ring-2 focus:ring-mm-gll sm:text-sm"
          />
        </div>

        {error && (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        )}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" size="sm" onClick={onClose} disabled={enviando}>
            Volver
          </Button>
          <Button variant="danger" size="sm" onClick={confirmar} loading={enviando}>
            <XCircle className="h-4 w-4" />
            {enviando ? 'Cancelando…' : 'Sí, cancelar'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
