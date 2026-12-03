import { deleteList, getList, renameList } from '@/lib/shopping-lists/shopping-lists';
import { readBody, respond, serverError, withSession } from '../respond';

type Ctx = { params: Promise<{ id: string }> };

/** La lista con sus renglones y el precio de hoy. */
export async function GET(_request: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const s = await withSession();
    if ('response' in s) return s.response;
    return respond(await getList(s.supabase, s.userId, id));
  } catch (error) {
    return serverError(error);
  }
}

/** Renombrar: `{ name }`. */
export async function PATCH(request: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const s = await withSession();
    if ('response' in s) return s.response;
    const body = await readBody(request);
    return respond(await renameList(s.supabase, s.userId, id, body.name));
  } catch (error) {
    return serverError(error);
  }
}

export async function DELETE(_request: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const s = await withSession();
    if ('response' in s) return s.response;
    return respond(await deleteList(s.supabase, s.userId, id));
  } catch (error) {
    return serverError(error);
  }
}
