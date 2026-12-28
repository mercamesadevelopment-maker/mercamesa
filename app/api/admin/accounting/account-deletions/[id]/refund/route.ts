import { NextResponse } from 'next/server';
import { accountingAuth } from '@/lib/accounting/route-helpers';
import { DeletionRequestError, registerCreditRefundAndDelete } from '@/lib/accounts/deletion-requests';

/**
 * Contabilidad ya le devolvió el saldo al comprador por fuera: queda la
 * constancia con su referencia, el saldo pasa a 0 y la cuenta se elimina. Si la
 * devolución ya estaba registrada y la eliminación falló, reintenta la eliminación.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await accountingAuth('update');
    if ('error' in auth) return auth.error;
    const { id } = await params;

    const body = await request.json().catch(() => ({}));
    const reference = typeof body.reference === 'string' ? body.reference.trim().slice(0, 120) : '';

    const resultado = await registerCreditRefundAndDelete(auth.service, {
      requestId: id,
      actorId: auth.userId,
      reference,
    });
    if (!resultado.deleted) return NextResponse.json({ error: resultado.message }, { status: 409 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof DeletionRequestError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('admin/accounting/account-deletions/refund POST:', error);
    return NextResponse.json({ error: 'No se pudo registrar la devolución.' }, { status: 500 });
  }
}
