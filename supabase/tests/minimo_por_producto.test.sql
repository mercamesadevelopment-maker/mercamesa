-- La cantidad mínima por producto en la vitrina, que la canasta y el MCP leen.
-- Migraciones: 20261211100000_minimo_por_producto.sql y 20261212100000_minimo_desde_min_mayorista.sql

begin;
\ir _helpers/fixtures.inc
select plan(4);

insert into public.catalog_products (id, name, slug, siigo_id)
values ('00000000-0000-0000-0000-000000000820', 'Yuca prueba', 'yuca-prueba', 'P820');

-- En el CI la base no tiene unidades: se crea una.
insert into public.measurement_units (id, name, abbreviation)
values ('00000000-0000-0000-0000-000000000830', 'Kilo de prueba', 'kgp');

insert into public.store_products (store_id, catalog_product_id, unit_id, price_per_unit, is_active, min_order_qty)
values ('00000000-0000-0000-0000-000000000101', '00000000-0000-0000-0000-000000000820',
        '00000000-0000-0000-0000-000000000830', 3000, true, 20);

update public.stores set is_active = true where id = '00000000-0000-0000-0000-000000000101';

select has_column('public', 'vitrina_productos', 'min_order_qty', 'la vitrina expone la cantidad mínima');
select has_column('public', 'vitrina_productos', 'wholesale_min_qty', 'y el mínimo mayorista, que también cuenta como mínimo');

select is(
  (select min_order_qty from public.vitrina_productos where product_name = 'Yuca prueba'),
  20::numeric,
  'un producto que se vende desde 20 sale con 20'
);

-- Un visitante sin sesión la lee igual: la vitrina es pública.
set local role anon;
select is(
  (select min_order_qty from public.vitrina_productos where product_name = 'Yuca prueba'),
  20::numeric,
  'y la ve un visitante sin sesión'
);
reset role;

select * from finish();
rollback;
