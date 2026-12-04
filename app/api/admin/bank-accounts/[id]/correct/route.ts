import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { requirePermission } from '@/lib/auth/require-permission';
import { BankAccountReviewError, correctBankAccount } from '@/lib/payouts/bank-account-review';

/**
 * MercaMesa corrige un dato de la cuenta vigente de un comercio, contra su
 * certificado bancario (`{ datos, nota }`). Queda una cuenta nueva, verificada
 * por quien corrige, y se le avisa al comercio.
 *
 * Con el cliente de sesión: la función de la base comprueba el permiso y deja a
 * quien corrige como quien verificó (`auth.uid()`).
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const supabase = await createClient();

    const denied = await requirePermission(supabase, 'payouts', 'update', 'No tienes permisos para corregir cuentas bancarias');
    if (denied) return denied;

    const body = await request.json().catch(() => ({}));
    const data = await correctBankAccount(supabase, id, body.datos ?? {}, String(body.nota ?? ''));
    return NextResponse.json({ data }, { status: 200 });
  } catch (error: unknown) {
    if (error instanceof BankAccountReviewError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('bank-accounts/correct:', error);
    return NextResponse.json({ error: 'No se pudo corregir la cuenta.' }, { status: 500 });
  }
}
