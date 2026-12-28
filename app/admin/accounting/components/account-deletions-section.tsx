'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { Table } from '@/components/ui/table/components/Table';
import { Modal } from '@/components/ui/modal/modal';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/form-fields';
import { formatCOP } from '@/lib/utils/format';
import { formatPhone } from '@/lib/phone/phone';
import { fechaCompleta, fechaCorta } from '@/lib/dates/relative-time';
import type { DeletionRequestRow } from '@/lib/accounts/deletion-requests';
import {
  cancelAccountDeletionService,
  fetchAccountDeletions,
  registerDeletionRefundService,
} from '../services/accounting.service';
import { ListState } from './list-state';

const ORIGEN: Record<DeletionRequestRow['origin'], string> = {
  comprador: 'La pidió el comprador',
  superadmin: 'Supresión del superadmin',
  inactividad: 'Cierre por inactividad',
};

/**
 * Compradores que piden eliminar su cuenta con saldo a favor: el dinero se les
 * devuelve por fuera (a los compradores no se les pide cuenta bancaria; se les
 * contacta) y aquí se registra con su referencia. Al registrarlo, el saldo pasa a
 * 0 y la cuenta se elimina (`lib/accounts/deletion-requests.ts`).
 */
export function AccountDeletionsSection() {
  const [rows, setRows] = useState<DeletionRequestRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [accion, setAccion] = useState<{ kind: 'refund' | 'cancel'; row: DeletionRequestRow } | null>(null);
  const [texto, setTexto] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [errorAccion, setErrorAccion] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      setError(null);
      setRows(await fetchAccountDeletions());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar la información.');
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const cerrar = () => {
    setAccion(null);
    setTexto('');
    setErrorAccion(null);
  };

  const confirmar = async () => {
    if (!accion) return;
    // Reintentar la eliminación no pide referencia: la devolución ya está registrada.
    const valor =
      accion.kind === 'refund' && accion.row.status === 'pagada' ? accion.row.reference ?? '' : texto.trim();
    if (!valor) {
      setErrorAccion(accion.kind === 'refund' ? 'Escribe la referencia de la transferencia.' : 'Escribe por qué se cancela.');
      return;
    }
    setGuardando(true);
    try {
      if (accion.kind === 'refund') await registerDeletionRefundService(accion.row.id, valor);
      else await cancelAccountDeletionService(accion.row.id, valor);
      cerrar();
    } catch (e) {
      setErrorAccion(e instanceof Error ? e.message : 'No se pudo completar.');
    } finally {
      setGuardando(false);
      // Aunque falle la eliminación, la devolución pudo quedar registrada.
      await cargar();
    }
  };

  // Sin ninguna solicitud no se muestra el bloque: es lo normal.
  if (rows && rows.length === 0) return null;

  const columns = [
    {
      key: 'requestedAt',
      label: 'Fecha',
      render: (r: DeletionRequestRow) => (
        <span className="whitespace-nowrap text-xs text-mm-txs" title={fechaCompleta(r.requestedAt)}>
          {fechaCorta(r.requestedAt)}
        </span>
      ),
    },
    {
      key: 'buyer',
      label: 'Cliente y contacto',
      render: (r: DeletionRequestRow) => (
        <div className="text-xs">
          <p className="font-bold text-mm-g">{r.buyerName || '—'}</p>
          <p className="text-mm-txs">{r.buyerEmail ?? '—'}</p>
          {r.buyerPhone && <p className="text-mm-txs">{formatPhone(r.buyerPhone)}</p>}
          <p className="text-mm-txw">{ORIGEN[r.origin]}</p>
        </div>
      ),
    },
    {
      key: 'amount',
      label: 'Saldo a devolver',
      render: (r: DeletionRequestRow) => (
        <span className="font-bold text-mm-g">{formatCOP(r.creditAmount ?? r.currentBalance ?? 0)}</span>
      ),
    },
    {
      key: 'status',
      label: 'Estado',
      render: (r: DeletionRequestRow) => {
        if (r.status === 'pendiente_pago') {
          return <span className="rounded-full bg-warnl px-2.5 py-1 text-xs font-bold text-warn">Por devolver</span>;
        }
        if (r.status === 'cancelada') {
          return (
            <div className="text-xs">
              <span className="rounded-full bg-mm-gbg px-2.5 py-1 font-bold text-mm-txs">Cancelada</span>
              {r.cancelReason && <p className="mt-1.5 text-mm-txw">{r.cancelReason}</p>}
            </div>
          );
        }
        return (
          <div className="text-xs">
            <span
              className={
                r.status === 'eliminada'
                  ? 'rounded-full bg-okl px-2.5 py-1 font-bold text-ok'
                  : 'rounded-full bg-rl px-2.5 py-1 font-bold text-r'
              }
            >
              {r.status === 'eliminada' ? 'Devuelto y eliminada' : 'Devuelto, falta eliminar'}
            </span>
            <p className="mt-1.5 text-mm-txw">
              Ref. <span className="font-mono">{r.reference}</span>
              {r.paidAt && ` · ${fechaCorta(r.paidAt)}`}
              {r.paidByName && ` · ${r.paidByName}`}
            </p>
          </div>
        );
      },
    },
  ];

  return (
    <section className="space-y-3">
      <div>
        <h3 className="font-display text-lg text-mm-g">Devolución de saldo por eliminación de cuenta</h3>
        <p className="text-sm text-mm-txs">
          Contacta al cliente, devuélvele su saldo a favor y registra aquí la referencia: su saldo pasa a cero y la
          cuenta se elimina.
        </p>
      </div>
      <ListState loading={!rows && !error} error={error}>
        <div className="rounded-3xl border border-mm-crd bg-white">
          <Table<DeletionRequestRow>
            data={rows ?? []}
            columns={columns}
            getRowKey={(r) => r.id}
            emptyMessage="No hay solicitudes."
            actions={(r: DeletionRequestRow) =>
              r.status === 'pendiente_pago' ? (
                <div className="flex flex-wrap justify-end gap-2">
                  <Button size="sm" className="whitespace-nowrap" onClick={() => setAccion({ kind: 'refund', row: r })}>
                    <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                    Registrar devolución
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="whitespace-nowrap"
                    onClick={() => setAccion({ kind: 'cancel', row: r })}
                  >
                    <XCircle className="mr-1.5 h-3.5 w-3.5" />
                    Cancelar
                  </Button>
                </div>
              ) : r.status === 'pagada' ? (
                <Button size="sm" className="whitespace-nowrap" onClick={() => setAccion({ kind: 'refund', row: r })}>
                  Reintentar eliminación
                </Button>
              ) : null
            }
          />
        </div>
      </ListState>

      <Modal
        isOpen={!!accion}
        onClose={cerrar}
        title={
          accion?.kind === 'cancel'
            ? 'Cancelar la solicitud'
            : accion?.row.status === 'pagada'
              ? 'Reintentar la eliminación'
              : 'Registrar la devolución del saldo'
        }
        maxWidth="max-w-md"
      >
        {accion && (
          <form
            className="space-y-4 p-6"
            onSubmit={(e) => {
              e.preventDefault();
              confirmar();
            }}
          >
            {accion.kind === 'refund' ? (
              <>
                <p className="text-sm leading-relaxed text-mm-txs">
                  {accion.row.status === 'pagada' ? (
                    <>
                      La devolución ya quedó registrada. Vuelve a intentar eliminar la cuenta de{' '}
                      <span className="font-bold text-mm-g">{accion.row.buyerName || 'el cliente'}</span>.
                    </>
                  ) : (
                    <>
                      Confirma que ya le transferiste{' '}
                      <span className="font-bold text-mm-g">{formatCOP(accion.row.currentBalance ?? 0)}</span> a{' '}
                      <span className="font-bold text-mm-g">{accion.row.buyerName || 'el cliente'}</span>. Su saldo
                      pasa a cero y su cuenta se elimina. No se puede deshacer.
                    </>
                  )}
                </p>
                {accion.row.status !== 'pagada' && (
                  <Input
                    label="Referencia de la transferencia"
                    value={texto}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setTexto(e.target.value)}
                    placeholder="Número o comprobante"
                    maxLength={120}
                    autoFocus
                  />
                )}
              </>
            ) : (
              <>
                <p className="text-sm leading-relaxed text-mm-txs">
                  La cuenta de <span className="font-bold text-mm-g">{accion.row.buyerName || 'el cliente'}</span>{' '}
                  vuelve a quedar activa y conserva su saldo. Úsalo si no respondió o si cambió de opinión.
                </p>
                <Textarea
                  label="Motivo"
                  value={texto}
                  onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setTexto(e.target.value)}
                  maxLength={500}
                  rows={3}
                  autoFocus
                />
              </>
            )}
            {errorAccion && <p className="text-xs font-medium text-r">{errorAccion}</p>}
            <div className="flex justify-end gap-3 pt-2">
              <Button type="button" variant="outline" onClick={cerrar}>
                Volver
              </Button>
              <Button
                type="submit"
                loading={guardando}
                variant={accion.kind === 'cancel' ? 'danger' : 'primary'}
              >
                {accion.kind === 'cancel' ? 'Cancelar solicitud' : accion.row.status === 'pagada' ? 'Reintentar' : 'Registrar y eliminar'}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </section>
  );
}
