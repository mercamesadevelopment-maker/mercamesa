import { addItem } from '@/lib/shopping-lists/shopping-lists';
import { readBody, respond, serverError, withSession } from '../../respond';

/** Agrega un producto: `{ storeProductId, quantity }`. Si ya estaba, suma la cantidad. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const s = await withSession();
    if ('response' in s) return s.response;
    const body = await readBody(request);
    return respond(await addItem(s.supabase, s.userId, id, body.storeProductId, body.quantity), 201);
  } catch (error) {
    return serverError(error);
  }
}
