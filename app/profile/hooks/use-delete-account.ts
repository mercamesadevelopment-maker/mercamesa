'use client';

import { useCallback, useState } from 'react';
import { useResendCooldown } from '@/features/auth/hooks/use-resend-cooldown';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import {
  AccountDeletionError,
  accountDeletionService,
  type AccountDeletionResult,
  type AccountDeletionStatus,
} from '../services/account-deletion.service';

/** Los pasos de «Eliminar mi cuenta»: estado, contraseña → código, y confirmación. */
export function useDeleteAccount() {
  const [status, setStatus] = useState<AccountDeletionStatus | null>(null);
  const [result, setResult] = useState<AccountDeletionResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { cooldownSeconds, startCooldown } = useResendCooldown();

  const run = useCallback(
    async <T,>(fn: () => Promise<T>, fallback: string): Promise<T | null> => {
      setLoading(true);
      setError(null);
      try {
        return await fn();
      } catch (e) {
        setError(e instanceof Error ? e.message : fallback);
        if (e instanceof AccountDeletionError && e.retryAfterSeconds) startCooldown(e.retryAfterSeconds);
        return null;
      } finally {
        setLoading(false);
      }
    },
    [startCooldown]
  );

  const loadStatus = useCallback(async () => {
    const data = await run(() => accountDeletionService.status(), 'No pudimos revisar tu cuenta.');
    if (data) setStatus(data);
  }, [run]);

  const requestCode = useCallback(
    async (password: string) => {
      const data = await run(() => accountDeletionService.requestCode(password), 'No pudimos enviarte el código.');
      if (data) startCooldown(data.cooldownSeconds ?? 0);
      return !!data;
    },
    [run, startCooldown]
  );

  const confirm = useCallback(
    async (code: string) => {
      const data = await run(() => accountDeletionService.confirm(code), 'No pudimos eliminar tu cuenta.');
      if (data) setResult(data);
      return !!data;
    },
    [run]
  );

  /** Al terminar: cierra la sesión de este navegador y vuelve al inicio, sin nada en memoria. */
  const leave = useCallback(async () => {
    await createSupabaseBrowserClient().auth.signOut({ scope: 'local' });
    window.location.href = '/';
  }, []);

  const reset = useCallback(() => {
    setError(null);
    setResult(null);
  }, []);

  return { status, result, loading, error, cooldownSeconds, loadStatus, requestCode, confirm, leave, reset };
}
