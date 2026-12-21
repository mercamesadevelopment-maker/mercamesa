'use client';

import { useEffect, useState } from 'react';
import { Loader2, Info, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/form-fields';
import { Modal } from '@/components/ui/modal/modal';
import { fechaCompleta } from '@/lib/dates/relative-time';
import { VENTANA_MAX, VENTANA_MIN, VENTANA_POR_DEFECTO_MIN } from '@/lib/orders/address-change-rules';
import { useAddressChangeSettings } from '../hooks/use-address-change-settings';

/** Cuántos minutos tiene el comprador, después de pagar, para cambiar la dirección. */
export function AddressChangeSettingsTab() {
  const { history, vigente, loading, error, fetchSettings, guardar } = useAddressChangeSettings();
  const [abierto, setAbierto] = useState(false);
  const [trabajando, setTrabajando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const [form, setForm] = useState({ windowMinutes: VENTANA_POR_DEFECTO_MIN, notes: '' });

  useEffect(() => { fetchSettings(); }, [fetchSettings]);

  const abrir = () => {
    setForm({ windowMinutes: vigente?.windowMinutes ?? VENTANA_POR_DEFECTO_MIN, notes: '' });
    setFallo(null);
    setAbierto(true);
  };

  const enviar = async () => {
    setTrabajando(true);
    setFallo(null);
    try {
      await guardar(form);
      setAbierto(false);
    } catch (e: unknown) {
      setFallo(e instanceof Error ? e.message : 'No se pudo guardar el parámetro.');
    } finally {
      setTrabajando(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-8 w-8 animate-spin text-mm-txw" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && <div className="rounded-2xl bg-rl px-4 py-3 text-sm font-medium text-r">{error}</div>}

      <div className="flex items-start gap-2.5 rounded-2xl border border-mm-crd/40 bg-mm-gbg/30 p-4">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-mm-txw" />
        <p className="text-xs leading-relaxed text-mm-txs">
          El tiempo cuenta desde que se aprueba el pago. Se cierra antes si un domiciliario ya aceptó el pedido:
          cambiar la dirección con un conductor asignado lo dejaría sin viaje. El cambio aplica también a los
          pedidos en curso.
        </p>
      </div>

      {vigente && (
        <div className="rounded-3xl border border-mm-crd bg-white p-6">
          <h3 className="mb-4 text-sm font-bold text-mm-g">Vigente</h3>
          <dl>
            <dt className="text-xs font-semibold text-mm-txw">Tiempo para cambiar la dirección</dt>
            <dd className="text-sm font-bold text-mm-g">{vigente.windowMinutes} minutos desde el pago</dd>
          </dl>
        </div>
      )}

      <Button onClick={abrir}>
        <Plus className="mr-1.5 h-4 w-4" />
        Nuevo ajuste
      </Button>

      {history.length > 1 && (
        <div>
          <h3 className="mb-2 text-sm font-bold text-mm-g">Historial</h3>
          <div className="divide-y divide-mm-crd/40 rounded-2xl border border-mm-crd">
            {history.slice(1).map((h) => (
              <div key={h.id} className="px-4 py-3 text-xs">
                <p className="text-mm-txs">
                  <span className="font-bold text-mm-g">{h.windowMinutes} min</span>
                </p>
                <p className="text-mm-txw">
                  {fechaCompleta(h.createdAt)}
                  {h.changedByName && ` · ${h.changedByName}`}
                  {h.notes && ` · ${h.notes}`}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      <Modal isOpen={abierto} onClose={() => setAbierto(false)} title="Cambio de dirección" maxWidth="max-w-lg">
        <div className="space-y-5 p-6">
          <div className="space-y-4">
            <Input
              label={`Minutos después del pago (de ${VENTANA_MIN} a ${VENTANA_MAX})`}
              inputMode="numeric"
              value={String(form.windowMinutes)}
              onChange={(e) => setForm({ ...form, windowMinutes: Number(e.target.value.replace(/\D/g, '') || 0) })}
            />
            <Input
              label="Observación del cambio"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </div>

          {fallo && <div className="rounded-2xl bg-rl px-4 py-3 text-sm font-medium text-r">{fallo}</div>}

          <div className="flex justify-end gap-3 border-t border-mm-crd/40 pt-4">
            <Button variant="outline" onClick={() => setAbierto(false)} disabled={trabajando}>
              Cancelar
            </Button>
            <Button onClick={enviar} loading={trabajando}>Guardar</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
