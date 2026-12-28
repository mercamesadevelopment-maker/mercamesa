'use client';

import { useState } from 'react';
import { Plus, Store, User, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/form-fields';
import { Modal } from '@/components/ui/modal/modal';
import { fechaCompleta } from '@/lib/dates/relative-time';
import { DEFAULT_MAX_STORES_PER_ORDER, MAX_STORES_MAX, MAX_STORES_MIN } from '@/lib/offers/offer-limit';
import { useOrderStoreLimit } from '../hooks/use-order-store-limit';

/** Cuántos comercios de una misma plaza caben en un pedido. */
export function OrderStoreLimitSection() {
  const { history, vigente, loading, error, guardar } = useOrderStoreLimit();
  const [abierto, setAbierto] = useState(false);
  const [trabajando, setTrabajando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const [form, setForm] = useState({ maxStores: DEFAULT_MAX_STORES_PER_ORDER, notes: '' });

  const abrir = () => {
    setForm({ maxStores: vigente?.maxStores ?? DEFAULT_MAX_STORES_PER_ORDER, notes: '' });
    setFallo(null);
    setAbierto(true);
  };

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrabajando(true);
    setFallo(null);
    try {
      await guardar(form);
      setAbierto(false);
    } catch (err: unknown) {
      setFallo(err instanceof Error ? err.message : 'No se pudo guardar el parámetro.');
    } finally {
      setTrabajando(false);
    }
  };

  if (loading) return <div className="p-8 text-center text-sm text-mm-txs">Cargando máximo de comercios...</div>;

  return (
    <section className="space-y-4">
      {error && <div className="rounded-2xl bg-rl px-4 py-3 text-sm font-medium text-r">{error}</div>}

      <div className="flex flex-col justify-between gap-4 rounded-3xl border border-mm-crd bg-mm-gbg/40 p-6 sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-mm-g text-white">
            <Store className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-mm-txw">Máximo de comercios por pedido</p>
            <p className="font-display text-3xl text-mm-g">
              {vigente?.maxStores ?? DEFAULT_MAX_STORES_PER_ORDER} comercios
            </p>
            {vigente && (
              <p className="mt-1 flex items-center gap-3 text-xs text-mm-txs">
                <span className="flex items-center gap-1"><User className="h-3 w-3" /> {vigente.changedByName || 'Sistema'}</span>
                <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> {fechaCompleta(vigente.createdAt)}</span>
              </p>
            )}
          </div>
        </div>
        <Button size="sm" onClick={abrir}>
          <Plus className="mr-2 h-4 w-4" /> Nuevo ajuste
        </Button>
      </div>

      <p className="px-1 text-xs leading-relaxed text-mm-txs">
        Cuántos comercios de una misma plaza caben en un pedido. Un cambio aplica a las canastas desde que se recargan;
        los pedidos ya creados no cambian.
      </p>

      {history.length > 1 && (
        <div>
          <h4 className="mb-2 text-sm font-bold text-mm-g">Historial</h4>
          <div className="divide-y divide-mm-crd/40 rounded-2xl border border-mm-crd">
            {history.slice(1).map((h) => (
              <div key={h.id} className="px-4 py-3 text-xs">
                <p className="font-bold text-mm-g">{h.maxStores} comercios</p>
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

      <Modal isOpen={abierto} onClose={() => setAbierto(false)} title="Máximo de comercios por pedido" maxWidth="max-w-md">
        <form onSubmit={enviar} className="space-y-4 p-6">
          <Input
            label={`Comercios por pedido (de ${MAX_STORES_MIN} a ${MAX_STORES_MAX})`}
            inputMode="numeric"
            value={String(form.maxStores)}
            onChange={(e) => setForm({ ...form, maxStores: Number(e.target.value.replace(/\D/g, '') || 0) })}
            required
          />
          <Input
            label="Observación del ajuste"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            placeholder="Ej: Se amplía por la plaza nueva"
            required
          />

          {fallo && <div className="rounded-2xl bg-rl px-4 py-3 text-sm font-medium text-r">{fallo}</div>}

          <div className="flex justify-end gap-3 border-t border-mm-crd/40 pt-4">
            <Button type="button" variant="outline" onClick={() => setAbierto(false)} disabled={trabajando}>
              Cancelar
            </Button>
            <Button type="submit" loading={trabajando}>Guardar</Button>
          </div>
        </form>
      </Modal>
    </section>
  );
}
