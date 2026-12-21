-- Cancelar una línea de un pedido pagado: saldo a favor, nota crédito, descuento
-- al comercio, cantidad cancelada y aviso a Meteor. Y que no se abone dos veces.
-- Migración: 20261221100000_cancelar_linea_del_pedido.sql

begin;
\ir _helpers/fixtures.inc
select plan(14);

insert into public.measurement_units (id, name, abbreviation)
values ('00000000-0000-0000-0000-000000000900', 'Unidad de prueba', 'upr');

insert into public.catalog_products (id, name, slug, siigo_id)
select ('00000000-0000-0000-0000-00000000090' || n)::uuid, 'Producto ' || n, 'producto-cancelar-' || n, 'CANCELAR90' || n
from generate_series(1, 2) n;

insert into public.store_products (id, store_id, catalog_product_id, unit_id, price_per_unit)
values
  ('00000000-0000-0000-0000-000000000911', '00000000-0000-0000-0000-000000000101', '00000000-0000-0000-0000-000000000901', '00000000-0000-0000-0000-000000000900', 1000),
  ('00000000-0000-0000-0000-000000000912', '00000000-0000-0000-0000-000000000101', '00000000-0000-0000-0000-000000000902', '00000000-0000-0000-0000-000000000900', 2000);

-- Un pedido de un solo comercio, ya pagado: 5 × 1.000 + 2 × 2.000 = 9.000, más 3.000 de domicilio.
insert into public.orders (id, buyer_id, consecutive, total, subtotal, delivery_fee)
values ('00000000-0000-0000-0000-000000000500', '00000000-0000-0000-0000-000000000001', 999501, 12000, 9000, 3000);
insert into public.store_orders (id, order_id, store_id, subtotal)
values ('00000000-0000-0000-0000-000000000501', '00000000-0000-0000-0000-000000000500', '00000000-0000-0000-0000-000000000101', 9000);
insert into public.order_items (id, order_id, store_product_id, catalog_name, unit_name, quantity, unit_price, total_price)
values
  ('00000000-0000-0000-0000-000000000511', '00000000-0000-0000-0000-000000000500', '00000000-0000-0000-0000-000000000911', 'Producto 1', 'upr', 5, 1000, 5000),
  ('00000000-0000-0000-0000-000000000512', '00000000-0000-0000-0000-000000000500', '00000000-0000-0000-0000-000000000912', 'Producto 2', 'upr', 2, 2000, 4000);
update public.orders set payment_status = 'approved' where id = '00000000-0000-0000-0000-000000000500';

create function pg_temp.cancelar(p_item uuid, p_qty numeric, p_amount numeric) returns uuid language sql as $$
  select public.create_order_refund(jsonb_build_object(
    'pqrs_id', '',
    'origin', 'item_cancel',
    'order_id', '00000000-0000-0000-0000-000000000500',
    'store_order_id', '00000000-0000-0000-0000-000000000501',
    'store_id', '00000000-0000-0000-0000-000000000101',
    'buyer_id', '00000000-0000-0000-0000-000000000001',
    'scope', 'items',
    'products_amount', p_amount,
    'total_amount', p_amount,
    'liable', 'store',
    'items', jsonb_build_array(jsonb_build_object('order_item_id', p_item, 'quantity', p_qty, 'amount', p_amount))
  ))
$$;

-- 1. Cancelar el producto 2 completo.
create temp table r1 as select pg_temp.cancelar('00000000-0000-0000-0000-000000000512', 2, 4000) as id;

select is((select origin from public.order_refunds where id = (select id from r1)), 'item_cancel', 'la devolución queda como línea cancelada');
select is(public.buyer_credit_balance('00000000-0000-0000-0000-000000000001'), 4000::numeric, 'el comprador recibe el saldo');
select is((select count(*)::int from public.siigo_credit_notes where refund_id = (select id from r1)), 1, 'se encola la nota crédito');
select is((select amount from public.store_charges where refund_id = (select id from r1)), 4000::numeric,
  'al comercio se le descuenta lo que no entregó');
select is((select cancelled_quantity from public.order_items where id = '00000000-0000-0000-0000-000000000512'), 2::numeric,
  'la línea queda con su cantidad cancelada');
select is(
  (select count(*)::int from public.whatsapp_events
    where event_type = 'producto_cancelado' and status_to = (select id::text from r1)
      and store_order_id = '00000000-0000-0000-0000-000000000501'),
  1, 'sale el aviso producto_cancelado con la devolución');

-- 2. Otra vez lo mismo: ya no queda nada de esa línea.
select throws_like(
  $$ select pg_temp.cancelar('00000000-0000-0000-0000-000000000512', 1, 2000) $$,
  '%CANTIDAD_EXCEDE_PEDIDO%',
  'no se abona dos veces la misma línea');

-- 3. Parte de la cantidad del producto 1, en dos veces: varias en la misma parte.
select lives_ok($$ select pg_temp.cancelar('00000000-0000-0000-0000-000000000511', 2, 2000) $$, 'cancela 2 de 5');
select lives_ok($$ select pg_temp.cancelar('00000000-0000-0000-0000-000000000511', 1.5, 1500) $$, 'y después 1,5 más');
select is((select cancelled_quantity from public.order_items where id = '00000000-0000-0000-0000-000000000511'), 3.5::numeric,
  'las cantidades se suman');
select throws_like(
  $$ select pg_temp.cancelar('00000000-0000-0000-0000-000000000511', 2, 2000) $$,
  '%CANTIDAD_EXCEDE_PEDIDO%',
  'no deja cancelar más de lo que queda');

-- 4. Sin parte, una cancelación de línea no tiene sentido.
select throws_like(
  $$ select public.create_order_refund(jsonb_build_object(
       'pqrs_id', '', 'origin', 'item_cancel', 'order_id', '00000000-0000-0000-0000-000000000500',
       'buyer_id', '00000000-0000-0000-0000-000000000001', 'scope', 'items', 'products_amount', 0,
       'total_amount', 0, 'liable', 'store')) $$,
  '%CANCELACION_SIN_PARTE%',
  'una línea cancelada siempre es de una parte');

-- 5. La cancelación de la parte sigue reconociendo su reintento.
create temp table r2 as select public.create_order_refund(jsonb_build_object(
  'pqrs_id', '', 'order_id', '00000000-0000-0000-0000-000000000500',
  'store_order_id', '00000000-0000-0000-0000-000000000501', 'store_id', '00000000-0000-0000-0000-000000000101',
  'buyer_id', '00000000-0000-0000-0000-000000000001', 'scope', 'order', 'products_amount', 1500,
  'delivery_amount', 3000, 'total_amount', 4500, 'liable', 'platform',
  'items', jsonb_build_array(jsonb_build_object('order_item_id', '00000000-0000-0000-0000-000000000511', 'quantity', 1.5, 'amount', 1500))
)) as id;
select is(
  public.create_order_refund(jsonb_build_object(
    'pqrs_id', '', 'order_id', '00000000-0000-0000-0000-000000000500',
    'store_order_id', '00000000-0000-0000-0000-000000000501', 'buyer_id', '00000000-0000-0000-0000-000000000001',
    'scope', 'order', 'products_amount', 1500, 'total_amount', 4500, 'liable', 'platform')),
  (select id from r2),
  'store_cancel devuelve la que ya existe');
select is((select cancelled_quantity from public.order_items where id = '00000000-0000-0000-0000-000000000511'), 3.5::numeric,
  'cancelar la parte no mueve la cantidad cancelada de las líneas');

select * from finish();
rollback;
