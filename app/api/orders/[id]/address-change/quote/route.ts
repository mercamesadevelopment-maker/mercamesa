import { NextResponse } from 'next/server';
import { quoteAddressChange } from '@/lib/orders/address-change';
import { buyerSession, errorResponse } from '../respond';

/** Cotiza el domicilio del pedido a `{ addressId }`. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { user, service, denied } = await buyerSession();
    if (denied) return denied;
    const body = await request.json().catch(() => ({}));
    const addressId = typeof body.addressId === 'string' ? body.addressId : '';
    if (!addressId) return NextResponse.json({ error: 'Elige la dirección nueva.' }, { status: 400 });
    return NextResponse.json({ data: await quoteAddressChange(service!, id, user!.id, addressId) });
  } catch (error) {
    return errorResponse(error);
  }
}
