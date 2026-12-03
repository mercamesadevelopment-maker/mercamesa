import { NextResponse } from 'next/server'
import { createClient } from '../../../../../lib/supabase/server'
import { isValidBusinessHours, isValidHolidayHours } from '@/lib/stores/business-hours'
import type { Database } from '@/types/database_generated'

type StoreUpdate = Database['public']['Tables']['stores']['Update']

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

    const body = await request.json()
    if (!isValidBusinessHours(body.business_hours)) {
      return NextResponse.json({ error: 'business_hours inválido' }, { status: 400 })
    }
    // El horario de festivos es opcional: sin él, no se toca.
    if (body.holiday_hours !== undefined && !isValidHolidayHours(body.holiday_hours)) {
      return NextResponse.json({ error: 'holiday_hours inválido' }, { status: 400 })
    }

    // Admins pueden ajustar el horario de cualquier tienda
    const { data: profile } = await supabase
      .from('profiles')
      .select('role_id, roles ( name )')
      .eq('id', user.id)
      .single()

    const isAdmin = (profile?.roles as any)?.name === 'admin'

    if (!isAdmin) {
      const { data: storeOwnerRole } = await supabase
        .from('roles')
        .select('id')
        .eq('name', 'store_owner')
        .single()

      if (!storeOwnerRole) {
        return NextResponse.json({ error: 'No se encontró el rol store_owner' }, { status: 500 })
      }

      const { data: membership } = await supabase
        .from('store_members')
        .select('id')
        .eq('store_id', id)
        .eq('user_id', user.id)
        .eq('role_id', storeOwnerRole.id)
        .maybeSingle()

      if (!membership) {
        return NextResponse.json({ error: 'No tienes permisos sobre este comercio' }, { status: 403 })
      }
    }

    const { data, error } = await supabase
      .from('stores')
      .update({
        business_hours: body.business_hours,
        ...(body.holiday_hours !== undefined ? { holiday_hours: body.holiday_hours } : {}),
      } as StoreUpdate)
      .eq('id', id)
      .select('id, business_hours, holiday_hours')
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    return NextResponse.json({ data }, { status: 200 })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
