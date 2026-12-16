export interface PhoneVerificationCode {
  code: string;
  expiresAt: string;
  whatsappUrl: string;
}

/** Pide el código que el usuario le manda a Carolina por WhatsApp. */
export async function requestPhoneVerificationCode(): Promise<PhoneVerificationCode> {
  const res = await fetch('/api/profile/phone-verification', { method: 'POST' });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? 'No pudimos generar el código.');
  return json as PhoneVerificationCode;
}

/** Si el teléfono del perfil ya quedó verificado (`phone_verified_at` de `GET /api/profile`). */
export async function isPhoneVerified(): Promise<boolean> {
  const res = await fetch('/api/profile');
  if (!res.ok) throw new Error('No pudimos leer el perfil.');
  const json = await res.json();
  return !!json.data?.phone_verified_at;
}
