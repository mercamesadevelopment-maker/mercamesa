import type { RoleKey } from '@/lib/auth/roles';
import type { MeteorChatWidget } from '@/lib/env';

/**
 * Qué chat de Carolina le toca a cada rol: el comprador (minorista o mayorista)
 * el de compradores y el comercio el de comercios. Los demás roles no tienen.
 * Lo usan la página (`features/meteor-chat`) y la ruta que firma al usuario.
 */
export function widgetDelRol(role: RoleKey | null | undefined): MeteorChatWidget | null {
  if (role === 'retail' || role === 'wholesale') return 'compradores';
  if (role === 'provider') return 'comercios';
  return null;
}
