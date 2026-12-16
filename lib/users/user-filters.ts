/**
 * Filtros de Admin → Usuarios que vale la pena probar: el del teléfono.
 * Se aplican en memoria sobre la lista ya cargada.
 */

export const PHONE_FILTERS = ['verificado', 'sin_verificar', 'sin_telefono'] as const;
export type PhoneFilter = (typeof PHONE_FILTERS)[number] | '';

export const PHONE_FILTER_LABEL: Record<(typeof PHONE_FILTERS)[number], string> = {
  verificado: 'Teléfono verificado',
  sin_verificar: 'Teléfono sin verificar',
  sin_telefono: 'Sin teléfono',
};

interface UserPhone {
  phone: string | null;
  phoneVerifiedAt: string | null;
  anonymizedAt: string | null;
}

/**
 * Un usuario eliminado solo sale sin filtro: ya no tiene teléfono que verificar
 * ni a quién escribirle.
 */
export function matchesPhoneFilter(user: UserPhone, filter: PhoneFilter): boolean {
  if (!filter) return true;
  if (user.anonymizedAt) return false;
  const tiene = Boolean(user.phone?.trim());
  if (filter === 'sin_telefono') return !tiene;
  if (filter === 'verificado') return tiene && Boolean(user.phoneVerifiedAt);
  return tiene && !user.phoneVerifiedAt;
}
