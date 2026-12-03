-- Las listas de compras solo las ve y las cambia su dueño. Una compartida la lee
-- el servidor, no otro usuario directo contra la base.
-- Migración: 20261204100000_listas_de_compras.sql

begin;
\ir _helpers/fixtures.inc
select plan(9);

insert into public.measurement_units (id, name, abbreviation)
values ('00000000-0000-0000-0000-000000000900', 'Unidad de prueba', 'upr');
insert into public.catalog_products (id, name, slug, siigo_id)
values ('00000000-0000-0000-0000-000000000901', 'Producto 1', 'producto-lista-1', 'PRUEBAL01');
insert into public.store_products (id, store_id, catalog_product_id, unit_id, price_per_unit, stock)
values ('00000000-0000-0000-0000-000000000911', '00000000-0000-0000-0000-000000000101',
        '00000000-0000-0000-0000-000000000901', '00000000-0000-0000-0000-000000000900', 1000, 5);

-- El comprador crea su lista y le agrega un renglón.
select pg_temp.como('00000000-0000-0000-0000-000000000001');
insert into public.shopping_lists (id, owner_id, name, share_token)
values ('00000000-0000-0000-0000-000000000a01', '00000000-0000-0000-0000-000000000001', 'Mercado', 'token-de-prueba');
insert into public.shopping_list_items (list_id, store_product_id, quantity)
values ('00000000-0000-0000-0000-000000000a01', '00000000-0000-0000-0000-000000000911', 2);
select is((select count(*)::int from public.shopping_list_items), 1, 'el dueño agrega renglones a su lista');

select throws_ok(
  $$ insert into public.shopping_lists (owner_id, name) values ('00000000-0000-0000-0000-000000000004', 'Ajena') $$,
  '42501', null, 'no se crea una lista a nombre de otro');

-- Otro comprador, aunque la lista esté compartida, no la ve directo.
select pg_temp.como('00000000-0000-0000-0000-000000000004');
select is((select count(*)::int from public.shopping_lists), 0, 'otro usuario no ve la lista, aunque esté compartida');
select is((select count(*)::int from public.shopping_list_items), 0, 'otro usuario no ve los renglones');

update public.shopping_lists set name = 'Mía' where id = '00000000-0000-0000-0000-000000000a01';
delete from public.shopping_list_items;
select throws_ok(
  $$ insert into public.shopping_list_items (list_id, store_product_id, quantity)
     values ('00000000-0000-0000-0000-000000000a01', '00000000-0000-0000-0000-000000000911', 1) $$,
  '42501', null, 'otro usuario no agrega renglones a una lista ajena');

select pg_temp.como_postgres();
select is((select name from public.shopping_lists where id = '00000000-0000-0000-0000-000000000a01'), 'Mercado',
  'otro usuario no la renombra');
select is((select count(*)::int from public.shopping_list_items), 1, 'otro usuario no borra sus renglones');

-- Sin sesión, nada.
select pg_temp.como_anon();
select throws_ok($$ select count(*) from public.shopping_lists $$, '42501', null, 'sin sesión no se lee');
select pg_temp.como_postgres();

select throws_ok(
  $$ insert into public.shopping_list_items (list_id, store_product_id, quantity)
     values ('00000000-0000-0000-0000-000000000a01', '00000000-0000-0000-0000-000000000911', 0) $$,
  '23514', null, 'la cantidad tiene que ser mayor que cero');

select * from finish();
rollback;
