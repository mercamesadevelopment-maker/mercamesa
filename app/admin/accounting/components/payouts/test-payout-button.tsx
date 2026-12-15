'use client';

import { useCallback, useEffect, useState } from 'react';
import { FlaskConical } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmModal } from '@/components/ui/confirm-modal/ConfirmModal';
import { formatCOP } from '@/lib/utils/format';
import type { EstadoDePruebas } from '../../types/payouts';

const NECESITA = new Set(['sin_prueba', 'fallida']);

/**
 * «Dispersión de prueba»: un borrador con un pago pequeño a cada cuenta
 * verificada que nunca recibió plata. Mientras una cuenta no lo reciba, los
 * pedidos de su comercio quedan retenidos.
 */
export function TestPayoutButton({
  fetchPruebas,
  crearPrueba,
  onCreated,
  onError,
  refreshKey,
}: {
  fetchPruebas: () => Promise<EstadoDePruebas>;
  crearPrueba: () => Promise<{ accounts: number; amount: number; totalAmount: number }>;
  onCreated: (mensaje: string) => void;
  onError: (e: unknown) => void;
  /** Cambia cuando la lista de dispersiones se vuelve a leer. */
  refreshKey: unknown;
}) {
  const [estado, setEstado] = useState<EstadoDePruebas | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [trabajando, setTrabajando] = useState(false);

  const cargar = useCallback(() => {
    fetchPruebas().then(setEstado).catch(() => setEstado(null));
  }, [fetchPruebas]);

  useEffect(() => { cargar(); }, [cargar, refreshKey]);

  // Una llave Bre-B sin inscribir espera a que el banco la inscriba: no recibe prueba.
  const pendientes = (estado?.accounts ?? []).filter((c) => NECESITA.has(c.estado) && c.llaveInscrita);
  const esperanLlave = (estado?.accounts ?? []).filter((c) => NECESITA.has(c.estado) && !c.llaveInscrita).length;

  const crear = async () => {
    setTrabajando(true);
    try {
      const r = await crearPrueba();
      onCreated(
        `Quedó un borrador con ${r.accounts} ${r.accounts === 1 ? 'pago' : 'pagos'} de ${formatCOP(r.amount)}. ` +
          'Apruébalo, sube el archivo al banco y, cuando el banco confirme, marca cada pago como pagado o «No llegó».'
      );
      cargar();
    } catch (e) {
      onError(e);
    } finally {
      setTrabajando(false);
      setConfirmando(false);
    }
  };

  return (
    <>
      <Button variant="outline" onClick={() => setConfirmando(true)} disabled={pendientes.length === 0}>
        <FlaskConical className="mr-1.5 h-4 w-4" />
        Dispersión de prueba ({pendientes.length})
      </Button>
      <ConfirmModal
        isOpen={confirmando}
        onClose={() => setConfirmando(false)}
        onConfirm={crear}
        isLoading={trabajando}
        variant="info"
        title="Dispersión de prueba"
        confirmText="Crear borrador"
        message={
          `Se arma un borrador con un pago de ${formatCOP(estado?.amount ?? 1)} para ` +
          `${pendientes.length === 1 ? 'la cuenta' : `las ${pendientes.length} cuentas`} que todavía no reciben un pago: ` +
          `${pendientes.map((c) => c.storeName).join(', ')}. Sus pedidos siguen retenidos hasta que marques la prueba como pagada.` +
          (esperanLlave > 0
            ? ` ${esperanLlave === 1 ? 'Una llave Bre-B espera' : `${esperanLlave} llaves Bre-B esperan`} a que el banco las inscriba (Beneficiarios Bre-B) antes de su prueba.`
            : '')
        }
      />
    </>
  );
}
