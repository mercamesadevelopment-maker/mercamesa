'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { CotizacionCambio, EstadoCambioDireccion } from '@/lib/orders/address-change';
import {
  fetchAddressChangeStatus,
  quoteAddressChange,
  requestAddressChange,
} from '@/features/orders/services/address-change.service';
import {
  iniciarPagoDeCambio,
  PERFIL_SIN_DOCUMENTO,
  PERFIL_SIN_EMAIL,
} from '@/features/payment/services/payment.service';
import { formatCOP } from '@/lib/utils/format';

/**
 * El cambio de dirección de un pedido, mientras el modal está abierto: si se
 * puede, la dirección elegida, su cotización y el envío (con pago si cuesta más).
 */
export function useAddressChange(orderId: string | null, open: boolean, onDone: (mensaje: string) => void) {
  const router = useRouter();
  const [estado, setEstado] = useState<EstadoCambioDireccion | null>(null);
  const [addressId, setAddressId] = useState<string | null>(null);
  const [lista, setLista] = useState(false);
  const [cotizacion, setCotizacion] = useState<CotizacionCambio | null>(null);
  const [cargando, setCargando] = useState(false);
  const [cotizando, setCotizando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !orderId) return;
    setCargando(true);
    setError(null);
    setCotizacion(null);
    fetchAddressChangeStatus(orderId)
      .then((e) => {
        setEstado(e);
        setAddressId(e.direccionActualId);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setCargando(false));
  }, [open, orderId]);

  // Cotiza cada vez que elige otra dirección que sirva para despachar.
  useEffect(() => {
    setCotizacion(null);
    if (!open || !orderId || !addressId || !lista || addressId === estado?.direccionActualId) return;
    let vigente = true;
    setCotizando(true);
    setError(null);
    quoteAddressChange(orderId, addressId)
      .then((c) => vigente && setCotizacion(c))
      .catch((e: Error) => vigente && setError(e.message))
      .finally(() => vigente && setCotizando(false));
    return () => {
      vigente = false;
    };
  }, [open, orderId, addressId, lista, estado?.direccionActualId]);

  const elegir = useCallback((id: string) => setAddressId(id), []);

  const confirmar = async () => {
    if (!orderId || !addressId) return;
    setEnviando(true);
    setError(null);
    try {
      const r = await requestAddressChange(orderId, addressId);
      if (r.estado === 'pendiente_pago') {
        window.location.href = await iniciarPagoDeCambio(orderId, r.cambioId);
        return;
      }
      if (r.estado === 'aplicado') {
        onDone(
          r.saldo > 0
            ? `Listo: cambiamos la dirección y te abonamos ${formatCOP(r.saldo)} como saldo a favor.`
            : 'Listo: cambiamos la dirección de entrega.'
        );
      } else if (r.estado === 'rechazado') {
        setError(r.mensaje);
      }
      setEnviando(false);
    } catch (e) {
      const message = e instanceof Error ? e.message : 'No pudimos cambiar la dirección.';
      if (message === PERFIL_SIN_DOCUMENTO || message === PERFIL_SIN_EMAIL) {
        router.push('/profile?incomplete=1');
        return;
      }
      setError(message);
      setEnviando(false);
    }
  };

  return {
    estado,
    addressId,
    elegir,
    setLista,
    cotizacion,
    cargando,
    cotizando,
    enviando,
    error,
    confirmar,
  };
}
