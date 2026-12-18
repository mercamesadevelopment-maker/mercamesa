import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * Quién escribe, cuando la conversación viene del chat de Carolina dentro de
 * MercaMesa (`lib/meteor-chat/token.ts`).
 *
 * Ahí MercaMesa firmó al usuario de la sesión y Meteor lo comprobó: en cada
 * llamada al MCP manda su id en `X-Meteor-Verified-User`. Las pone Meteor, no
 * Carolina, y solo se creen después de validar el token del MCP
 * (`app/api/mcp/route.ts`). Con ese id el usuario cuenta como verificado y no
 * se usa el teléfono que mande Carolina (`lib/mcp/buyer.ts`). Sin la cabecera,
 * todo sigue como por WhatsApp.
 */

export interface RequestIdentity {
  verifiedUserId: string | null;
  /** `X-Meteor-Contact-Phone`: el teléfono firmado, solo informativo. */
  contactPhone: string | null;
}

const almacen = new AsyncLocalStorage<RequestIdentity>();

/** Lee las cabeceras de Meteor. Un id vacío o de más de 200 caracteres no cuenta. */
export function identityFromHeaders(headers: Headers): RequestIdentity {
  const id = headers.get('x-meteor-verified-user')?.trim() ?? '';
  const phone = headers.get('x-meteor-contact-phone')?.trim() ?? '';
  return {
    verifiedUserId: id && id.length <= 200 ? id : null,
    contactPhone: phone || null,
  };
}

export function runWithRequestIdentity<T>(identity: RequestIdentity, fn: () => T): T {
  return almacen.run(identity, fn);
}

/** El id verificado de la petición en curso, o `null` (WhatsApp, o fuera de una petición). */
export function verifiedUserId(): string | null {
  return almacen.getStore()?.verifiedUserId ?? null;
}
