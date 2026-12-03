import { shareList, unshareList } from '@/lib/shopping-lists/shopping-lists';
import { respond, serverError, withSession } from '../../respond';

type Ctx = { params: Promise<{ id: string }> };

/** Compartir: devuelve el token del link (`/lists/<token>`). */
export async function POST(_request: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const s = await withSession();
    if ('response' in s) return s.response;
    return respond(await shareList(s.supabase, s.userId, id));
  } catch (error) {
    return serverError(error);
  }
}

/** Dejar de compartir: el link que ya se mandó deja de servir. */
export async function DELETE(_request: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const s = await withSession();
    if ('response' in s) return s.response;
    return respond(await unshareList(s.supabase, s.userId, id));
  } catch (error) {
    return serverError(error);
  }
}
