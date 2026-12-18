import { createHmac } from 'node:crypto';
import type { MeteorChatWidget } from '@/lib/env';
import { toE164 } from '@/lib/phone/phone';

/**
 * El chat de Carolina (Meteor) dentro de MercaMesa.
 *
 * Meteor carga el chat con el token público del widget y le pide a nuestra ruta
 * (`app/api/chat-carolina/[widget]`) un token del usuario: un JWT HS256 firmado
 * con el secreto del widget, que dura 10 minutos. Meteor comprueba la firma y,
 * en cada llamada a nuestro MCP, manda el `sub` en `X-Meteor-Verified-User`
 * (`lib/mcp/request-identity.ts`). Funciones puras.
 */

/** Cuánto dura el token del usuario. Meteor no acepta más de 24 horas. */
export const DURACION_TOKEN_SEGUNDOS = 600;

export interface UsuarioDelChat {
  id: string;
  nombre?: string | null;
  email?: string | null;
  telefono?: string | null;
}

const base64url = (valor: unknown) => Buffer.from(JSON.stringify(valor)).toString('base64url');

export function firmarTokenDelChat(o: {
  widget: MeteorChatWidget;
  /** El token público de ese widget: va en `aud`. */
  token: string;
  secreto: string;
  usuario: UsuarioDelChat;
  /** Segundos Unix. */
  ahora: number;
}): string {
  const telefono = toE164(o.usuario.telefono ?? null);
  const datos: Record<string, string | number> = {
    sub: String(o.usuario.id),
    aud: o.token,
    iat: o.ahora,
    exp: o.ahora + DURACION_TOKEN_SEGUNDOS,
    role: o.widget === 'comercios' ? 'comercio' : 'comprador',
  };
  // Lo que no hay no se manda: un campo vacío confunde más que uno ausente.
  if (o.usuario.nombre?.trim()) datos.name = o.usuario.nombre.trim();
  if (o.usuario.email?.trim()) datos.email = o.usuario.email.trim();
  if (telefono) datos.phone = telefono;

  const cabecera = base64url({ alg: 'HS256', typ: 'JWT' });
  const cuerpo = base64url(datos);
  const firma = createHmac('sha256', o.secreto).update(`${cabecera}.${cuerpo}`).digest('base64url');
  return `${cabecera}.${cuerpo}.${firma}`;
}
