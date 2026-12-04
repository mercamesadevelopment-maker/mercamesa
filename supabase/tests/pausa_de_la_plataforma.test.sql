-- Pausa de la plataforma: el estado público, la tabla cerrada y el freno a los
-- pedidos.
-- Migración: 20261208100000_pausa_de_la_plataforma.sql

begin;
\ir _helpers/fixtures.inc
select plan(9);

-- Sin registros, la plataforma está encendida.
select is((select paused from public.estado_de_la_plataforma()), false, 'sin registros, encendida');

insert into public.platform_pause_history (paused, reason, public_message, expected_back_at, internal_note, changed_by)
values (true, 'fraude', 'Volvemos pronto.', now() + interval '1 day', 'nota secreta',
        '00000000-0000-0000-0000-000000000003');

select is(public.plataforma_en_pausa(), true, 'el último registro la apagó');

-- Sin sesión se ve lo público y nada más.
select pg_temp.como_anon();
select results_eq(
  $$ select paused, reason, public_message from public.estado_de_la_plataforma() $$,
  $$ values (true, 'fraude'::text, 'Volvemos pronto.'::text) $$,
  'sin sesión se ve el estado público');
select is(
  (select count(*)::int from json_object_keys(
     (select row_to_json(e) from public.estado_de_la_plataforma() e)) k where k in ('internal_note', 'changed_by')),
  0, 'el estado público no trae la nota interna ni quién la apagó');
select throws_ok($$ select * from public.platform_pause_history $$, '42501', null, 'sin sesión no se lee la tabla');

-- Un comprador tampoco la lee ni la escribe.
select pg_temp.como_postgres();
select pg_temp.como('00000000-0000-0000-0000-000000000001');
select throws_ok($$ select * from public.platform_pause_history $$, '42501', null, 'un comprador no lee la tabla');
select throws_ok(
  $$ insert into public.platform_pause_history (paused) values (false) $$,
  '42501', null, 'un comprador no reactiva la plataforma');

-- En pausa no nace ningún pedido, ni siquiera desde el servidor.
select pg_temp.como_postgres();
select throws_ok(
  $$ insert into public.orders (id, buyer_id, consecutive)
     values ('00000000-0000-0000-0000-00000000e001', '00000000-0000-0000-0000-000000000001', 997001) $$,
  'P0001', null, 'en pausa no se crea un pedido');

-- Al reactivar, sí.
insert into public.platform_pause_history (paused, changed_by)
values (false, '00000000-0000-0000-0000-000000000003');
select lives_ok(
  $$ insert into public.orders (id, buyer_id, consecutive)
     values ('00000000-0000-0000-0000-00000000e001', '00000000-0000-0000-0000-000000000001', 997001) $$,
  'reactivada, el pedido se crea');

select * from finish();
rollback;
