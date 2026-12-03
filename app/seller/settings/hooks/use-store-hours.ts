'use client';

import { useCallback, useState } from 'react';
import { storeHoursService } from '../services/store-hours.service';
import {
  createDefaultBusinessHours,
  type BusinessHours,
  type HolidayHours,
} from '@/components/ui/business-hours/business-hours-editor';

export function useStoreHours(storeId: string | null) {
  const [businessHours, setBusinessHours] = useState<BusinessHours>(createDefaultBusinessHours());
  // null: los festivos atiende como el día de la semana.
  const [holidayHours, setHolidayHours] = useState<HolidayHours>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchHours = useCallback(async () => {
    if (!storeId) return;
    try {
      setLoading(true);
      setError(null);
      const store = await storeHoursService.getStore(storeId);
      setBusinessHours(
        Array.isArray(store.business_hours) && store.business_hours.length === 7
          ? store.business_hours
          : createDefaultBusinessHours()
      );
      setHolidayHours(store.holiday_hours ?? null);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Error cargando el horario');
    } finally {
      setLoading(false);
    }
  }, [storeId]);

  const saveHours = useCallback(async () => {
    if (!storeId) return;
    try {
      setSaving(true);
      setError(null);
      const result = await storeHoursService.updateHours(storeId, businessHours, holidayHours);
      setBusinessHours(result.business_hours);
      setHolidayHours(result.holiday_hours ?? null);
      return result;
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Error guardando el horario');
      throw e;
    } finally {
      setSaving(false);
    }
  }, [storeId, businessHours, holidayHours]);

  return { businessHours, setBusinessHours, holidayHours, setHolidayHours, loading, saving, error, fetchHours, saveHours };
}
