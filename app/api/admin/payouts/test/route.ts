import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { requirePermission } from '@/lib/auth/require-permission';
import { SinPedidosError } from '@/lib/payouts/build-draft';
import { construirPruebas } from '@/lib/payouts/build-test-payout';
import { loadPaymentTestStatus } from '@/lib/payouts/payment-test';
import { loadPayoutSettings, PayoutConfigError } from '@/lib/payouts/settings';

/** El pago de prueba de cada cuenta verificada, y cuánto se envía. */
export async function GET() {
  try {
    const supabase = await createClient();
    const denied = await requirePermission(supabase, 'payouts', 'read');
    if (denied) return denied;

    const service = createSupabaseServiceClient();
    const [accounts, settings] = await Promise.all([loadPaymentTestStatus(service), loadPayoutSettings(service)]);
    return NextResponse.json({ data: { accounts, amount: settings.testAmount } }, { status: 200 });
  } catch (error: unknown) {
    if (error instanceof PayoutConfigError) return NextResponse.json({ error: error.message }, { status: 409 });
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/** Arma la dispersión de prueba en borrador. */
export async function POST() {
  try {
    const supabase = await createClient();
    const denied = await requirePermission(supabase, 'payouts', 'create', 'No tienes permisos para generar dispersiones');
    if (denied) return denied;

    const { data: { user } } = await supabase.auth.getUser();
    const r = await construirPruebas(createSupabaseServiceClient(), user?.id ?? null);
    return NextResponse.json({ data: r }, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof PayoutConfigError || error instanceof SinPedidosError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
