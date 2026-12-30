-- «Modificar pedido» cancela el pedido sin pagar sin mandar aviso a Meteor
-- (`cancelar_pedido_sin_pagar` con `p_avisar = false`).

begin;
\ir _helpers/fixtures.inc
select plan(5);

insert into public.orders (id, buyer_id, consecutive, total, subtotal, fulfillment)
values ('00000000-0000-0000-0000-000000000950', '00000000-0000-0000-0000-000000000001', 999951, 50000, 45000, 'consolidated');

insert into public.store_orders (id, order_id, store_id, status, subtotal)
values
  ('00000000-0000-0000-0000-000000000951', '00000000-0000-0000-0000-000000000950', '00000000-0000-0000-0000-000000000101', 'pending', 20000),
  ('00000000-0000-0000-0000-000000000952', '00000000-0000-0000-0000-000000000950', '00000000-0000-0000-0000-000000000102', 'pending', 25000);

select ok(
  not has_function_privilege('authenticated', 'public.cancelar_pedido_sin_pagar(uuid, uuid, text, text, text, boolean)', 'execute'),
  'una sesión no puede llamarla: solo el servidor');

select lives_ok(
  $$ select public.cancelar_pedido_sin_pagar('00000000-0000-0000-0000-000000000950',
       '00000000-0000-0000-0000-000000000001', 'Lo devolvió a la canasta para modificarlo.', 'buyer', null, false) $$,
  'cancela para modificar');
select is((select status::text from public.orders where id = '00000000-0000-0000-0000-000000000950'),
  'cancelled', 'el pedido queda cancelado');
select is((select count(*)::int from public.store_orders
            where order_id = '00000000-0000-0000-0000-000000000950' and status = 'cancelled'),
  2, 'con sus partes');
select is((select count(*)::int from public.whatsapp_events
            where order_id = '00000000-0000-0000-0000-000000000950'),
  0, 'y no sale ningún aviso a Meteor, ni del pedido ni de las partes');

select * from finish();
rollback;
