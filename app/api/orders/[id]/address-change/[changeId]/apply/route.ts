import { NextResponse } from 'next/server';
import { AddressChangeError, applyAddressChange } from '@/lib/orders/address-change';
import { buyerSession, errorResponse } from '../../respond';

/**
 * Aplica un cambio cuyo pago ya se aprobó. Lo llama la página del estado del
 * pago al volver de ZonaPagos; si el pago sigue pendiente, responde ese estado.
 */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string; changeId: string }> }) {
  try {
    const { id, changeId } = await params;
    const { user, service, denied } = await buyerSession();
    if (denied) return denied;

    const { data: cambio } = await service!
      .from('order_address_changes')
      .select('order_id, buyer_id')
      .eq('id', changeId)
      .maybeSingle();
    if (!cambio || cambio.order_id !== id || cambio.buyer_id !== user!.id) {
      throw new AddressChangeError('El cambio de dirección no existe.', 404);
    }
    const resultado = await applyAddressChange(service!, changeId, user!.id);
    if (resultado.estado !== 'pendiente_pago') return NextResponse.json({ data: resultado });

    // Sin aplicar todavía: el estado del último intento de pago de esta diferencia.
    const { data: pago } = await service!
      .from('payments')
      .select('status')
      .eq('address_change_id', changeId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    return NextResponse.json({ data: { ...resultado, pago: pago?.status ?? null } });
  } catch (error) {
    return errorResponse(error);
  }
}
