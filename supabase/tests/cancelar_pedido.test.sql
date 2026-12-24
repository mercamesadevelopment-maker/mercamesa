-- Cancelar un pedido sin pagar (`cancelar_pedido_sin_pagar`), y la devolución
-- `buyer_cancel` cuando el comprador cancela uno pagado.

begin;
\ir _helpers/fixtures.inc
select plan(15);

-- Un pedido sin pagar de dos comercios, con saldo apartado; otro con una parte
-- que ya avanzó; uno pagado; y uno con un pago en curso.
insert into public.orders (id, buyer_id, consecutive, total, subtotal, fulfillment)
values
  ('00000000-0000-0000-0000-000000000900', '00000000-0000-0000-0000-000000000001', 999901, 50000, 45000, 'consolidated'),
  ('00000000-0000-0000-0000-000000000910', '00000000-0000-0000-0000-000000000001', 999902, 30000, 25000, 'store'),
  ('00000000-0000-0000-0000-000000000920', '00000000-0000-0000-0000-000000000001', 999903, 30000, 25000, 'store'),
  ('00000000-0000-0000-0000-000000000930', '00000000-0000-0000-0000-000000000001', 999904, 30000, 25000, 'store');

insert into public.store_orders (id, order_id, store_id, status, subtotal)
values
  ('00000000-0000-0000-0000-000000000901', '00000000-0000-0000-0000-000000000900', '00000000-0000-0000-0000-000000000101', 'pending', 20000),
  ('00000000-0000-0000-0000-000000000902', '00000000-0000-0000-0000-000000000900', '00000000-0000-0000-0000-000000000102', 'pending', 25000),
  ('00000000-0000-0000-0000-000000000911', '00000000-0000-0000-0000-000000000910', '00000000-0000-0000-0000-000000000101', 'packing', 25000),
  ('00000000-0000-0000-0000-000000000921', '00000000-0000-0000-0000-000000000920', '00000000-0000-0000-0000-000000000101', 'pending', 25000),
  ('00000000-0000-0000-0000-000000000931', '00000000-0000-0000-0000-000000000930', '00000000-0000-0000-0000-000000000101', 'pending', 25000);

select public.apply_buyer_credit('00000000-0000-0000-0000-000000000001', 10000, 'adjustment');
select public.reserve_order_credit('00000000-0000-0000-0000-000000000900', '00000000-0000-0000-0000-000000000001');

-- 0. `orders` tiene una sola relación con `profiles` (el comprador). Con una
-- segunda, todo `orders ( profiles (…) )` de PostgREST queda ambiguo y falla:
-- pasó con `cancelled_by` y rompió la lista de pedidos y la cancelación.
select is(
  (select count(*)::int from pg_constraint
    where conrelid = 'public.orders'::regclass and confrelid = 'public.profiles'::regclass and contype = 'f'),
  1, 'orders tiene una sola llave foránea hacia profiles');

-- 1. Solo el servidor la ejecuta.
select ok(
  not has_function_privilege('authenticated', 'public.cancelar_pedido_sin_pagar(uuid, uuid, text)', 'execute'),
  'una sesión no puede cancelar con la función: lo decide el servidor');

-- 2. Cancela el pedido sin pagar con sus dos partes y libera el saldo apartado.
select lives_ok(
  $$ select public.cancelar_pedido_sin_pagar('00000000-0000-0000-0000-000000000900', '00000000-0000-0000-0000-000000000001', 'Me equivoqué') $$,
  'cancela un pedido sin pagar');
select is((select status::text from public.orders where id = '00000000-0000-0000-0000-000000000900'),
  'cancelled', 'el pedido queda cancelado');
select is((select count(*)::int from public.store_orders where order_id = '00000000-0000-0000-0000-000000000900' and status = 'cancelled'),
  2, 'con sus dos partes');
select is((select cancel_reason || '/' || (cancelled_by = '00000000-0000-0000-0000-000000000001')::text
             from public.orders where id = '00000000-0000-0000-0000-000000000900'),
  'Me equivoqué/true', 'queda quién y por qué');
select is(public.buyer_credit_balance('00000000-0000-0000-0000-000000000001'),
  10000::numeric, 'el saldo apartado vuelve al comprador');
select is((select count(*)::int from public.store_order_status_history
           where store_order_id in ('00000000-0000-0000-0000-000000000901', '00000000-0000-0000-0000-000000000902')
             and status = 'cancelled'),
  2, 'y queda en el historial de cada parte');

-- 3. Lo que no se puede.
select throws_ok(
  $$ select public.cancelar_pedido_sin_pagar('00000000-0000-0000-0000-000000000900', null, null) $$,
  'P0001', 'PEDIDO_YA_CANCELADO', 'dos veces no');
select throws_ok(
  $$ select public.cancelar_pedido_sin_pagar('00000000-0000-0000-0000-000000000910', null, null) $$,
  'P0001', 'PEDIDO_EN_PROCESO', 'una parte que ya avanzó no deja');

insert into public.payments (order_id, provider, str_id_pago, status, amount)
values ('00000000-0000-0000-0000-000000000930', 'zonapagos', 'prueba-930', 'processing', 30000);
select throws_ok(
  $$ select public.cancelar_pedido_sin_pagar('00000000-0000-0000-0000-000000000930', null, null) $$,
  'P0001', 'PAGO_EN_CURSO', 'con un pago en curso en la pasarela no deja');

update public.orders set payment_status = 'approved' where id = '00000000-0000-0000-0000-000000000920';
select throws_ok(
  $$ select public.cancelar_pedido_sin_pagar('00000000-0000-0000-0000-000000000920', null, null) $$,
  'P0001', 'PEDIDO_PAGADO', 'un pedido pagado no se cancela por acá: tiene devolución');

-- 4. Si el pago se aprueba después, las partes vuelven: la plata no queda en un
-- pedido muerto.
update public.orders set payment_status = 'approved' where id = '00000000-0000-0000-0000-000000000900';
select is((select count(*)::int from public.store_orders where order_id = '00000000-0000-0000-0000-000000000900' and status = 'confirmed'),
  2, 'un pago aprobado tarde revive las partes');

-- 5. La devolución cuando cancela el comprador un pedido pagado.
select lives_ok(
  $$ select public.create_order_refund(jsonb_build_object(
       'pqrs_id', '', 'origin', 'buyer_cancel',
       'order_id', '00000000-0000-0000-0000-000000000920',
       'store_order_id', '00000000-0000-0000-0000-000000000921',
       'store_id', '00000000-0000-0000-0000-000000000101',
       'buyer_id', '00000000-0000-0000-0000-000000000001',
       'scope', 'order', 'products_amount', 25000, 'total_amount', 30000,
       'liable', 'platform', 'items', '[]'::jsonb)) $$,
  'acepta una devolución buyer_cancel');
-- Reintento por la misma parte, ahora como store_cancel: devuelve la que ya hay.
select public.create_order_refund(jsonb_build_object(
  'pqrs_id', '', 'origin', 'store_cancel',
  'order_id', '00000000-0000-0000-0000-000000000920',
  'store_order_id', '00000000-0000-0000-0000-000000000921',
  'store_id', '00000000-0000-0000-0000-000000000101',
  'buyer_id', '00000000-0000-0000-0000-000000000001',
  'scope', 'order', 'products_amount', 25000, 'total_amount', 30000,
  'liable', 'platform', 'items', '[]'::jsonb));
select is(
  (select count(*)::int || '/' || min(origin) from public.order_refunds where order_id = '00000000-0000-0000-0000-000000000920'),
  '1/buyer_cancel', 'la misma parte no se devuelve dos veces, aunque la cancele otro');

select * from finish();
rollback;
