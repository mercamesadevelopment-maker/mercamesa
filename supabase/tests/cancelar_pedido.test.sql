-- Cancelar un pedido sin pagar (`cancelar_pedido_sin_pagar`), y la devolución
-- `buyer_cancel` cuando el comprador cancela uno pagado.

begin;
\ir _helpers/fixtures.inc
select plan(23);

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
  not has_function_privilege('authenticated', 'public.cancelar_pedido_sin_pagar(uuid, uuid, text, text, text, boolean)', 'execute'),
  'una sesión no puede cancelar con la función: lo decide el servidor');

-- 2. Cancela el pedido sin pagar con sus dos partes y libera el saldo apartado.
select lives_ok(
  $$ select public.cancelar_pedido_sin_pagar('00000000-0000-0000-0000-000000000900', '00000000-0000-0000-0000-000000000001', 'Me equivoqué', 'buyer', 'Por WhatsApp (Carolina)') $$,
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

-- 2b. Quién y por qué, también en cada parte, para el aviso de Meteor.
select is((select cancel_actor from public.orders where id = '00000000-0000-0000-0000-000000000900'),
  'buyer', 'el pedido sabe que lo canceló el comprador');
select is((select count(*)::int from public.store_orders
            where order_id = '00000000-0000-0000-0000-000000000900'
              and cancel_actor = 'buyer' and cancel_reason = 'Me equivoqué'
              and cancelled_by = '00000000-0000-0000-0000-000000000001' and cancelled_at is not null),
  2, 'cada parte tiene quién, cuándo y el motivo limpio, sin la nota del canal');
select ok((select bool_and(notes like '%(Por WhatsApp (Carolina))%') from public.store_order_status_history
            where store_order_id = '00000000-0000-0000-0000-000000000901' and status = 'cancelled'),
  'el canal queda solo en la nota del historial');

-- 2c. Una cancelación, un aviso: uno solo del pedido, ninguno por parte.
select is((select count(*)::int from public.whatsapp_events
            where order_id = '00000000-0000-0000-0000-000000000900' and event_type = 'parte_estado' and status_to = 'cancelled'),
  1, 'cancelar el pedido completo deja un solo aviso');
select is((select count(*)::int from public.whatsapp_events
            where order_id = '00000000-0000-0000-0000-000000000900' and event_type = 'parte_estado'
              and status_to = 'cancelled' and store_order_id is null),
  1, 'y es del pedido, no de una parte');

-- 2d. Una parte cancelada sola sigue avisando por su cuenta (lo de siempre); con
-- la marca del pedido completo, no.
insert into public.store_order_status_history (store_order_id, status, notes)
values ('00000000-0000-0000-0000-000000000911', 'cancelled', 'El comercio no pudo cumplir su parte');
select is((select count(*)::int from public.whatsapp_events
            where store_order_id = '00000000-0000-0000-0000-000000000911' and status_to = 'cancelled'),
  1, 'una parte cancelada sola tiene su aviso');
insert into public.store_order_status_history (store_order_id, status, notes, aviso_del_pedido)
values ('00000000-0000-0000-0000-000000000931', 'cancelled', 'Dentro del pedido completo', true);
select is((select count(*)::int from public.whatsapp_events
            where store_order_id = '00000000-0000-0000-0000-000000000931' and status_to = 'cancelled'),
  0, 'con aviso_del_pedido, la parte no avisa sola');

-- 2e. `cancelled_by` de la parte tampoco tiene llave foránea (misma razón que en orders).
select is((select count(*)::int from pg_constraint c
            join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
           where c.conrelid = 'public.store_orders'::regclass and c.contype = 'f' and a.attname = 'cancelled_by'),
  0, 'store_orders.cancelled_by va sin llave foránea');

-- 3. Lo que no se puede.
select throws_ok(
  $$ select public.cancelar_pedido_sin_pagar('00000000-0000-0000-0000-000000000900', null, null, 'admin') $$,
  'P0001', 'PEDIDO_YA_CANCELADO', 'dos veces no');
select throws_ok(
  $$ select public.cancelar_pedido_sin_pagar('00000000-0000-0000-0000-000000000910', null, null, 'admin') $$,
  'P0001', 'PEDIDO_EN_PROCESO', 'una parte que ya avanzó no deja');

insert into public.payments (order_id, provider, str_id_pago, status, amount)
values ('00000000-0000-0000-0000-000000000930', 'zonapagos', 'prueba-930', 'processing', 30000);
select throws_ok(
  $$ select public.cancelar_pedido_sin_pagar('00000000-0000-0000-0000-000000000930', null, null, 'admin') $$,
  'P0001', 'PAGO_EN_CURSO', 'con un pago en curso en la pasarela no deja');

update public.orders set payment_status = 'approved' where id = '00000000-0000-0000-0000-000000000920';
select throws_ok(
  $$ select public.cancelar_pedido_sin_pagar('00000000-0000-0000-0000-000000000920', null, null, 'admin') $$,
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
