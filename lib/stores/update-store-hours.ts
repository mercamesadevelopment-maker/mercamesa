import type { SupabaseClient } from '@supabase/supabase-js';
import { canManageStore } from '@/lib/auth/can-manage-store';
import { isValidBusinessHours, isValidHolidayHours } from '@/lib/stores/business-hours';

/**
 * Guarda el horario de un comercio (Ajustes → Horario y el admin).
 *
 * Lo puede cambiar quien puede gestionar el comercio (`canManageStore`): cualquier
 * miembro de su equipo, el admin o el superadmin. Es lo mismo que deja la política
 * `stores_update` de la base. Hasta diciembre de 2026 la ruta exigía ser
 * `store_owner` o `admin`, y a una persona del equipo con rol `seller`, o al
 * superadmin, le respondía «No tienes permisos sobre este comercio».
 */
export async function updateStoreHours(
  supabase: SupabaseClient<any>,
  storeId: string,
  userId: string,
  body: { business_hours?: unknown; holiday_hours?: unknown }
): Promise<{ status: number; body: Record<string, unknown> }> {
  if (!isValidBusinessHours(body.business_hours)) {
    return { status: 400, body: { error: 'business_hours inválido' } };
  }
  // El horario de festivos es opcional: sin él, no se toca.
  if (body.holiday_hours !== undefined && !isValidHolidayHours(body.holiday_hours)) {
    return { status: 400, body: { error: 'holiday_hours inválido' } };
  }

  if (!(await canManageStore(supabase, storeId, userId))) {
    return { status: 403, body: { error: 'No tienes permisos sobre este comercio' } };
  }

  const { data, error } = await supabase
    .from('stores')
    .update({
      business_hours: body.business_hours,
      ...(body.holiday_hours !== undefined ? { holiday_hours: body.holiday_hours } : {}),
    })
    .eq('id', storeId)
    .select('id, business_hours, holiday_hours')
    .single();

  if (error) return { status: 400, body: { error: error.message } };
  return { status: 200, body: { data } };
}
