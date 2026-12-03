import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { createListFromOrder } from '@/lib/shopping-lists/shopping-lists';
import { readBody, respond, serverError, withSession } from '../respond';

/** Una lista con los productos de un pedido del usuario: `{ orderId }`. */
export async function POST(request: Request) {
  try {
    const s = await withSession();
    if ('response' in s) return s.response;
    const body = await readBody(request);
    return respond(await createListFromOrder(s.supabase, createSupabaseServiceClient(), s.userId, body.orderId), 201);
  } catch (error) {
    return serverError(error);
  }
}
