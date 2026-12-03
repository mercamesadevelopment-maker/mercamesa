import type { BusinessHours, HolidayHours } from '@/components/ui/business-hours/business-hours-editor';

async function handle<T>(res: Response): Promise<T> {
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? 'Request failed');
  return json.data as T;
}

interface StoreHoursData {
  business_hours: BusinessHours | null;
  holiday_hours?: HolidayHours;
}

export const storeHoursService = {
  async getStore(storeId: string): Promise<StoreHoursData> {
    return handle(await fetch(`/api/stores/${storeId}`));
  },

  async updateHours(
    storeId: string,
    businessHours: BusinessHours,
    holidayHours: HolidayHours
  ): Promise<{ business_hours: BusinessHours; holiday_hours: HolidayHours }> {
    return handle(
      await fetch(`/api/stores/${storeId}/hours`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ business_hours: businessHours, holiday_hours: holidayHours }),
      })
    );
  },
};
