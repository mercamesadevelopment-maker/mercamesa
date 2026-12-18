import type {
  CotizacionCambio,
  EstadoCambioDireccion,
  ResultadoCambio,
} from '@/lib/orders/address-change';

/** Cambiar la dirección de un pedido pagado (`app/api/orders/[id]/address-change`). */

async function leer<T>(res: Response, fallo: string): Promise<T> {
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? fallo);
  return json.data as T;
}

const base = (orderId: string) => `/api/orders/${orderId}/address-change`;

export async function fetchAddressChangeStatus(orderId: string): Promise<EstadoCambioDireccion> {
  return leer(await fetch(base(orderId)), 'No pudimos revisar si se puede cambiar la dirección.');
}

export async function quoteAddressChange(orderId: string, addressId: string): Promise<CotizacionCambio> {
  return leer(
    await fetch(`${base(orderId)}/quote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ addressId }),
    }),
    'No pudimos calcular el domicilio a esa dirección.'
  );
}

export async function requestAddressChange(orderId: string, addressId: string): Promise<ResultadoCambio> {
  return leer(
    await fetch(base(orderId), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ addressId }),
    }),
    'No pudimos cambiar la dirección.'
  );
}

export type ResultadoAplicar = ResultadoCambio & { pago?: string | null };

export async function applyPaidAddressChange(orderId: string, changeId: string): Promise<ResultadoAplicar> {
  return leer(
    await fetch(`${base(orderId)}/${changeId}/apply`, { method: 'POST' }),
    'No pudimos aplicar el cambio de dirección.'
  );
}
