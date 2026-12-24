'use client';

import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmModal } from '@/components/ui/confirm-modal/ConfirmModal';
import { Modal } from '@/components/ui/modal/modal';
import { cn } from '@/lib/utils/cn';
import { formatCOP } from '@/lib/utils/format';
import { fechaCorta } from '@/lib/dates/relative-time';
import type { PayoutDetalle } from '../../types/payouts';

/**
 * El detalle de una liquidación, por tienda y con sus pedidos.
 *
 * En una aprobada, cada orden se marca como pagada cuando el banco la pagó: unas
 * o todas las que faltan. Los descuentos por devolución se marcan solos con la
 * primera orden del comercio, porque el banco le paga una sola línea. Cada vez
 * que se marca, el comercio recibe un aviso por la campana y por Meteor.
 *
 * En una dispersión de prueba, cada línea es el pago pequeño a una cuenta: pagada
 * valida la cuenta; «No llegó» le pide al comercio corregirla.
 */
export function PayoutDetailModal({
  detalle,
  onClose,
  onMarcar,
  onMarcarFallida,
}: {
  detalle: PayoutDetalle | null;
  onClose: () => void;
  onMarcar: (itemIds: string[] | 'todas') => Promise<void>;
  onMarcarFallida: (itemId: string) => Promise<void>;
}) {
  const [seleccion, setSeleccion] = useState<Set<string>>(new Set());
  const [confirmando, setConfirmando] = useState<string[] | 'todas' | null>(null);
  const [fallida, setFallida] = useState<{ id: string; tienda: string } | null>(null);
  const [marcando, setMarcando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Al abrir otra liquidación, o al volver a leer la misma después de marcar.
  useEffect(() => {
    setSeleccion(new Set());
    setError(null);
  }, [detalle]);

  const aprobada = detalle?.status === 'approved';
  const pendientes = (detalle?.stores ?? []).flatMap((s) =>
    s.orders.filter((o) => !o.isCharge && !o.paidAt && !o.failedAt)
  );

  const alternar = (id: string) =>
    setSeleccion((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const confirmar = async () => {
    if (!confirmando) return;
    try {
      setMarcando(true);
      setError(null);
      await onMarcar(confirmando);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo marcar como pagado.');
    } finally {
      setMarcando(false);
      setConfirmando(null);
    }
  };

  const confirmarFallida = async () => {
    if (!fallida) return;
    try {
      setMarcando(true);
      setError(null);
      await onMarcarFallida(fallida.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo marcar la prueba.');
    } finally {
      setMarcando(false);
      setFallida(null);
    }
  };

  const cuantas = confirmando === 'todas' ? pendientes.length : confirmando?.length ?? 0;

  return (
    <Modal
      isOpen={!!detalle}
      onClose={onClose}
      title={detalle?.fileName ?? `Borrador #${detalle?.consecutive ?? ''}`}
      maxWidth="max-w-3xl"
    >
      {detalle && (
        <div className="space-y-5 p-6">
          <div className="flex items-center justify-between rounded-2xl bg-mm-gbg/40 p-4">
            <span className="text-sm text-mm-txs">
              {detalle.itemsCount} pedidos · {detalle.stores.length} comercios
            </span>
            <span className="text-xl font-bold text-mm-g">{formatCOP(detalle.totalAmount)}</span>
          </div>

          {aprobada && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-mm-crd p-4">
              <p className="text-sm text-mm-txs">
                {pendientes.length === 0
                  ? 'Todos los pedidos están marcados como pagados.'
                  : `${pendientes.length} ${pendientes.length === 1 ? 'pedido sin marcar' : 'pedidos sin marcar'} como pagados.`}
              </p>
              {pendientes.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={seleccion.size === 0}
                    onClick={() => setConfirmando([...seleccion])}
                  >
                    Marcar seleccionadas ({seleccion.size})
                  </Button>
                  <Button size="sm" onClick={() => setConfirmando('todas')}>
                    Marcar todas como pagadas
                  </Button>
                </div>
              )}
            </div>
          )}

          {error && <div className="rounded-2xl bg-rl p-3 text-sm text-r">{error}</div>}

          <div className="space-y-3">
            {detalle.stores.map((s) => (
              <div key={s.storeId} className="rounded-2xl border border-mm-crd p-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="font-bold text-mm-g">{s.storeName}</p>
                    <p className="text-xs text-mm-txw">
                      {s.holderName} ·{' '}
                      {s.paymentMethod === 'breb'
                        ? 'Llave Bre-B'
                        : s.accountKind === 'checking'
                          ? 'Corriente'
                          : 'Ahorros'}{' '}
                      ····{s.accountLast4}
                    </p>
                  </div>
                  <span className="shrink-0 font-bold text-mm-g">{formatCOP(s.amount)}</span>
                </div>
                {/* Por qué se le paga: cada pedido con su cliente, y los
                    descuentos por devolución como líneas negativas. */}
                <div className="mt-3 divide-y divide-mm-crd/40 rounded-xl border border-mm-crd/60">
                  {s.orders.map((o) => {
                    const marcable = aprobada && !o.isCharge && !o.paidAt && !o.failedAt;
                    return (
                      <div key={o.id} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
                        <label className={cn('flex min-w-0 items-start gap-2.5', marcable && 'cursor-pointer')}>
                          {marcable && (
                            <input
                              type="checkbox"
                              className="mt-0.5 h-4 w-4 accent-mm-g"
                              checked={seleccion.has(o.id)}
                              onChange={() => alternar(o.id)}
                            />
                          )}
                          <span className="min-w-0">
                            <span className="block font-mono font-bold text-mm-g">
                              {o.isCharge && (
                                <Badge variant="error" className="mr-1.5 text-[10px]">Devolución</Badge>
                              )}
                              {o.isTest ? 'Pago de prueba' : o.code}
                            </span>
                            {o.failedAt && (
                              <span className="block text-r">
                                No llegó ({fechaCorta(o.failedAt)}): se le pidió al comercio corregir la cuenta
                              </span>
                            )}
                            {!o.isCharge && !o.isTest && (
                              <span className="block truncate text-mm-txw">
                                {o.buyerName ?? 'Cliente'}
                                {o.orderedAt && ` · ${fechaCorta(o.orderedAt)}`}
                              </span>
                            )}
                          </span>
                        </label>
                        <span className="flex shrink-0 items-center gap-2">
                          {marcable && o.isTest && (
                            <button
                              type="button"
                              className="text-[11px] font-bold text-r underline underline-offset-2"
                              onClick={() => setFallida({ id: o.id, tienda: s.storeName })}
                            >
                              No llegó
                            </button>
                          )}
                          {aprobada && o.paidAt && (
                            <Badge variant="success" className="text-[10px]">Pagada {fechaCorta(o.paidAt)}</Badge>
                          )}
                          <span className={cn('font-bold', o.isCharge ? 'text-r' : 'text-mm-g')}>
                            {formatCOP(o.amount)}
                          </span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={confirmando !== null}
        onClose={() => setConfirmando(null)}
        onConfirm={confirmar}
        isLoading={marcando}
        variant="info"
        title="Marcar como pagadas"
        confirmText="Sí, marcar"
        message={
          detalle?.kind === 'test'
            ? `Vas a marcar ${cuantas === 1 ? '1 pago de prueba' : `${cuantas} pagos de prueba`} como recibidos. Esas cuentas quedan validadas y sus pedidos entran en la siguiente dispersión.`
            : `Vas a marcar ${cuantas === 1 ? '1 pedido' : `${cuantas} pedidos`} como pagados. Cada comercio recibe un aviso de que le pagamos, y el archivo de esta dispersión ya no se podrá regenerar.`
        }
      />

      <ConfirmModal
        isOpen={fallida !== null}
        onClose={() => setFallida(null)}
        onConfirm={confirmarFallida}
        isLoading={marcando}
        variant="danger"
        title="El pago de prueba no llegó"
        confirmText="Sí, no llegó"
        message={`La cuenta de ${fallida?.tienda ?? 'este comercio'} queda «por corregir» y el comercio recibe un aviso para revisarla. Sus pedidos siguen retenidos hasta que registre la cuenta corregida y reciba una nueva prueba. Si es una llave Bre-B que no estaba inscrita en el banco, no se le pide corregir nada: recibe otra prueba cuando se inscriba.`}
      />
    </Modal>
  );
}
