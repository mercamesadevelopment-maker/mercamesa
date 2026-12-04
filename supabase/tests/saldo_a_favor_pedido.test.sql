-- El saldo a favor que se aparta al crear un pedido (`reserve_order_credit`).
-- De ahí sale lo que cobra la pasarela: `total - credit_applied`
-- (supabase/functions/_shared/zonapagos-cobro.ts).

begin;
\ir _helpers/fixtures.inc
select plan(13);

-- Tres pedidos pendientes del comprador, de $51.229, $30.000 y $40.000.
insert into public.orders (id, buyer_id, consecutive, total, subtotal)
values
  ('00000000-0000-0000-0000-000000000500', '00000000-0000-0000-0000-000000000001', 999201, 51229, 45000),
  ('00000000-0000-0000-0000-000000000501', '00000000-0000-0000-0000-000000000001', 999202, 30000, 25000),
  ('00000000-0000-0000-0000-000000000502', '00000000-0000-0000-0000-000000000004', 999203, 40000, 35000);

insert into public.store_orders (order_id, store_id, status, subtotal)
values
  ('00000000-0000-0000-0000-000000000500', '00000000-0000-0000-0000-000000000101', 'pending', 45000),
  ('00000000-0000-0000-0000-000000000501', '00000000-0000-0000-0000-000000000101', 'pending', 25000),
  ('00000000-0000-0000-0000-000000000502', '00000000-0000-0000-0000-000000000101', 'pending', 35000);

-- El comprador tiene $42.045 de saldo; el extraño, nada.
select public.apply_buyer_credit('00000000-0000-0000-0000-000000000001', 42045, 'adjustment');

-- 1. Saldo parcial: aparta todo el saldo y el pedido sigue por pagar.
select is(
  public.reserve_order_credit('00000000-0000-0000-0000-000000000500', '00000000-0000-0000-0000-000000000001'),
  42045::numeric, 'con saldo parcial aparta todo el saldo');
select is((select credit_applied from public.orders where id = '00000000-0000-0000-0000-000000000500'),
  42045::numeric, 'credit_applied queda en el saldo apartado');
select is((select total - credit_applied from public.orders where id = '00000000-0000-0000-0000-000000000500'),
  9184::numeric, 'la pasarela cobra total menos saldo: $9.184');
select is((select payment_status::text from public.orders where id = '00000000-0000-0000-0000-000000000500'),
  'pending', 'el pedido sigue pendiente de pago');
select is(public.buyer_credit_balance('00000000-0000-0000-0000-000000000001'),
  0::numeric, 'el saldo del comprador baja exactamente lo apartado');

-- 2. Una segunda llamada no aparta dos veces.
select is(
  public.reserve_order_credit('00000000-0000-0000-0000-000000000500', '00000000-0000-0000-0000-000000000001'),
  42045::numeric, 'llamarla otra vez devuelve lo ya apartado');
select is((select count(*)::int from public.buyer_credit_movements
           where order_id = '00000000-0000-0000-0000-000000000500' and kind = 'redemption'),
  1, 'y no deja un segundo movimiento');

-- 3. Saldo que cubre todo: el pedido queda pagado sin pasar por la pasarela.
select public.apply_buyer_credit('00000000-0000-0000-0000-000000000001', 50000, 'adjustment');
select is(
  public.reserve_order_credit('00000000-0000-0000-0000-000000000501', '00000000-0000-0000-0000-000000000001'),
  30000::numeric, 'con saldo de más aparta solo el total');
select is((select total - credit_applied from public.orders where id = '00000000-0000-0000-0000-000000000501'),
  0::numeric, 'no queda nada por cobrar en la pasarela');
select is((select payment_status::text || '/' || status::text from public.orders where id = '00000000-0000-0000-0000-000000000501'),
  'approved/confirmed', 'el pedido queda pagado y confirmado');
select is((select amount from public.payments where order_id = '00000000-0000-0000-0000-000000000501' and provider = 'saldo'),
  30000::numeric, 'con un pago «saldo» por el total');
select is(public.buyer_credit_balance('00000000-0000-0000-0000-000000000001'),
  20000::numeric, 'y al comprador le quedan $20.000');

-- 4. Sin saldo no aparta nada: la pasarela cobra el total.
select is(
  public.reserve_order_credit('00000000-0000-0000-0000-000000000502', '00000000-0000-0000-0000-000000000004'),
  0::numeric, 'sin saldo no aparta nada y se cobra el total');

select * from finish();
rollback;
