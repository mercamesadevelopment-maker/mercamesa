import { NextResponse } from 'next/server';
import { addressChangeStatus, createAddressChange } from '@/lib/orders/address-change';
import { buyerSession, errorResponse } from './respond';

/** Si el comprador puede cambiar la dirección del pedido ahora. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { user, service, denied } = await buyerSession();
    if (denied) return denied;
    return NextResponse.json({ data: await addressChangeStatus(service!, id, user!.id) });
  } catch (error) {
    return errorResponse(error);
  }
}

/** Pide el cambio a `{ addressId }`. Vuelve a cotizar aquí: el valor nunca sale del navegador. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { user, service, denied } = await buyerSession();
    if (denied) return denied;
    const body = await request.json().catch(() => ({}));
    const addressId = typeof body.addressId === 'string' ? body.addressId : '';
    if (!addressId) return NextResponse.json({ error: 'Elige la dirección nueva.' }, { status: 400 });
    return NextResponse.json({ data: await createAddressChange(service!, id, user!.id, addressId) });
  } catch (error) {
    return errorResponse(error);
  }
}
