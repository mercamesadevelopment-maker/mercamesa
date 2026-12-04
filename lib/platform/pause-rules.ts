/**
 * Reglas de la pausa de la plataforma. Puras: sin base ni red.
 *
 * Con la plataforma en pausa solo entra el superadmin. Los demás ven `/pausa` y
 * la API les responde 503, salvo las rutas que tienen que seguir funcionando
 * aunque nadie esté usando la app (pagos ya hechos, mensajeros en ruta, tareas
 * programadas).
 */

export const PAUSE_REASONS = ['mejoras', 'fraude', 'ciberataque', 'vacaciones', 'otro'] as const;
export type PauseReason = (typeof PAUSE_REASONS)[number];

/** El único rol que entra con la plataforma en pausa. */
export const PAUSE_ROLE = 'superadmin';

export const PAUSE_PAGE = '/pausa';

/** La etiqueta para el admin y el mensaje sugerido para la gente, por motivo. */
export const PAUSE_REASON_INFO: Record<PauseReason, { label: string; suggestedMessage: string }> = {
  mejoras: {
    label: 'Mejoras',
    suggestedMessage:
      'Estamos haciendo mejoras en MercaMesa para atenderte mejor. Volvemos en un rato.',
  },
  fraude: {
    label: 'Fraude',
    suggestedMessage:
      'Hicimos una pausa temporal para revisar la plataforma. Volvemos tan pronto como sea posible.',
  },
  ciberataque: {
    label: 'Ciberataque',
    suggestedMessage:
      'Hicimos una pausa temporal para proteger tu información. Volvemos tan pronto como sea posible.',
  },
  vacaciones: {
    label: 'Vacaciones',
    suggestedMessage:
      'MercaMesa está de descanso. Pronto volvemos con las plazas y los comercios de siempre.',
  },
  otro: {
    label: 'Otro',
    suggestedMessage: 'MercaMesa está en pausa por unas horas. Volvemos pronto.',
  },
};

export function isPauseReason(value: unknown): value is PauseReason {
  return typeof value === 'string' && (PAUSE_REASONS as readonly string[]).includes(value);
}

/**
 * El título de la pantalla de pausa. Fraude y ciberataque no se nombran al
 * público: decirlo alarma y le da información a quien ataca.
 */
export function pauseTitle(reason: string | null | undefined): string {
  switch (reason) {
    case 'mejoras':
      return 'Estamos mejorando MercaMesa';
    case 'vacaciones':
      return 'MercaMesa está de descanso';
    default:
      return 'Pausa temporal de la plataforma';
  }
}

/** Lo que dicen la API y el ingreso cuando la plataforma está en pausa. */
export function pauseApiMessage(publicMessage: string | null | undefined): string {
  const base = 'MercaMesa está en pausa en este momento.';
  return publicMessage?.trim() ? `${base} ${publicMessage.trim()}` : base;
}

export const PAUSE_MESSAGE_MAX = 400;
export const PAUSE_NOTE_MAX = 1000;

export interface PauseInput {
  reason: PauseReason;
  publicMessage: string;
  expectedBackAt: string | null;
  internalNote: string | null;
}

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string };

/** Valida lo que manda el superadmin al apagar. */
export function parsePauseInput(body: unknown, now: Date = new Date()): ParseResult<PauseInput> {
  const b = (body ?? {}) as Record<string, unknown>;

  if (!isPauseReason(b.reason)) return { ok: false, error: 'Elige el motivo de la pausa.' };

  const publicMessage = typeof b.publicMessage === 'string' ? b.publicMessage.trim() : '';
  if (!publicMessage) return { ok: false, error: 'Escribe el mensaje que verá la gente.' };
  if (publicMessage.length > PAUSE_MESSAGE_MAX) {
    return { ok: false, error: `El mensaje puede tener hasta ${PAUSE_MESSAGE_MAX} caracteres.` };
  }

  let expectedBackAt: string | null = null;
  if (b.expectedBackAt !== undefined && b.expectedBackAt !== null && b.expectedBackAt !== '') {
    const fecha = new Date(String(b.expectedBackAt));
    if (Number.isNaN(fecha.getTime())) return { ok: false, error: 'La fecha de regreso no es válida.' };
    if (fecha.getTime() <= now.getTime()) return { ok: false, error: 'La fecha de regreso tiene que ser futura.' };
    expectedBackAt = fecha.toISOString();
  }

  const internalNote = parseNote(b.internalNote);
  if (internalNote === undefined) {
    return { ok: false, error: `La nota interna puede tener hasta ${PAUSE_NOTE_MAX} caracteres.` };
  }

  return { ok: true, value: { reason: b.reason, publicMessage, expectedBackAt, internalNote } };
}

/** La nota, recortada; `null` si viene vacía y `undefined` si es demasiado larga. */
export function parseNote(value: unknown): string | null | undefined {
  const nota = typeof value === 'string' ? value.trim() : '';
  if (!nota) return null;
  return nota.length > PAUSE_NOTE_MAX ? undefined : nota;
}

/**
 * Rutas de API que siguen funcionando con la plataforma en pausa, para
 * cualquiera.
 *
 * - El ingreso y la salida: el superadmin tiene que poder entrar. El ingreso
 *   rechaza a los demás con el mensaje de la pausa. Registrarse o recuperar la
 *   contraseña no: no hay a dónde entrar.
 * - ZonaPagos: un pago que ya ocurrió se registra.
 * - El webhook de Pibox: un mensajero que ya va en camino sigue reportando.
 * - Las tareas programadas y los avisos de Meteor de pedidos ya pagados.
 * - `/api/platform/status`: lo consulta la pantalla de pausa.
 * - `/api/mcp`: responde la pausa en el formato de MCP (ver la ruta).
 *
 * Un webhook nuevo se agrega aquí.
 */
const API_PREFIXES_DURING_PAUSE = [
  '/api/auth/login',
  '/api/auth/verify-login-code',
  '/api/auth/logout',
  '/api/cron/',
  '/api/zonapagos-callback',
  '/api/zonapagos-token-notify',
  '/api/pibox/webhook',
  '/api/meteor/avisos',
  '/api/platform/status',
  '/api/mcp',
];

export function apiAllowedDuringPause(pathname: string): boolean {
  // Con `/` al final es una carpeta; sin ella, la ruta exacta o lo que cuelga de ella.
  return API_PREFIXES_DURING_PAUSE.some((p) =>
    p.endsWith('/') ? pathname.startsWith(p) : pathname === p || pathname.startsWith(`${p}/`)
  );
}

export function pageAllowedDuringPause(pathname: string): boolean {
  return pathname === PAUSE_PAGE;
}

/** Quién pasa con la plataforma en pausa. */
export function canBypassPause(roleName: string | null | undefined): boolean {
  return roleName === PAUSE_ROLE;
}
