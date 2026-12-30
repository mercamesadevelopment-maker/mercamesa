-- Un pedido sin pagar se puede pagar 24 horas desde que se creó y después vence
-- (tarea programada `expire_unpaid_orders`); uno pagado, en preparación o con un
-- pago en curso, no.
-- Migración: 20261230100000_pedido_pagable_24_horas.sql

begin;
\ir _helpers/fixtures.inc
select plan(9);

insert into public.orders (id, buyer_id, consecutive, created_at)
values
  -- sin pagar hace 25 horas: vence
  ('00000000-0000-0000-0000-000000000400', '00000000-0000-0000-0000-000000000001', 999101, now() - interval '25 hours'),
  -- sin pagar hace 3 horas: todavía se puede pagar (antes vencía a las 2)
  ('00000000-0000-0000-0000-000000000401', '00000000-0000-0000-0000-000000000001', 999102, now() - interval '3 hours'),
  -- hace 25 horas, pero una tienda ya lo está preparando: no se toca
  ('00000000-0000-0000-0000-000000000402', '00000000-0000-0000-0000-000000000001', 999103, now() - interval '25 hours'),
  -- hace 25 horas, con un pago abierto en la pasarela: espera a que se resuelva
  ('00000000-0000-0000-0000-000000000403', '00000000-0000-0000-0000-000000000001', 999104, now() - interval '25 hours'),
  -- hace 23 horas, con un intento de pago de hace 1 minuto: el reintento no alarga el plazo
  ('00000000-0000-0000-0000-000000000404', '00000000-0000-0000-0000-000000000001', 999105, now() - interval '23 hours');

insert into public.store_orders (order_id, store_id, status)
values
  ('00000000-0000-0000-0000-000000000400', '00000000-0000-0000-0000-000000000101', 'pending'),
  ('00000000-0000-0000-0000-000000000401', '00000000-0000-0000-0000-000000000101', 'pending'),
  ('00000000-0000-0000-0000-000000000402', '00000000-0000-0000-0000-000000000101', 'packing'),
  ('00000000-0000-0000-0000-000000000403', '00000000-0000-0000-0000-000000000101', 'pending'),
  ('00000000-0000-0000-0000-000000000404', '00000000-0000-0000-0000-000000000101', 'pending');

insert into public.payments (order_id, provider, str_id_pago, status, amount, created_at)
values
  ('00000000-0000-0000-0000-000000000403', 'zonapagos', 'prueba-403', 'processing', 1000, (now() at time zone 'UTC') - interval '2 minutes'),
  ('00000000-0000-0000-0000-000000000404', 'zonapagos', 'prueba-404', 'rejected', 1000, (now() at time zone 'UTC') - interval '1 minute');

select ok(
  (select public.payable_until(o) from public.orders o where id = '00000000-0000-0000-0000-000000000401')
    between now() + interval '20 hours 59 minutes' and now() + interval '21 hours 1 minute',
  'el de hace 3 horas se puede pagar hasta cumplir 24 horas'
);
select ok(
  (select public.payable_until(o) from public.orders o where id = '00000000-0000-0000-0000-000000000404')
    < now() + interval '1 hour 1 minute',
  'un intento de pago reciente no alarga el plazo: cuenta desde la creación'
);

select is(public.expire_unpaid_orders(), 1, 'vence exactamente un pedido');

select is((select status::text from public.orders where id = '00000000-0000-0000-0000-000000000400'),
  'cancelled', 'el pedido sin pagar de hace 25 horas queda cancelado');
select is((select status::text from public.store_orders where order_id = '00000000-0000-0000-0000-000000000400'),
  'cancelled', 'y su parte de la tienda también');
select is((select status::text from public.orders where id = '00000000-0000-0000-0000-000000000401'),
  'pending', 'el de hace 3 horas sigue pendiente');
select is((select status::text from public.orders where id = '00000000-0000-0000-0000-000000000402'),
  'pending', 'el que una tienda ya prepara no se cancela');
select is((select status::text from public.orders where id = '00000000-0000-0000-0000-000000000403'),
  'pending', 'el que tiene un pago en curso no vence todavía');

update public.payments set status = 'rejected' where order_id = '00000000-0000-0000-0000-000000000403';
select is(public.expire_unpaid_orders(), 1, 'cuando la pasarela rechaza el pago, vence en la siguiente corrida');

select * from finish();
rollback;
