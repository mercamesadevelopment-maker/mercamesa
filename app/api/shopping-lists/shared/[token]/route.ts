import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { getSharedList } from '@/lib/shopping-lists/shopping-lists';
import { respond, serverError, withSession } from '../../respond';

/** Una lista compartida, en solo lectura, para cualquier usuario con sesión que tenga el link. */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;
    const s = await withSession();
    if ('response' in s) return s.response;
    return respond(await getSharedList(s.supabase, createSupabaseServiceClient(), s.userId, token));
  } catch (error) {
    return serverError(error);
  }
}
