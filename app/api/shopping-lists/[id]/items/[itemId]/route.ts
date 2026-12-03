import { removeItem, setItemQty } from '@/lib/shopping-lists/shopping-lists';
import { readBody, respond, serverError, withSession } from '../../../respond';

type Ctx = { params: Promise<{ id: string; itemId: string }> };

/** Cambia la cantidad: `{ quantity }`. */
export async function PATCH(request: Request, { params }: Ctx) {
  try {
    const { id, itemId } = await params;
    const s = await withSession();
    if ('response' in s) return s.response;
    const body = await readBody(request);
    return respond(await setItemQty(s.supabase, s.userId, id, itemId, body.quantity));
  } catch (error) {
    return serverError(error);
  }
}

export async function DELETE(_request: Request, { params }: Ctx) {
  try {
    const { id, itemId } = await params;
    const s = await withSession();
    if ('response' in s) return s.response;
    return respond(await removeItem(s.supabase, s.userId, id, itemId));
  } catch (error) {
    return serverError(error);
  }
}
