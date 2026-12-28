-- Máximo de comercios por pedido: el rango de 1 a 50, y la canasta lo lee pero
-- nadie lo cambia desde su sesión.
-- Migración: 20261221202622_maximo_de_comercios.sql

begin;
\ir _helpers/fixtures.inc
select plan(6);

select throws_ok($$ insert into public.order_store_limit_history (max_stores) values (0) $$,
  '23514', null, '0 comercios no es un máximo');
select throws_ok($$ insert into public.order_store_limit_history (max_stores) values (51) $$,
  '23514', null, 'más de 50 es un error de digitación');
select lives_ok($$ insert into public.order_store_limit_history (max_stores) values (50) $$, '50 sí vale');

select pg_temp.como('00000000-0000-0000-0000-000000000001');
select is((select max_stores from public.order_store_limit_history order by created_at desc limit 1),
  50, 'el comprador lee el vigente');
select throws_ok($$ insert into public.order_store_limit_history (max_stores) values (3) $$,
  '42501', null, 'el comprador no lo puede cambiar');
select throws_ok($$ update public.order_store_limit_history set max_stores = 2 $$,
  '42501', null, 'ni editar el que hay');
select pg_temp.como_postgres();

select * from finish();
rollback;
