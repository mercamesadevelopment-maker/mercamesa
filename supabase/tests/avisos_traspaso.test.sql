-- Avisos de traspaso para Meteor: recogida, recepción en bahía, novedad, salida
-- de la bahía y entrega registrada. Que salga cada uno y que no se repita.
-- Migración: 20261214100000_avisos_de_traspaso.sql

begin;
\ir _helpers/fixtures.inc
select plan(11);

insert into public.orders (id, buyer_id, consecutive, fulfillment)
values ('00000000-0000-0000-0000-000000000310', '00000000-0000-0000-0000-000000000001', 999410, 'consolidated');
insert into public.store_orders (id, order_id, store_id)
values
  ('00000000-0000-0000-0000-000000000311', '00000000-0000-0000-0000-000000000310', '00000000-0000-0000-0000-000000000101'),
  ('00000000-0000-0000-0000-000000000312', '00000000-0000-0000-0000-000000000310', '00000000-0000-0000-0000-000000000102');

create function pg_temp.avisos(p_tipo text, p_status text default null) returns bigint language sql as $$
  select count(*) from public.whatsapp_events
  where order_id = '00000000-0000-0000-0000-000000000310' and event_type = p_tipo
    and (p_status is null or status_to = p_status)
$$;

-- --- Recogida
update public.store_orders set collected_at = now() where id = '00000000-0000-0000-0000-000000000311';
select is(pg_temp.avisos('traspaso_registrado', 'recogida'), 1::bigint, 'el patinador recoge: traspaso «recogida»');
update public.store_orders set collected_at = now() where id = '00000000-0000-0000-0000-000000000311';
select is(pg_temp.avisos('traspaso_registrado', 'recogida'), 1::bigint, 'volver a escribir la fecha no lo repite');

-- --- Recepción en bahía, en buen estado
update public.store_orders set bay_received_at = now() where id = '00000000-0000-0000-0000-000000000311';
select is(pg_temp.avisos('traspaso_registrado', 'recepcion_bahia'), 1::bigint, 'logística recibe: traspaso «recepción en bahía»');
select is(pg_temp.avisos('novedad_traspaso'), 0::bigint, 'en buen estado no hay novedad');

-- --- Recepción en mal estado
update public.store_orders set bay_received_at = now(), bay_damaged = true where id = '00000000-0000-0000-0000-000000000312';
select is(pg_temp.avisos('traspaso_registrado', 'recepcion_bahia'), 2::bigint, 'la otra parte también deja su traspaso');
select results_eq(
  $$ select store_order_id from public.whatsapp_events
     where order_id = '00000000-0000-0000-0000-000000000310' and event_type = 'novedad_traspaso' $$,
  $$ values ('00000000-0000-0000-0000-000000000312'::uuid) $$,
  'en mal estado deja la novedad, con su parte');
update public.store_orders set bay_damaged = true, bay_observation = 'Bolsa rota' where id = '00000000-0000-0000-0000-000000000312';
select is(pg_temp.avisos('novedad_traspaso'), 1::bigint, 'editar la recepción ya marcada no repite la novedad');

-- --- Salida de la bahía
update public.orders set logistics_dispatched_at = now() where id = '00000000-0000-0000-0000-000000000310';
update public.orders set logistics_dispatched_at = now() where id = '00000000-0000-0000-0000-000000000310';
select is(pg_temp.avisos('salida_bahia'), 1::bigint, 'logística despacha: una salida de bahía');

-- --- Entrega
insert into public.store_order_status_history (store_order_id, status, is_reversal)
values ('00000000-0000-0000-0000-000000000311', 'delivered', true);
select is(pg_temp.avisos('entrega_registrada'), 0::bigint, 'una corrección manual no registra la entrega');

-- El estado de la parte cambia junto con su historial, como en la app.
update public.store_orders set status = 'delivered'
where order_id = '00000000-0000-0000-0000-000000000310';
insert into public.store_order_status_history (store_order_id, status) values
  ('00000000-0000-0000-0000-000000000311', 'delivered'),
  ('00000000-0000-0000-0000-000000000312', 'delivered'),
  ('00000000-0000-0000-0000-000000000312', 'delivered');
select is(pg_temp.avisos('entrega_registrada'), 2::bigint, 'una entrega registrada por parte, sin repetir');
select is(pg_temp.avisos('parte_estado', 'delivered'), 1::bigint, 'al comprador la entrega se le sigue avisando una vez');

select * from finish();
rollback;
