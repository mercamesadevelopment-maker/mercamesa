-- Comercios con domiciliario propio: punto de recogida propio y copia en el pedido.
-- Migración: 20261205100000_domiciliario_propio.sql

begin;
\ir _helpers/fixtures.inc
select plan(7);

select is((select pickup_group from public.stores where id = '00000000-0000-0000-0000-000000000101'),
  'plaza:00000000-0000-0000-0000-000000000100', 'sin domiciliario propio despacha desde la plaza');

update public.stores set own_delivery = true, own_delivery_fee = 5000
 where id = '00000000-0000-0000-0000-000000000101';
select is((select pickup_group from public.stores where id = '00000000-0000-0000-0000-000000000101'),
  'propio:00000000-0000-0000-0000-000000000101', 'con domiciliario propio es un punto aparte: nunca se junta con otro');
select isnt((select pickup_group from public.stores where id = '00000000-0000-0000-0000-000000000101'),
  (select pickup_group from public.stores where id = '00000000-0000-0000-0000-000000000102'),
  'no comparte punto con otro comercio de su plaza');

select throws_ok(
  $$ update public.stores set own_delivery_fee = -1 where id = '00000000-0000-0000-0000-000000000101' $$,
  '23514', null, 'el valor del domicilio no puede ser negativo');

select lives_ok(
  $$ insert into public.orders (id, buyer_id, consecutive, fulfillment, delivery_mode, store_delivery_fee, store_delivery_collection)
     values ('00000000-0000-0000-0000-000000000d01', '00000000-0000-0000-0000-000000000001', 999801, 'store', 'store', 5000, 'mercamesa') $$,
  'un pedido del domiciliario del comercio guarda su domicilio');

select throws_ok(
  $$ insert into public.orders (id, buyer_id, consecutive, fulfillment, delivery_mode)
     values ('00000000-0000-0000-0000-000000000d02', '00000000-0000-0000-0000-000000000001', 999802, 'store', 'store') $$,
  '23514', null, 'sin valor ni quién cobra, no');

select throws_ok(
  $$ insert into public.orders (id, buyer_id, consecutive, fulfillment, delivery_mode, store_delivery_fee, store_delivery_collection)
     values ('00000000-0000-0000-0000-000000000d03', '00000000-0000-0000-0000-000000000001', 999803, 'consolidated', 'store', 0, 'outside') $$,
  '23514', null, 'nunca en un pedido de varios comercios');

select * from finish();
rollback;
