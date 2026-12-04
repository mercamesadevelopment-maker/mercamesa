'use client';

import { useCallback, useState } from 'react';
import { storeProfileService } from '../services/store-profile.service';
import {
  EMPTY_STORE_MINIMUM,
  storeMinimumFrom,
  storeMinimumPayload,
  type StoreMinimumValues,
} from '@/features/stores/components/StoreMinimumOrderFields';

/** El pedido mínimo del comercio: cargar, editar y guardar. */
export function useStoreMinimum(storeId: string | null) {
  const [values, setValues] = useState<StoreMinimumValues>(EMPTY_STORE_MINIMUM);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchMinimum = useCallback(async () => {
    if (!storeId) return;
    try {
      setLoading(true);
      setError(null);
      setValues(storeMinimumFrom((await storeProfileService.getStore(storeId)) as unknown as Record<string, unknown>));
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Error cargando el pedido mínimo');
    } finally {
      setLoading(false);
    }
  }, [storeId]);

  const saveMinimum = useCallback(async () => {
    if (!storeId) return;
    try {
      setSaving(true);
      setError(null);
      const store = await storeProfileService.updateStore(storeId, storeMinimumPayload(values));
      setValues(storeMinimumFrom(store as unknown as Record<string, unknown>));
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Error guardando el pedido mínimo');
      throw e;
    } finally {
      setSaving(false);
    }
  }, [storeId, values]);

  return { values, setValues, loading, saving, error, fetchMinimum, saveMinimum };
}
