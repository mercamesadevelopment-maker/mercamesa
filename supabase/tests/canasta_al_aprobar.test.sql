-- La canasta no se vacía al ir a la pasarela; lo comprado sale cuando el pago se aprueba.
-- Migración: 20261213100000_canasta_no_se_vacia_al_pagar.sql

begin;
\ir _helpers/fixtures.inc
select plan(5);

insert into public.measurement_units (id, name, abbreviation)
values ('00000000-0000-0000-0000-000000000900', 'Unidad de prueba', 'upr');

insert into public.catalog_products (id, name, slug, siigo_id)
select ('00000000-0000-0000-0000-00000000090' || n)::uuid, 'Producto ' || n, 'producto-canasta-' || n, 'CANASTA90' || n
from generate_series(1, 2) n;

insert into public.store_products (id, store_id, catalog_product_id, unit_id, price_per_unit)
values
  ('00000000-0000-0000-0000-000000000911', '00000000-0000-0000-0000-000000000101', '00000000-0000-0000-0000-000000000901', '00000000-0000-0000-0000-000000000900', 1000),
  ('00000000-0000-0000-0000-000000000912', '00000000-0000-0000-0000-000000000101', '00000000-0000-0000-0000-000000000902', '00000000-0000-0000-0000-000000000900', 1000);

-- Un pedido pendiente del comprador con el producto 911.
insert into public.orders (id, buyer_id, consecutive, total, subtotal)
values ('00000000-0000-0000-0000-000000000500', '00000000-0000-0000-0000-000000000001', 999301, 5000, 5000);

insert into public.order_items (order_id, store_product_id, catalog_name, unit_name, quantity, unit_price, total_price)
values ('00000000-0000-0000-0000-000000000500', '00000000-0000-0000-0000-000000000911', 'Producto 1', 'upr', 5, 1000, 5000);

-- La canasta sigue activa después de ir a pagar: el 911 (del pedido) y el 912 (agregado al volver).
-- El extraño tiene el 911 en su canasta.
insert into public.cart_items (buyer_id, store_product_id, quantity)
values
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000911', 5),
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000912', 2),
  ('00000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000911', 1);

-- 1. Un cambio que no aprueba no toca la canasta.
update public.orders set payment_status = 'rejected' where id = '00000000-0000-0000-0000-000000000500';
select is((select count(*)::int from public.cart_items where buyer_id = '00000000-0000-0000-0000-000000000001'),
  2, 'un pago rechazado deja la canasta como estaba');

-- 2. Al aprobarse, sale lo comprado.
update public.orders set payment_status = 'approved' where id = '00000000-0000-0000-0000-000000000500';
select is((select count(*)::int from public.cart_items
           where buyer_id = '00000000-0000-0000-0000-000000000001'
             and store_product_id = '00000000-0000-0000-0000-000000000911'),
  0, 'al aprobarse el pago, lo comprado sale de la canasta');
select is((select quantity from public.cart_items
           where buyer_id = '00000000-0000-0000-0000-000000000001'
             and store_product_id = '00000000-0000-0000-0000-000000000912'),
  2, 'lo que no estaba en el pedido se queda');
select is((select count(*)::int from public.cart_items where buyer_id = '00000000-0000-0000-0000-000000000004'),
  1, 'la canasta de otro comprador no se toca');

-- 3. Volver a escribir «approved» no borra lo que se agregó después.
insert into public.cart_items (buyer_id, store_product_id, quantity)
values ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000911', 3);
update public.orders set payment_status = 'approved' where id = '00000000-0000-0000-0000-000000000500';
select is((select count(*)::int from public.cart_items
           where buyer_id = '00000000-0000-0000-0000-000000000001'
             and store_product_id = '00000000-0000-0000-0000-000000000911'),
  1, 'un pedido que ya estaba aprobado no vuelve a vaciar la canasta');

select * from finish();
rollback;
