-- Horario de festivos de una tienda: uno solo para todos los festivos de
-- Colombia, que la aplicación calcula (lib/stores/colombian-holidays.ts).
--
-- null: igual que el día de la semana (como funcionaba antes).
-- {"is_closed": true,  "open_time": null,    "close_time": null}:    cerrado.
-- {"is_closed": false, "open_time": "09:00", "close_time": "14:00"}: horario especial.
alter table public.stores add column holiday_hours jsonb;

comment on column public.stores.holiday_hours is
  'Horario de los festivos de Colombia: null = igual que el día de la semana; si no, {is_closed, open_time, close_time}. Lo valida isValidHolidayHours (lib/stores/business-hours.ts).';

alter table public.stores add constraint stores_holiday_hours_objeto
  check (holiday_hours is null or jsonb_typeof(holiday_hours) = 'object');
