-- Cada cambio de precio o precio mayorista de un producto de tienda queda en el
-- historial, con quién, desde dónde, lo anterior y lo nuevo.
-- Migración: 20261203120000_historial_de_precios.sql

begin;
\ir _helpers/fixtures.inc
select plan(13);

insert into public.measurement_units (id, name, abbreviation)
values ('00000000-0000-0000-0000-000000000900', 'Unidad de prueba', 'upr');
insert into public.catalog_products (id, name, slug, siigo_id)
values ('00000000-0000-0000-0000-000000000901', 'Producto 1', 'producto-historial-1', 'PRUEBAH01');
insert into public.store_products (id, store_id, catalog_product_id, unit_id, price_per_unit, stock)
values ('00000000-0000-0000-0000-000000000911', '00000000-0000-0000-0000-000000000101',
        '00000000-0000-0000-0000-000000000901', '00000000-0000-0000-0000-000000000900', 1000, 5);

select is((select count(*)::int from public.store_product_price_changes), 0, 'crear el producto no deja historial');

-- El tendero, con su sesión, cambia el precio desde la tabla.
select pg_temp.como('00000000-0000-0000-0000-000000000002');
update public.store_products set price_per_unit = 1200, price_change_origin = 'tabla'
where id = '00000000-0000-0000-0000-000000000911';
select pg_temp.como_postgres();

select results_eq(
  $$ select field, old_value, new_value, changed_by, origin, store_id
     from public.store_product_price_changes $$,
  $$ values ('price'::text, 1000::numeric, 1200::numeric, '00000000-0000-0000-0000-000000000002'::uuid, 'tabla'::text,
             '00000000-0000-0000-0000-000000000101'::uuid) $$,
  'el cambio queda con lo anterior, lo nuevo, el actor de la sesión y el origen');

select is(
  (select row(price_changed_by, price_change_origin)::text from public.store_products
    where id = '00000000-0000-0000-0000-000000000911'),
  '(,)', 'las columnas de paso quedan vacías');

-- Cambiar solo el stock no deja nada.
update public.store_products set stock = 9 where id = '00000000-0000-0000-0000-000000000911';
select is((select count(*)::int from public.store_product_price_changes), 1, 'cambiar el stock no deja historial');

-- Mismo precio: no es un cambio.
update public.store_products set price_per_unit = 1200 where id = '00000000-0000-0000-0000-000000000911';
select is((select count(*)::int from public.store_product_price_changes), 1, 'escribir el mismo precio no deja historial');

-- Con la llave de servicio (sin sesión), el actor llega por la columna de paso.
update public.store_products
set wholesale_price = 900, price_changed_by = '00000000-0000-0000-0000-000000000002', price_change_origin = 'whatsapp'
where id = '00000000-0000-0000-0000-000000000911';

select results_eq(
  $$ select field, old_value, new_value, changed_by, origin from public.store_product_price_changes
     where field = 'wholesale_price' $$,
  $$ values ('wholesale_price'::text, null::numeric, 900::numeric, '00000000-0000-0000-0000-000000000002'::uuid, 'whatsapp'::text) $$,
  'sin sesión, el actor y el origen salen de las columnas de paso; el mayorista vacío queda como null');

-- Sin sesión y sin columnas de paso: «sistema», y no se pega el actor anterior.
update public.store_products set price_per_unit = 1500 where id = '00000000-0000-0000-0000-000000000911';
select results_eq(
  $$ select changed_by, origin from public.store_product_price_changes where new_value = 1500 $$,
  $$ values (null::uuid, 'sistema'::text) $$,
  'un cambio sin actor queda como sistema');

-- Un origen desconocido no rompe el guardado: queda como sistema.
update public.store_products set price_per_unit = 1600, price_change_origin = 'otra-cosa'
where id = '00000000-0000-0000-0000-000000000911';
select is((select origin from public.store_product_price_changes where new_value = 1600), 'sistema',
  'un origen desconocido queda como sistema');

-- Una reversión dice qué cambio deshace.
update public.store_products
set price_per_unit = 1500,
    price_changed_by = '00000000-0000-0000-0000-000000000003',
    price_change_origin = 'reversion:' || (select id from public.store_product_price_changes where new_value = 1600)
where id = '00000000-0000-0000-0000-000000000911';
select results_eq(
  $$ select origin, changed_by, reverts_id = (select id from public.store_product_price_changes where new_value = 1600)
     from public.store_product_price_changes where old_value = 1600 $$,
  $$ values ('reversion'::text, '00000000-0000-0000-0000-000000000003'::uuid, true) $$,
  'la reversión queda con su origen, su autor y el cambio que deshizo');

-- Nadie con sesión lee ni escribe el historial: solo el servidor.
select pg_temp.como('00000000-0000-0000-0000-000000000002');
select is((select count(*)::int from public.store_product_price_changes), 0, 'el tendero no lee el historial directo');
select throws_ok(
  $$ insert into public.store_product_price_changes (store_product_id, store_id, field, origin)
     values ('00000000-0000-0000-0000-000000000911', '00000000-0000-0000-0000-000000000101', 'price', 'panel') $$,
  '42501', null, 'ni lo escribe');
select pg_temp.como_anon();
select is((select count(*)::int from public.store_product_price_changes), 0, 'sin sesión tampoco');
select pg_temp.como_postgres();

-- Borrar el producto se lleva su historial.
delete from public.store_products where id = '00000000-0000-0000-0000-000000000911';
select is((select count(*)::int from public.store_product_price_changes), 0, 'borrar el producto borra su historial');

select * from finish();
rollback;
