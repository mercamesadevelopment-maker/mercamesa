'use client';

import { useCallback, useState } from 'react';
import type { ResumenBeneficiarios } from '../types/payouts';

async function handle<T>(res: Response): Promise<T> {
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? 'Request failed');
  return json as T;
}

/**
 * La inscripción de llaves Bre-B en BBVA. El archivo se descarga desde el blob,
 * como el de las liquidaciones (`use-payouts.ts`): la ruta comprueba el permiso y
 * no hay URL que se pueda reenviar.
 */
export function useBankBeneficiaries() {
  const [resumen, setResumen] = useState<ResumenBeneficiarios | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const { data } = await handle<{ data: ResumenBeneficiarios }>(await fetch('/api/admin/bank-beneficiaries'));
      setResumen(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Error cargando los beneficiarios');
    } finally {
      setLoading(false);
    }
  }, []);

  const descargar = useCallback(async (id: string, fileName: string) => {
    const res = await fetch(`/api/admin/bank-beneficiaries/files/${id}`);
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      throw new Error(json.error ?? 'No se pudo descargar el archivo');
    }
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  const generar = useCallback(async () => {
    const r = await handle<{ id: string; fileName: string; altas: number; bajas: number }>(
      await fetch('/api/admin/bank-beneficiaries/files', { method: 'POST' })
    );
    await descargar(r.id, r.fileName);
    await cargar();
    return r;
  }, [cargar, descargar]);

  const confirmar = useCallback(
    async (id: string, result: 'inscrito' | 'rechazado') => {
      await handle(
        await fetch(`/api/admin/bank-beneficiaries/files/${id}/confirm`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ result }),
        })
      );
      await cargar();
    },
    [cargar]
  );

  return { resumen, loading, error, cargar, generar, confirmar, descargar };
}
