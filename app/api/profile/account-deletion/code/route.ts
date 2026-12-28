import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { createSupabaseStatelessClient } from '@/lib/supabase/stateless-client';
import {
  checkCodeRateLimit,
  getClientIp,
  issueCode,
  RESEND_COOLDOWN_SECONDS,
} from '@/lib/auth/verification-codes';
import { accountDeletionCodeEmail, sendEmail } from '@/lib/email/resend';
import { loadRoleKey, selfDeletionStatus } from '@/lib/accounts/self-delete';

/**
 * Primer paso para eliminar la cuenta: confirma la contraseña y manda el código
 * al correo. Igual que el cambio de contraseña: una sesión abierta y desatendida
 * no basta para borrar la cuenta de otro.
 */
export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user || !user.email) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

    const body = await request.json().catch(() => ({}));
    const password = typeof body.password === 'string' ? body.password : '';
    if (!password) return NextResponse.json({ error: 'Escribe tu contraseña.' }, { status: 400 });

    const service = createSupabaseServiceClient();
    const estado = await selfDeletionStatus(service, user.id, await loadRoleKey(service, user.id));
    if (estado.block) return NextResponse.json({ error: estado.block.message }, { status: 409 });

    // Sin cookies: con el cliente de la sesión, comprobar la contraseña la reemplazaría.
    const { error: signInError } = await createSupabaseStatelessClient().auth.signInWithPassword({
      email: user.email,
      password,
    });
    if (signInError) return NextResponse.json({ error: 'Contraseña incorrecta' }, { status: 400 });

    const ip = getClientIp(request);
    const key = { column: 'user_id' as const, value: user.id };
    const limite = await checkCodeRateLimit({ service, purpose: 'account_deletion', key, ip });
    if (limite) {
      return NextResponse.json(
        { error: limite.error, retryAfterSeconds: limite.retryAfterSeconds },
        { status: limite.status }
      );
    }

    const code = await issueCode({ service, purpose: 'account_deletion', key, ip, extra: { email: user.email } });

    try {
      await sendEmail({
        to: user.email,
        subject: 'Confirma que quieres eliminar tu cuenta - MercaMesa',
        html: accountDeletionCodeEmail(code),
      });
    } catch (err) {
      console.error('account-deletion/code: no se pudo enviar el código', err);
      return NextResponse.json(
        { error: 'No pudimos enviarte el código. Intenta de nuevo en unos minutos.' },
        { status: 502 }
      );
    }

    return NextResponse.json({ cooldownSeconds: RESEND_COOLDOWN_SECONDS }, { status: 200 });
  } catch (error) {
    console.error('account-deletion/code', error);
    return NextResponse.json({ error: 'No pudimos enviarte el código. Intenta de nuevo.' }, { status: 500 });
  }
}
