import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { updateStoreHours } from '@/lib/stores/update-store-hours'

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const supabase = await createClient()

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json().catch(() => ({}))
    const result = await updateStoreHours(supabase, id, user.id, body)
    return NextResponse.json(result.body, { status: result.status })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
