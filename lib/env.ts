import { parseMetaPixelId } from '@/lib/analytics/meta-pixel';
// lib/env.ts
export function getPublicSupabaseUrl(): string {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL');
  return url;
}

export function getPublicSupabaseAnonKey(): string {
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!key) throw new Error('Missing NEXT_PUBLIC_SUPABASE_ANON_KEY');
  return key;
}

export function getServiceRoleKey(): string {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error('Missing SUPABASE_SERVICE_ROLE_KEY');
  return key;
}

export function getResendApiKey(): string {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error('Missing RESEND_API_KEY');
  return key;
}

export function getResendFromEmail(): string {
  const email = process.env.RESEND_FROM_EMAIL;
  if (!email) throw new Error('Missing RESEND_FROM_EMAIL');
  return email;
}
/**
 * El token con el que Meteor llama al MCP (`/api/mcp`), uno distinto por
 * entorno. Sin él el MCP no responde: `null` en vez de lanzar, para que la ruta
 * conteste 503 y no un error.
 */
export function getMeteorMcpToken(): string | null {
  return process.env.METEOR_MCP_TOKEN || null;
}

/**
 * El píxel de Meta (Facebook e Instagram). Solo se configura en Production de
 * Vercel: sin la variable, staging y local no le mandan visitas falsas a Meta.
 * Se lee con el nombre completo para que Next.js la incluya en el navegador.
 */
export function getMetaPixelId(): string | null {
  return parseMetaPixelId(process.env.NEXT_PUBLIC_META_PIXEL_ID);
}

export type MeteorChatWidget = 'compradores' | 'comercios';

/**
 * El token público del chat de Carolina (`wgt_live_…`): va en la página, no es
 * secreto. Se lee con el nombre completo para que Next.js lo lleve al navegador.
 * Sin la variable no se carga el chat (`features/meteor-chat`).
 */
export function getMeteorChatPublicToken(widget: MeteorChatWidget): string | null {
  const token =
    widget === 'comercios'
      ? process.env.NEXT_PUBLIC_MET_CHAT_TOKEN_COMERCIOS
      : process.env.NEXT_PUBLIC_MET_CHAT_TOKEN_COMPRADORES;
  return token || null;
}

/**
 * Token público y secreto de un chat de Carolina, para firmar al usuario
 * (`lib/meteor-chat/token.ts`). Solo en el servidor: el secreto nunca va al
 * navegador. `null` si falta alguno, y la ruta responde 503.
 */
export function getMeteorChatWidget(widget: MeteorChatWidget): { token: string; secreto: string } | null {
  const token = getMeteorChatPublicToken(widget);
  const secreto =
    widget === 'comercios' ? process.env.MET_CHAT_SECRETO_COMERCIOS : process.env.MET_CHAT_SECRETO_COMPRADORES;
  return token && secreto ? { token, secreto } : null;
}

/**
 * Los números de WhatsApp de Meteor, a los que el usuario manda el código que
 * verifica su teléfono. Son dos líneas: la de compradores y la de tenderos. Sin
 * la que le toca no se puede verificar: `null`, y la ruta responde 503.
 */
export function getMeteorWhatsappNumber(line: 'compradores' | 'tenderos'): string | null {
  const numero = line === 'tenderos' ? process.env.METEOR_WHATSAPP_SELLERS_NUMBER : process.env.METEOR_WHATSAPP_BUYERS_NUMBER;
  return numero || null;
}

/**
 * Los dominios desde los que el MCP acepta fotos del chat (`registrar_caso`,
 * `agregar_a_caso`): los del almacenamiento de medios de Meteor, separados por
 * coma (`media.meteor.example,cdn.meteor.example`). Sin la variable no se acepta
 * ninguna foto por URL: el servidor no descarga de cualquier sitio.
 */
export function getMeteorMediaHosts(): string[] {
  return (process.env.METEOR_MEDIA_HOSTS ?? '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
}

export type DeploymentEnv = 'produccion' | 'staging' | 'local';

/**
 * En qué entorno corre esta copia de la app, según Vercel: `production` es
 * producción y cualquier vista previa (`development` y los PR) es staging, que
 * es a donde apuntan sus variables. Fuera de Vercel, local.
 */
export function getDeploymentEnv(): DeploymentEnv {
  const env = process.env.VERCEL_ENV;
  if (env === 'production') return 'produccion';
  if (env === 'preview') return 'staging';
  return 'local';
}

/**
 * La dirección pública de la app en este entorno, para los enlaces que salen
 * por el chat de Meteor (pagar un pedido, por ejemplo).
 */
export function getPublicAppUrl(): string {
  switch (getDeploymentEnv()) {
    case 'produccion':
      return 'https://www.mercamesa.com';
    case 'staging':
      return 'https://staging.mercamesa.com';
    default:
      return 'http://localhost:3000';
  }
}
