'use client';

import { useCallback, useState } from 'react';
import { storeProfileService } from '../services/store-profile.service';
import {
  EMPTY_OWN_DELIVERY,
  ownDeliveryFrom,
  ownDeliveryPayload,
  type StoreOwnDeliveryValues,
} from '@/features/stores/components/StoreOwnDeliveryFields';
import { deliveryCityOf } from '@/lib/delivery/own-delivery';

/** El domiciliario propio del comercio: cargar, editar y guardar. */
export function useStoreDelivery(storeId: string | null) {
  const [values, setValues] = useState<StoreOwnDeliveryValues>(EMPTY_OWN_DELIVERY);
  const [deliveryCity, setDeliveryCity] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cargar = (store: Record<string, unknown>) => {
    setValues(ownDeliveryFrom(store));
    setDeliveryCity(deliveryCityOf(store as Parameters<typeof deliveryCityOf>[0]));
  };

  const fetchDelivery = useCallback(async () => {
    if (!storeId) return;
    try {
      setLoading(true);
      setError(null);
      cargar((await storeProfileService.getStore(storeId)) as unknown as Record<string, unknown>);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Error cargando los domicilios');
    } finally {
      setLoading(false);
    }
  }, [storeId]);

  const saveDelivery = useCallback(async () => {
    if (!storeId) return;
    try {
      setSaving(true);
      setError(null);
      await storeProfileService.updateStore(storeId, ownDeliveryPayload(values));
      // La respuesta del PUT no trae la plaza: se vuelve a leer para tener la ciudad.
      cargar((await storeProfileService.getStore(storeId)) as unknown as Record<string, unknown>);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Error guardando los domicilios');
      throw e;
    } finally {
      setSaving(false);
    }
  }, [storeId, values]);

  return { values, setValues, deliveryCity, loading, saving, error, fetchDelivery, saveDelivery };
}
