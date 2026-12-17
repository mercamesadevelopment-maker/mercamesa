-- Avisos del pedido para Meteor: qué evento deja cada cambio, que no se repitan,
-- la entrega única del pedido de varias tiendas, quién puede leerlos y la
-- limpieza a los 7 días.
-- Migraciones: 20261104212325_avisos_whatsapp.sql, 20261110195043_avisos_codigos_pibox.sql y
-- la de «domicilio_recogido» con «Entregando» (aviso_recogido_con_entregando).

begin;
\ir _helpers/fixtures.inc
select plan(22);

-- Pedido de una tienda (…300) y pedido de varias tiendas (…310).
insert into public.orders (id, buyer_id, consecutive)
values ('00000000-0000-0000-0000-000000000300', '00000000-0000-0000-0000-000000000001', 999301);
insert into public.orders (id, buyer_id, consecutive, fulfillment)
values ('00000000-0000-0000-0000-000000000310', '00000000-0000-0000-0000-000000000001', 999310, 'consolidated');
insert into public.store_orders (id, order_id, store_id)
values
  ('00000000-0000-0000-0000-000000000301', '00000000-0000-0000-0000-000000000300', '00000000-0000-0000-0000-000000000101'),
  ('00000000-0000-0000-0000-000000000311', '00000000-0000-0000-0000-000000000310', '00000000-0000-0000-0000-000000000101'),
  ('00000000-0000-0000-0000-000000000312', '00000000-0000-0000-0000-000000000310', '00000000-0000-0000-0000-000000000102');

create function pg_temp.avisos(p_order uuid, p_tipo text) returns bigint language sql as $$
  select count(*) from public.whatsapp_events where order_id = p_order and event_type = p_tipo
$$;

-- --- Pago aprobado
update public.orders set payment_status = 'approved' where id = '00000000-0000-0000-0000-000000000300';
select is(pg_temp.avisos('00000000-0000-0000-0000-000000000300', 'pedido_confirmado'), 1::bigint, 'el pago aprobado deja «pedido confirmado»');
update public.orders set payment_status = 'approved' where id = '00000000-0000-0000-0000-000000000300';
select is(pg_temp.avisos('00000000-0000-0000-0000-000000000300', 'pedido_confirmado'), 1::bigint, 'y no se repite');

-- --- Cambios de estado
insert into public.store_order_status_history (store_order_id, status) values
  ('00000000-0000-0000-0000-000000000301', 'confirmed'),
  ('00000000-0000-0000-0000-000000000301', 'packing'),
  ('00000000-0000-0000-0000-000000000301', 'packing');
select is(pg_temp.avisos('00000000-0000-0000-0000-000000000300', 'parte_estado'), 1::bigint,
  '«empacando» deja un aviso, una sola vez; «confirmado» no (lo cubre el pago)');

insert into public.store_order_status_history (store_order_id, status, is_reversal)
values ('00000000-0000-0000-0000-000000000301', 'at_collection', true);
select is(pg_temp.avisos('00000000-0000-0000-0000-000000000300', 'parte_estado'), 1::bigint,
  'una corrección manual no avisa');

-- --- Domicilio
insert into public.pibox_bookings (store_order_id, booking_id) values ('00000000-0000-0000-0000-000000000301', 'reserva-aviso');
select is(pg_temp.avisos('00000000-0000-0000-0000-000000000300', 'domicilio_en_camino'), 0::bigint, 'sin enlace de seguimiento no avisa');
update public.pibox_bookings set tracking_link = 'https://seguimiento/1' where booking_id = 'reserva-aviso';
select is(pg_temp.avisos('00000000-0000-0000-0000-000000000300', 'domicilio_en_camino'), 1::bigint, 'con el enlace, sí');
update public.pibox_bookings set tracking_link = 'https://seguimiento/2' where booking_id = 'reserva-aviso';
select is(pg_temp.avisos('00000000-0000-0000-0000-000000000300', 'domicilio_en_camino'), 1::bigint, 'un enlace nuevo no lo repite');

-- --- Código de recogida (la reserva de arriba aún no tiene)
select is(pg_temp.avisos('00000000-0000-0000-0000-000000000300', 'codigo_recogida'), 0::bigint, 'sin código de recogida no avisa');
update public.pibox_bookings set pickup_validation_code = '4821' where booking_id = 'reserva-aviso';
select results_eq(
  $$ select store_order_id from public.whatsapp_events
     where order_id = '00000000-0000-0000-0000-000000000300' and event_type = 'codigo_recogida' $$,
  $$ values ('00000000-0000-0000-0000-000000000301'::uuid) $$,
  'con el código, avisa una vez, con la parte de la reserva');
update public.pibox_bookings set pickup_validation_code = '9999' where booking_id = 'reserva-aviso';
select is(pg_temp.avisos('00000000-0000-0000-0000-000000000300', 'codigo_recogida'), 1::bigint, 'si el webhook lo repite o lo cambia, no se repite');

-- --- El mensajero recogió (status_cd 6)
update public.pibox_bookings set status_cd = 5 where booking_id = 'reserva-aviso';
select is(pg_temp.avisos('00000000-0000-0000-0000-000000000300', 'domicilio_recogido'), 0::bigint, '«recogiendo» todavía no');
update public.pibox_bookings set status_cd = 6 where booking_id = 'reserva-aviso';
update public.pibox_bookings set status_cd = 6 where booking_id = 'reserva-aviso';
select is(pg_temp.avisos('00000000-0000-0000-0000-000000000300', 'domicilio_recogido'), 1::bigint, '«a bordo» avisa al comprador, una vez');
update public.pibox_bookings set status_cd = 7 where booking_id = 'reserva-aviso';
select is(pg_temp.avisos('00000000-0000-0000-0000-000000000300', 'domicilio_recogido'), 1::bigint, 'de «a bordo» a «entregando» no se repite');

-- Si el aviso del 6 se pierde y llega directo el 7, el comprador igual recibe su código.
insert into public.orders (id, buyer_id, consecutive)
values ('00000000-0000-0000-0000-000000000320', '00000000-0000-0000-0000-000000000001', 999320);
insert into public.store_orders (id, order_id, store_id)
values ('00000000-0000-0000-0000-000000000321', '00000000-0000-0000-0000-000000000320', '00000000-0000-0000-0000-000000000101');
insert into public.pibox_bookings (store_order_id, booking_id, status_cd) values ('00000000-0000-0000-0000-000000000321', 'reserva-sin-6', 5);
update public.pibox_bookings set status_cd = 7 where booking_id = 'reserva-sin-6';
select is(pg_temp.avisos('00000000-0000-0000-0000-000000000320', 'domicilio_recogido'), 1::bigint, 'sin pasar por el 6, «entregando» avisa');
update public.pibox_bookings set status_cd = 6 where booking_id = 'reserva-sin-6';
select is(pg_temp.avisos('00000000-0000-0000-0000-000000000320', 'domicilio_recogido'), 1::bigint, 'y un 6 atrasado no lo repite');

-- La reserva de un pedido de varias tiendas es del pedido, sin parte.
insert into public.pibox_bookings (order_id, booking_id, pickup_validation_code, status_cd)
values ('00000000-0000-0000-0000-000000000310', 'reserva-bahia', '1357', 6);
select results_eq(
  $$ select event_type, store_order_id from public.whatsapp_events
     where order_id = '00000000-0000-0000-0000-000000000310' and event_type in ('codigo_recogida', 'domicilio_recogido')
     order by event_type $$,
  $$ values ('codigo_recogida'::text, null::uuid), ('domicilio_recogido'::text, null::uuid) $$,
  'varias tiendas: los dos avisos son del pedido completo');
select is(
  (select count(*) from public.whatsapp_events where order_id = '00000000-0000-0000-0000-000000000310' and event_type = 'domicilio_en_camino'),
  0::bigint, 'sin enlace de seguimiento, la reserva nueva no avisa el domicilio');

-- --- Varias tiendas: una sola entrega, cuando termina la última parte
update public.store_orders set status = 'delivered' where id = '00000000-0000-0000-0000-000000000311';
insert into public.store_order_status_history (store_order_id, status) values ('00000000-0000-0000-0000-000000000311', 'delivered');
select is(pg_temp.avisos('00000000-0000-0000-0000-000000000310', 'parte_estado'), 0::bigint,
  'varias tiendas: la primera parte entregada no avisa');
update public.store_orders set status = 'delivered' where id = '00000000-0000-0000-0000-000000000312';
insert into public.store_order_status_history (store_order_id, status) values ('00000000-0000-0000-0000-000000000312', 'delivered');
select results_eq(
  $$ select store_order_id, status_to from public.whatsapp_events
     where order_id = '00000000-0000-0000-0000-000000000310' and event_type = 'parte_estado' $$,
  $$ values (null::uuid, 'delivered'::text) $$,
  'la última sí, una vez y para el pedido completo');

-- --- Solo el servidor
select pg_temp.como('00000000-0000-0000-0000-000000000001');
select throws_ok($$ select * from public.whatsapp_events $$, '42501', null, 'el comprador no puede leer la tabla');
select pg_temp.como_postgres();

-- --- El cursor crece
select ok((select bool_and(seq > 0) and count(distinct seq) = count(*) from public.whatsapp_events), 'cada aviso tiene su número de cursor');

-- --- Limpieza a los 7 días: el comando de la tarea programada
update public.whatsapp_events set created_at = now() - interval '8 days'
  where order_id = '00000000-0000-0000-0000-000000000300' and event_type = 'pedido_confirmado';
do $$ begin execute (select command from cron.job where jobname = 'whatsapp_events_cleanup'); end $$;
select is(pg_temp.avisos('00000000-0000-0000-0000-000000000300', 'pedido_confirmado'), 0::bigint,
  'la tarea diaria borra los de más de 7 días');

select * from finish();
rollback;
