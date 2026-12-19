import { NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { AddressChangeError } from '@/lib/orders/address-change';
import { DeliveryOutOfCoverageError, DeliveryQuoteUnavailableError } from '@/lib/pricing/delivery-quote';

/** La sesión del comprador y el cliente de servicio. El dueño del pedido lo comprueba `lib/orders/address-change.ts`. */
export async function buyerSession() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { user: null, service: null, denied: NextResponse.json({ error: 'No autorizado' }, { status: 401 }) };
  const service = createSupabaseServiceClient() as unknown as SupabaseClient<any>;
  return { user, service, denied: null };
}

export function errorResponse(error: unknown) {
  if (error instanceof AddressChangeError) return NextResponse.json({ error: error.message }, { status: error.status });
  if (error instanceof DeliveryOutOfCoverageError) return NextResponse.json({ error: error.message }, { status: 422 });
  if (error instanceof DeliveryQuoteUnavailableError) {
    return NextResponse.json(
      {
        error:
          'En este momento no podemos calcular el domicilio a esa dirección. Vuelve a intentarlo en unos minutos; tu pedido sigue igual.',
      },
      { status: 503 }
    );
  }
  console.error('cambio de dirección:', error);
  return NextResponse.json({ error: 'No se pudo cambiar la dirección. Intenta de nuevo.' }, { status: 500 });
}
