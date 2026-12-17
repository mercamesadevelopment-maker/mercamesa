-- El tiempo estimado del domicilio.
--
-- Pibox lo da al cotizar (`/bookings/eta`, en milisegundos), no al crear la
-- reserva. Se cotiza justo antes de pedir el mensajero y se guarda acá, en
-- minutos. `picked_up_at` es cuándo el conductor recogió el paquete: con los
-- dos sale la hora aproximada de llegada.
alter table public.pibox_bookings
  add column estimated_trip_minutes integer check (estimated_trip_minutes is null or estimated_trip_minutes > 0),
  add column picked_up_at timestamptz;

comment on column public.pibox_bookings.estimated_trip_minutes is
  'Recorrido estimado por Pibox al pedir el mensajero (cotización /bookings/eta), en minutos. Aproximado.';
comment on column public.pibox_bookings.picked_up_at is
  'La primera vez que la reserva pasó a «con el paquete» (estado 6 o 7).';
