import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { claimCode, GENERIC_CODE_ERROR, releaseCode } from '@/lib/auth/verification-codes';
import { deleteOwnAccount, loadRoleKey, selfDeletionStatus } from '@/lib/accounts/self-delete';

/**
 * Eliminar la propia cuenta (`lib/accounts/self-delete.ts`).
 *
 * GET: el saldo a favor y lo que lo impide, para el diálogo.
 * POST: con el código del correo, la elimina o, si tiene saldo, deja la
 * solicitud para que Contabilidad se lo devuelva primero.
 */
export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

    const service = createSupabaseServiceClient();
    const data = await selfDeletionStatus(service, user.id, await loadRoleKey(service, user.id));
    return NextResponse.json({ data });
  } catch (error) {
    console.error('account-deletion GET', error);
    return NextResponse.json({ error: 'No pudimos revisar tu cuenta. Intenta de nuevo.' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

    const body = await request.json().catch(() => ({}));
    const code = typeof body.code === 'string' ? body.code.replace(/\D/g, '') : '';
    if (code.length !== 6) return NextResponse.json({ error: 'Escribe el código de 6 dígitos.' }, { status: 400 });

    const service = createSupabaseServiceClient();
    const claim = await claimCode({
      service,
      purpose: 'account_deletion',
      key: { column: 'user_id', value: user.id },
      code,
    });
    // Un doble clic: la otra petición ya está eliminando la cuenta.
    if (claim.ok === 'duplicado') return NextResponse.json({ data: { kind: 'en_curso' } });
    if (claim.ok !== true) return NextResponse.json({ error: GENERIC_CODE_ERROR }, { status: 400 });

    // Para cerrar las sesiones al final: después de la supresión ya no se puede leer.
    const { data: { session } } = await supabase.auth.getSession();

    const resultado = await deleteOwnAccount(service, { userId: user.id, role: await loadRoleKey(service, user.id) });
    if (resultado.ok === false) {
      // No se hizo nada: que pueda reintentar con el mismo código.
      await releaseCode({ service, id: claim.row.id });
      return NextResponse.json({ error: resultado.message }, { status: resultado.status });
    }

    // Cierra la sesión en todos sus dispositivos. Con la cuenta suprimida o
    // inactiva, `proxy.ts` ya no la deja navegar; esto corta también la API.
    if (session?.access_token) {
      const { error } = await service.auth.admin.signOut(session.access_token, 'global');
      if (error) console.error('account-deletion: no se cerraron las sesiones', error.message);
    }

    return NextResponse.json({ data: resultado });
  } catch (error) {
    console.error('account-deletion POST', error);
    return NextResponse.json({ error: 'No pudimos eliminar tu cuenta. Intenta de nuevo.' }, { status: 500 });
  }
}
