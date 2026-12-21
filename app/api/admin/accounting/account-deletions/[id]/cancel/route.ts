import { NextResponse } from 'next/server';
import { accountingAuth } from '@/lib/accounting/route-helpers';
import { cancelDeletionRequest, DeletionRequestError } from '@/lib/accounts/deletion-requests';

/** No se le pudo devolver o se arrepintió: se cancela la solicitud y la cuenta vuelve a quedar activa. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await accountingAuth('update');
    if ('error' in auth) return auth.error;
    const { id } = await params;

    const body = await request.json().catch(() => ({}));
    const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 500) : '';
    if (!reason) return NextResponse.json({ error: 'Escribe por qué se cancela.' }, { status: 400 });

    await cancelDeletionRequest(auth.service, { requestId: id, actorId: auth.userId, reason });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof DeletionRequestError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('admin/accounting/account-deletions/cancel POST:', error);
    return NextResponse.json({ error: 'No se pudo cancelar la solicitud.' }, { status: 500 });
  }
}
