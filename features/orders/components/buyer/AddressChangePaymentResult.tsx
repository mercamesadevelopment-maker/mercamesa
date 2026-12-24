'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Clock, RefreshCw, XCircle } from 'lucide-react';
import { syncPaymentStatus } from '@/features/payment/services/payment.service';
import { applyPaidAddressChange, type ResultadoAplicar } from '@/features/orders/services/address-change.service';
import { formatCOP } from '@/lib/utils/format';

/**
 * Al volver de ZonaPagos con la diferencia de un cambio de dirección: verifica
 * el pago y, si se aprobó, aplica el cambio. Si el comprador cierra la pestaña,
 * lo aplica la tarea programada.
 */
export function AddressChangePaymentResult({ orderId, changeId }: { orderId: string; changeId: string }) {
  const [cargando, setCargando] = useState(true);
  const [resultado, setResultado] = useState<ResultadoAplicar | null>(null);
  const [error, setError] = useState<string | null>(null);

  const revisar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      // Consulta en ZonaPagos los intentos abiertos. Si falla, igual se intenta
      // aplicar: el estado del cambio lo deja el trigger del pago aprobado.
      await syncPaymentStatus(orderId).catch((e) => console.error('No se pudo verificar el pago:', e));
      setResultado(await applyPaidAddressChange(orderId, changeId));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pudimos revisar el pago.');
    } finally {
      setCargando(false);
    }
  }, [orderId, changeId]);

  useEffect(() => {
    revisar();
  }, [revisar]);

  if (cargando) {
    return (
      <Tarjeta>
        <RefreshCw className="mb-6 h-16 w-16 animate-spin text-mm-g" />
        <h1 className="mb-2 text-center font-display text-2xl text-mm-g">Verificando el pago</h1>
        <p className="text-center text-mm-txs">Estamos confirmando el pago de la diferencia del domicilio…</p>
      </Tarjeta>
    );
  }

  const r = resultado;
  const enProceso = r?.estado === 'pendiente_pago' && (r.pago === 'pending' || r.pago === 'processing');

  return (
    <Tarjeta>
      {error ? (
        <Estado icono={XCircle} tono="r" titulo="No pudimos verificar" texto={error} />
      ) : r?.estado === 'aplicado' ? (
        <Estado
          icono={CheckCircle2}
          tono="ok"
          titulo="Dirección cambiada"
          texto={`Tu pedido ahora llega a la nueva dirección.${r.saldo > 0 ? ` Te abonamos ${formatCOP(r.saldo)} como saldo a favor.` : ''}`}
        />
      ) : r?.estado === 'rechazado' ? (
        <Estado
          icono={XCircle}
          tono="r"
          titulo="No se pudo cambiar la dirección"
          texto={`${r.mensaje}${r.saldo > 0 ? ` Te abonamos ${formatCOP(r.saldo)} como saldo a favor.` : ''}`}
        />
      ) : enProceso ? (
        <Estado
          icono={Clock}
          tono="warn"
          titulo="Pago en proceso"
          texto="Tu banco aún no confirma el pago. Cuando se apruebe cambiamos la dirección; mientras tanto el pedido sigue yendo a la dirección anterior."
        />
      ) : (
        <Estado
          icono={XCircle}
          tono="r"
          titulo="El pago no se completó"
          texto="La dirección del pedido no cambió. Si quieres, intenta de nuevo desde «Mis pedidos» mientras siga habilitado."
        />
      )}

      <div className="grid w-full grid-cols-1 gap-4">
        <Link
          href="/orders"
          className="flex items-center justify-center rounded-2xl bg-mm-g px-6 py-4 font-bold text-white transition-colors hover:bg-mm-g/90"
        >
          Ver mis pedidos
        </Link>
        {enProceso && (
          <button
            onClick={revisar}
            className="flex items-center justify-center rounded-2xl border border-mm-crd px-6 py-4 font-bold text-mm-g transition-colors hover:bg-mm-bg"
          >
            Actualizar estado
          </button>
        )}
      </div>
    </Tarjeta>
  );
}

function Tarjeta({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex w-full max-w-md flex-col items-center rounded-[40px] border border-mm-crd bg-white p-10 shadow-sm">
      {children}
    </div>
  );
}

const TONOS = { ok: 'text-mm-g', r: 'text-red-600', warn: 'text-orange-500' } as const;

function Estado({
  icono: Icono,
  tono,
  titulo,
  texto,
}: {
  icono: React.ElementType;
  tono: keyof typeof TONOS;
  titulo: string;
  texto: string;
}) {
  return (
    <>
      <Icono className={`mb-6 h-20 w-20 ${TONOS[tono]}`} />
      <h1 className={`mb-2 text-center font-display text-3xl ${TONOS[tono]}`}>{titulo}</h1>
      <p className="mb-8 text-center text-mm-txs">{texto}</p>
    </>
  );
}
