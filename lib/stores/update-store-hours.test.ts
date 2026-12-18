import { describe, expect, it } from 'vitest';
import { updateStoreHours } from './update-store-hours';

const HORARIO = [1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, is_closed: false, open_time: '08:00', close_time: '17:30' }));

/**
 * Un cliente de Supabase de mentira: quién es miembro de qué comercio, el rol
 * general de cada persona y qué se guardó en `stores`.
 */
function cliente(opts: { miembros: Record<string, string>; roles: Record<string, string> }) {
  const guardado: unknown[] = [];
  const supabase: any = {
    from(tabla: string) {
      const filtros: Record<string, unknown> = {};
      const q: any = {
        select: () => q,
        update: (fila: unknown) => (guardado.push(fila), q),
        eq: (col: string, val: unknown) => ((filtros[col] = val), q),
        maybeSingle: async () => {
          if (tabla === 'store_members') {
            const rol = opts.miembros[`${filtros.store_id}:${filtros.user_id}`];
            return { data: rol ? { id: 'm', rol } : null };
          }
          return { data: null };
        },
        single: async () => {
          if (tabla === 'profiles') return { data: { roles: { name: opts.roles[filtros.id as string] } } };
          return { data: { id: filtros.id }, error: null };
        },
      };
      return q;
    },
  };
  return { supabase, guardado };
}

const MATICES = 'matices';
const base = {
  // La cuenta del caso es `seller` en Matices, no dueña.
  miembros: { [`${MATICES}:equipo`]: 'seller', [`${MATICES}:duena`]: 'store_owner' },
  roles: { equipo: 'seller', duena: 'seller', extrano: 'seller', super: 'superadmin', admin: 'admin' },
};

describe('guardar el horario de un comercio', () => {
  it('una persona del equipo con rol seller puede (era «No tienes permisos sobre este comercio»)', async () => {
    const { supabase, guardado } = cliente(base);
    const r = await updateStoreHours(supabase, MATICES, 'equipo', { business_hours: HORARIO });
    expect(r.status).toBe(200);
    expect(guardado).toHaveLength(1);
  });

  it('la dueña, el admin y el superadmin pueden', async () => {
    for (const quien of ['duena', 'admin', 'super']) {
      const { supabase } = cliente(base);
      expect((await updateStoreHours(supabase, MATICES, quien, { business_hours: HORARIO })).status).toBe(200);
    }
  });

  it('alguien de otro comercio no puede y no se guarda nada', async () => {
    const { supabase, guardado } = cliente(base);
    const r = await updateStoreHours(supabase, MATICES, 'extrano', { business_hours: HORARIO });
    expect(r.status).toBe(403);
    expect(guardado).toHaveLength(0);
  });

  it('un horario inválido se rechaza antes de mirar permisos', async () => {
    const { supabase, guardado } = cliente(base);
    expect((await updateStoreHours(supabase, MATICES, 'equipo', { business_hours: [] })).status).toBe(400);
    expect((await updateStoreHours(supabase, MATICES, 'equipo', { business_hours: HORARIO, holiday_hours: 'x' })).status).toBe(400);
    expect(guardado).toHaveLength(0);
  });
});
