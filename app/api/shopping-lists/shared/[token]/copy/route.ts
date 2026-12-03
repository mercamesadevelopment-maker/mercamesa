import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { copySharedList } from '@/lib/shopping-lists/shopping-lists';
import { respond, serverError, withSession } from '../../../respond';

/** Guarda una copia de la lista compartida en las listas del usuario. */
export async function POST(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;
    const s = await withSession();
    if ('response' in s) return s.response;
    return respond(await copySharedList(s.supabase, createSupabaseServiceClient(), s.userId, token), 201);
  } catch (error) {
    return serverError(error);
  }
}
