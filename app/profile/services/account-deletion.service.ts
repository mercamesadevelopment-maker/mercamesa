const BASE = '/api/profile/account-deletion';

export interface AccountDeletionStatus {
  balance: number;
  block: { code: string; message: string } | null;
}

export type AccountDeletionResult = { kind: 'deleted' } | { kind: 'requested'; balance: number } | { kind: 'en_curso' };

/** Un error del servidor con la espera que pidió, si la hay (para «Reenviar en Ns»). */
export class AccountDeletionError extends Error {
  constructor(message: string, readonly retryAfterSeconds?: number) {
    super(message);
  }
}

async function handle<T>(res: Response): Promise<T> {
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new AccountDeletionError(json.error ?? 'No pudimos completar la solicitud.', json.retryAfterSeconds);
  return json.data as T;
}

export const accountDeletionService = {
  async status(): Promise<AccountDeletionStatus> {
    return handle(await fetch(BASE));
  },

  async requestCode(password: string): Promise<{ cooldownSeconds?: number }> {
    const res = await fetch(`${BASE}/code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new AccountDeletionError(json.error ?? 'No pudimos enviarte el código.', json.retryAfterSeconds);
    return json;
  },

  async confirm(code: string): Promise<AccountDeletionResult> {
    return handle(
      await fetch(BASE, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      })
    );
  },
};
