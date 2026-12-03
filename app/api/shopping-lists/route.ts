import { NextResponse } from 'next/server';
import { createList, listLists } from '@/lib/shopping-lists/shopping-lists';
import { readBody, respond, serverError, withSession } from './respond';

/** Las listas de compras del usuario. */
export async function GET() {
  try {
    const s = await withSession();
    if ('response' in s) return s.response;
    return NextResponse.json({ data: await listLists(s.supabase, s.userId) });
  } catch (error) {
    return serverError(error);
  }
}

/** Crea una lista vacía: `{ name }`. */
export async function POST(request: Request) {
  try {
    const s = await withSession();
    if ('response' in s) return s.response;
    const body = await readBody(request);
    return respond(await createList(s.supabase, s.userId, body.name), 201);
  } catch (error) {
    return serverError(error);
  }
}
