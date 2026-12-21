import { NextResponse } from 'next/server';
import { accountingAuth, serverError } from '@/lib/accounting/route-helpers';
import { listDeletionRequests } from '@/lib/accounts/deletion-requests';

/** Las solicitudes para eliminar una cuenta con saldo a favor (`lib/accounts/deletion-requests.ts`). */
export async function GET() {
  try {
    const auth = await accountingAuth();
    if ('error' in auth) return auth.error;
    return NextResponse.json({ data: await listDeletionRequests(auth.service) });
  } catch (error) {
    return serverError('admin/accounting/account-deletions GET', error);
  }
}
