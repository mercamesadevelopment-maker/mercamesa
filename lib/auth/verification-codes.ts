import crypto from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Códigos de 6 dígitos enviados por correo.
 *
 * La misma lógica —hash sha256, ventana de vencimiento, límite por persona y por
 * IP, intentos, espera para reenviar— estaba copiada en `forgot-password` y en
 * `request-email-change`. Con el cambio de contraseña, el registro y el ingreso
 * de administradores serían cinco copias de las mismas reglas, y basta con que
 * una se quede atrás para que sea la que se pueda forzar.
 *
 * Todos viven en una sola tabla, `verification_codes`, separados por `purpose`.
 * Antes eran cinco tablas con la misma forma. Lo único que cambia entre
 * propósitos es si el código se le atribuye a un usuario o a un correo (en el
 * registro todavía no hay usuario, que es justamente el punto).
 */

export const CODES_TABLE = 'verification_codes';

export type CodePurpose =
  | 'admin_login'
  | 'password_change'
  | 'email_change'
  | 'password_reset'
  | 'signup_email'
  /** El usuario lo manda por WhatsApp a Carolina (Meteor); ver `lib/phone/verification.ts`. */
  | 'phone_verification'
  /** Confirmar que es la persona quien elimina su cuenta (`app/api/profile/account-deletion`). */
  | 'account_deletion';

export type CodeKey = { column: 'user_id' | 'email' | 'phone'; value: string };

export const CODE_EXPIRES_MINUTES = 10;
export const RESEND_COOLDOWN_SECONDS = 30;
const MAX_CODES_PER_KEY = 3;
const KEY_WINDOW_MINUTES = 15;
const MAX_REQUESTS_PER_IP = 10;
const IP_WINDOW_MINUTES = 60;
/** Cuánto rato después de reclamar un código se sigue tratando como el mismo
 *  envío. Cubre un doble clic y los reintentos de red, no un código reusado. */
const CLAIM_DUPLICATE_WINDOW_SECONDS = 60;

/** El mismo mensaje para todo lo que falle al verificar: un código equivocado,
 *  uno vencido y uno de otra persona no deben distinguirse desde afuera. */
export const GENERIC_CODE_ERROR = 'Código inválido o expirado';

export function hashCode(code: string): string {
  return crypto.createHash('sha256').update(code).digest('hex');
}

/** `randomInt` y no `Math.random()`: esto protege una cuenta. */
export function generateCode(): string {
  return crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
}

export function getClientIp(request: Request): string | null {
  const forwardedFor = request.headers.get('x-forwarded-for');
  if (forwardedFor) return forwardedFor.split(',')[0].trim();
  return request.headers.get('x-real-ip');
}

/** Lo que devuelve un límite alcanzado. `null` significa "adelante". */
export type CodeRateLimit = {
  status: number;
  error: string;
  retryAfterSeconds?: number;
};

/**
 * Tres frenos distintos, en orden de lo más específico a lo más general:
 * reenviar demasiado pronto, pedir demasiados para una misma cuenta, y pedir
 * demasiados desde una misma IP (que es lo que frena el barrido de correos).
 */
export async function checkCodeRateLimit({
  service,
  purpose,
  key,
  ip,
}: {
  service: SupabaseClient<any>;
  purpose: CodePurpose;
  key: CodeKey;
  ip: string | null;
}): Promise<CodeRateLimit | null> {
  const now = Date.now();

  const { data: ultimo } = await service
    .from(CODES_TABLE)
    .select('created_at')
    .eq('purpose', purpose)
    .eq(key.column, key.value)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (ultimo) {
    const transcurrido = (now - new Date(ultimo.created_at).getTime()) / 1000;
    if (transcurrido < RESEND_COOLDOWN_SECONDS) {
      return {
        status: 429,
        error: 'Espera unos segundos antes de pedir otro código.',
        retryAfterSeconds: Math.ceil(RESEND_COOLDOWN_SECONDS - transcurrido),
      };
    }
  }

  const { count: porClave } = await service
    .from(CODES_TABLE)
    .select('id', { count: 'exact', head: true })
    .eq('purpose', purpose)
    .eq(key.column, key.value)
    .gte('created_at', new Date(now - KEY_WINDOW_MINUTES * 60_000).toISOString());

  if ((porClave ?? 0) >= MAX_CODES_PER_KEY) {
    return {
      status: 429,
      error: 'Pediste demasiados códigos. Intenta de nuevo en unos minutos.',
    };
  }

  if (ip) {
    const { count: porIp } = await service
      .from(CODES_TABLE)
      .select('id', { count: 'exact', head: true })
      .eq('purpose', purpose)
      .eq('request_ip', ip)
      .gte('created_at', new Date(now - IP_WINDOW_MINUTES * 60_000).toISOString());

    if ((porIp ?? 0) >= MAX_REQUESTS_PER_IP) {
      return {
        status: 429,
        error: 'Demasiadas solicitudes. Intenta de nuevo más tarde.',
      };
    }
  }

  return null;
}

/**
 * Genera el código, invalida los pendientes anteriores y guarda solo su hash.
 * Devuelve el código en claro para enviarlo por correo — es la única vez que
 * existe legible, y no se registra en ningún log.
 */
export async function issueCode({
  service,
  purpose,
  key,
  ip,
  extra,
}: {
  service: SupabaseClient<any>;
  purpose: CodePurpose;
  key: CodeKey;
  ip: string | null;
  /** Columnas propias del propósito, p. ej. el `email` junto al `user_id`. */
  extra?: Record<string, unknown>;
}): Promise<string> {
  // Si quedara vivo el código anterior, pedir uno nuevo no invalidaría el que
  // ya se hubiera filtrado.
  await service
    .from(CODES_TABLE)
    .update({ consumed_at: new Date().toISOString() })
    .eq('purpose', purpose)
    .eq(key.column, key.value)
    .is('consumed_at', null);

  const code = generateCode();

  const { error } = await service.from(CODES_TABLE).insert({
    purpose,
    [key.column]: key.value,
    ...extra,
    code_hash: hashCode(code),
    expires_at: new Date(Date.now() + CODE_EXPIRES_MINUTES * 60_000).toISOString(),
    request_ip: ip,
  });

  if (error) throw new Error(error.message);

  return code;
}

/**
 * Deja constancia de una solicitud que NO emitió código, para que cuente en los
 * límites igual que una que sí.
 *
 * Los límites de `checkCodeRateLimit` cuentan filas de la tabla, y hasta ahora
 * solo se escribía una al emitir. Un camino que respondía sin emitir —el correo
 * que ya tiene cuenta, el documento que ya está registrado— quedaba por fuera de
 * la espera, del tope por persona y del tope por IP: se podía repetir sin fin,
 * mandándole correos al dueño o probando documentos uno tras otro.
 *
 * La fila nace consumida y vencida, con el hash de algo que no es un código de
 * seis dígitos: `claimCode` no la puede tomar ni confundir con un doble clic, y
 * no invalida el código que la persona pueda tener pendiente.
 */
export async function recordRequestWithoutCode({
  service,
  purpose,
  key,
  ip,
}: {
  service: SupabaseClient<any>;
  purpose: CodePurpose;
  key: CodeKey;
  ip: string | null;
}): Promise<void> {
  const ahora = new Date().toISOString();
  const { error } = await service.from(CODES_TABLE).insert({
    purpose,
    [key.column]: key.value,
    code_hash: hashCode(crypto.randomBytes(32).toString('hex')),
    consumed_at: ahora,
    expires_at: ahora,
    request_ip: ip,
  });

  // No cambia la respuesta: si esta rama fallara distinto que la que emite, el
  // estado de la respuesta delataría qué pasó.
  if (error) console.error(`[auth] ${purpose}: no se registró la solicitud sin código`, error);
}

/** Cuántas veces se reintenta cobrar cuando otra petición cobró primero. Solo
 *  acota el trabajo: el tope real lo pone `max_attempts`. */
const MAX_CHARGE_RETRIES = 10;

/**
 * Cobra un intento del código. Solo quien lo cobra puede comparar.
 *
 * Antes se leía `attempts`, se comparaba el código y, si fallaba, se escribía
 * `attempts + 1`. Entre la lectura y la escritura, cualquier cantidad de
 * peticiones simultáneas leía el mismo valor y comparaba su propio código: 30
 * intentos a la vez contaban como 2 o 3. Con seis dígitos, eso convierte el tope
 * de 5 en ninguno, y en recuperar contraseña es tomar la cuenta.
 *
 * Por eso el intento se cobra ANTES de comparar, y el cobro es condicional:
 * `UPDATE ... SET attempts = n + 1 WHERE attempts = n`. Si otra petición cobró
 * primero, el `WHERE` no casa y aquí se relee y se reintenta. Cada comparación
 * queda precedida de un incremento propio, así que el total de comparaciones no
 * pasa de `max_attempts` haya la concurrencia que haya. Un código correcto
 * también gasta su intento; es el precio de no saber, antes de cobrar, si lo es.
 */
export async function chargeAttempt({
  service,
  row,
}: {
  service: SupabaseClient<any>;
  row: { id: string; attempts: number; max_attempts: number };
}): Promise<boolean> {
  let attempts = row.attempts;

  for (let i = 0; i < MAX_CHARGE_RETRIES; i++) {
    if (attempts >= row.max_attempts) return false;

    const { data: cobrado } = await service
      .from(CODES_TABLE)
      .update({ attempts: attempts + 1 })
      .eq('id', row.id)
      .eq('attempts', attempts)
      .is('consumed_at', null)
      .select('id')
      .maybeSingle();

    if (cobrado) return true;

    const { data: actual } = await service
      .from(CODES_TABLE)
      .select('attempts, consumed_at')
      .eq('id', row.id)
      .maybeSingle();

    if (!actual || actual.consumed_at) return false;
    attempts = actual.attempts;
  }

  // Se agotaron los reintentos: falla cerrado.
  return false;
}

type ConsumeResult =
  | { ok: true; row: { id: string; [k: string]: any } }
  | { ok: false };

/**
 * Comprueba el código contra el más reciente que siga vivo. **No** lo marca como
 * usado: eso se hace con `markCodeConsumed` cuando la operación de verdad haya
 * salido bien, para que un fallo posterior no deje a la persona sin código y sin
 * resultado.
 *
 * Por eso mismo NO protege de dos peticiones simultáneas: las dos verifican
 * bien y las dos siguen. Para lo nuevo usar `claimCode`, que verifica y reclama
 * en un paso y conserva la misma propiedad vía `releaseCode`.
 */
export async function consumeCode({
  service,
  purpose,
  key,
  code,
}: {
  service: SupabaseClient<any>;
  purpose: CodePurpose;
  key: CodeKey;
  code: string;
}): Promise<ConsumeResult> {
  const { data: row } = await service
    .from(CODES_TABLE)
    .select('*')
    .eq('purpose', purpose)
    .eq(key.column, key.value)
    .is('consumed_at', null)
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!row) return { ok: false };

  // El intento se cobra antes de comparar: es lo que impide probar el millón de
  // combinaciones de seis dígitos, también con peticiones simultáneas.
  if (!(await chargeAttempt({ service, row }))) return { ok: false };

  if (hashCode(code) !== row.code_hash) return { ok: false };

  return { ok: true, row };
}

export type ClaimResult =
  | { ok: true; row: { id: string; [k: string]: any } }
  | { ok: false }
  /** El código era el correcto, pero otra petición ya se lo llevó. */
  | { ok: 'duplicado' };

/**
 * Verifica el código Y lo reclama, en un solo paso.
 *
 * `consumeCode` solo verifica: marcarlo se deja para el final de la operación,
 * para que un fallo posterior no queme el código. El efecto secundario es que
 * dos peticiones a la vez —un doble clic en el botón— pasan LAS DOS la
 * verificación y siguen las dos adelante. En el registro eso terminaba con la
 * segunda chocando contra `signUp` y diciéndole a la persona que ya hay una
 * cuenta con ese correo: la que acababa de crear.
 *
 * El reclamo es un solo `UPDATE ... WHERE id = :id AND consumed_at IS NULL`, y
 * es eso lo que serializa: Postgres bloquea la fila, así que exactamente una
 * petición se la lleva y el resto recibe cero filas.
 *
 * Quien reclama se compromete a llamar a `releaseCode` si la operación falla
 * después, o el código quedaría quemado sin haber servido para nada — que es
 * justo lo que `consumeCode` evitaba.
 */
export async function claimCode({
  service,
  purpose,
  key,
  code,
}: {
  service: SupabaseClient<any>;
  purpose: CodePurpose;
  key: CodeKey;
  code: string;
}): Promise<ClaimResult> {
  const { data: row } = await service
    .from(CODES_TABLE)
    .select('*')
    .eq('purpose', purpose)
    .eq(key.column, key.value)
    .is('consumed_at', null)
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  // Si no se puede cobrar el intento no se compara, pero tampoco se responde
  // todavía: puede ser la segunda mitad de un doble clic cuyo gemelo ya reclamó
  // el código, y eso lo resuelve la búsqueda de abajo.
  if (row && (await chargeAttempt({ service, row }))) {
    // Ojo: con un código equivocado NO se reclama nada, o dejaría inservible al
    // bueno. El intento ya quedó cobrado.
    if (hashCode(code) !== row.code_hash) return { ok: false };

    const { data: reclamada } = await service
      .from(CODES_TABLE)
      .update({ consumed_at: new Date().toISOString() })
      .eq('id', row.id)
      .is('consumed_at', null)
      .select()
      .maybeSingle();

    if (reclamada) return { ok: true, row: reclamada };
  }

  /**
   * No se pudo reclamar. Puede ser un código equivocado o vencido, o puede ser
   * la segunda mitad de un doble clic: la fila correcta existe, el hash coincide
   * y la reclamó otra petición hace un instante. Distinguirlo es lo que permite
   * responder lo mismo que respondió la primera en vez de un error falso.
   *
   * La ventana es corta a propósito: pasado ese rato ya no es un doble clic
   * sino alguien reusando un código quemado.
   */
  const { data: reciente } = await service
    .from(CODES_TABLE)
    .select('*')
    .eq('purpose', purpose)
    .eq(key.column, key.value)
    .eq('code_hash', hashCode(code))
    .not('consumed_at', 'is', null)
    .gte('consumed_at', new Date(Date.now() - CLAIM_DUPLICATE_WINDOW_SECONDS * 1000).toISOString())
    .order('consumed_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (reciente) return { ok: 'duplicado' };

  return { ok: false };
}

/**
 * Suelta un código reclamado, para que la persona pueda reintentar con el mismo.
 * Se llama en los caminos de fallo posteriores a `claimCode`.
 */
export async function releaseCode({
  service,
  id,
}: {
  service: SupabaseClient<any>;
  id: string;
}): Promise<void> {
  await service.from(CODES_TABLE).update({ consumed_at: null }).eq('id', id);
}

export async function markCodeConsumed({
  service,
  id,
}: {
  service: SupabaseClient<any>;
  id: string;
}): Promise<void> {
  await service
    .from(CODES_TABLE)
    .update({ consumed_at: new Date().toISOString() })
    .eq('id', id);
}
