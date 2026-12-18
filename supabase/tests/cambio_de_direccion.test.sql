-- Cambiar la dirección de un pedido ya pagado (lib/orders/address-change.ts):
-- `orders.paid_at`, el parámetro de minutos, la factura aparte del pago de la
-- diferencia y `resolver_cambio_de_direccion` (aplicar o rechazar, con el saldo).

begin;
\ir _helpers/fixtures.inc
select plan(17);

insert into public.delivery_addresses (id, buyer_id, address_line, municipality, latitude, longitude, delivery_instructions)
values
  ('00000000-0000-0000-0000-000000000701', '00000000-0000-0000-0000-000000000001', 'Calle 1 # 2-3', 'Medellín', 6.25, -75.57, 'Portería principal'),
  ('00000000-0000-0000-0000-000000000702', '00000000-0000-0000-0000-000000000001', 'Carrera 4 # 5-6', 'Medellín', 6.26, -75.58, 'Portería principal'),
  ('00000000-0000-0000-0000-000000000703', '00000000-0000-0000-0000-000000000001', 'Avenida 7 # 8-9', 'Medellín', 6.27, -75.59, 'Portería principal');

insert into public.orders (id, buyer_id, consecutive, total, subtotal, delivery_fee, delivery_address_id)
values
  ('00000000-0000-0000-0000-000000000600', '00000000-0000-0000-0000-000000000001', 999301, 60000, 45000, 12000,
   '00000000-0000-0000-0000-000000000701');

insert into public.store_orders (order_id, store_id, status, subtotal)
values ('00000000-0000-0000-0000-000000000600', '00000000-0000-0000-0000-000000000101', 'pending', 45000);

-- 1. paid_at se llena al aprobar el pago, una sola vez.
select is((select paid_at from public.orders where id = '00000000-0000-0000-0000-000000000600'),
  null, 'un pedido sin pagar no tiene paid_at');
update public.orders set payment_status = 'approved', status = 'confirmed'
 where id = '00000000-0000-0000-0000-000000000600';
select isnt((select paid_at from public.orders where id = '00000000-0000-0000-0000-000000000600'),
  null, 'al aprobar el pago queda paid_at');

-- 2. El parámetro arranca en 5 y no admite valores fuera de 1–30.
select is((select window_minutes from public.address_change_settings_history order by created_at desc limit 1),
  5, 'la ventana arranca en 5 minutos');
select throws_ok($$insert into public.address_change_settings_history (window_minutes) values (0)$$,
  '23514', null, 'no admite 0 minutos');
select throws_ok($$insert into public.address_change_settings_history (window_minutes) values (31)$$,
  '23514', null, 'ni más de 30');
select lives_ok($$insert into public.address_change_settings_history (window_minutes) values (10)$$,
  'sí admite 10');

-- 3. Un cambio más caro: el pago de la diferencia encola su propia factura y lo deja «por aplicar».
insert into public.order_address_changes
  (id, order_id, buyer_id, from_address_id, to_address_id, to_address_snapshot, old_fee, new_fee, difference, status)
values
  ('00000000-0000-0000-0000-000000000801', '00000000-0000-0000-0000-000000000600', '00000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-000000000701', '00000000-0000-0000-0000-000000000702',
   '{"address_line": "Carrera 4 # 5-6", "municipality": "Medellín"}', 12000, 16500, 4500, 'pendiente_pago');

select throws_ok(
  $$select public.resolver_cambio_de_direccion('00000000-0000-0000-0000-000000000801', 'aplicado', '', null)$$,
  'P0001', 'CAMBIO_SIN_PAGAR', 'sin pagar no se aplica');

insert into public.payments (order_id, address_change_id, provider, str_id_pago, status, amount)
values ('00000000-0000-0000-0000-000000000600', '00000000-0000-0000-0000-000000000801', 'local', 'prueba-cambio-1', 'approved', 4500);

select is((select status from public.order_address_changes where id = '00000000-0000-0000-0000-000000000801'),
  'por_aplicar', 'el pago aprobado lo deja por aplicar');
select is((select count(*)::int from public.siigo_address_change_invoices
           where address_change_id = '00000000-0000-0000-0000-000000000801'),
  1, 'y le encola su factura aparte');
select is((select count(*)::int from public.siigo_invoices where order_id = '00000000-0000-0000-0000-000000000600'),
  0, 'sin tocar la cola de facturas de pedidos');

-- 4. Aplicarlo: el pedido toma la dirección nueva y suma lo cobrado, sin saldo.
select is(public.resolver_cambio_de_direccion('00000000-0000-0000-0000-000000000801', 'aplicado', '', null),
  'aplicado', 'se aplica');
select is((select delivery_address_id from public.orders where id = '00000000-0000-0000-0000-000000000600'),
  '00000000-0000-0000-0000-000000000702'::uuid, 'el pedido va a la dirección nueva');
select is((select address_change_fee from public.orders where id = '00000000-0000-0000-0000-000000000600'),
  4500::numeric, 'y registra lo cobrado aparte');
select is(public.resolver_cambio_de_direccion('00000000-0000-0000-0000-000000000801', 'aplicado', '', null),
  'ya_aplicado', 'un reintento avisa que ya estaba resuelto');

-- 5. Uno más barato que no se pudo aplicar (sin pago) no deja saldo; uno pagado y rechazado sí.
insert into public.order_address_changes
  (id, order_id, buyer_id, from_address_id, to_address_id, to_address_snapshot, old_fee, new_fee, difference, status)
values
  ('00000000-0000-0000-0000-000000000802', '00000000-0000-0000-0000-000000000600', '00000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-000000000702', '00000000-0000-0000-0000-000000000703',
   '{"address_line": "Avenida 7 # 8-9", "municipality": "Medellín"}', 16500, 13500, -3000, 'por_aplicar');

select public.resolver_cambio_de_direccion('00000000-0000-0000-0000-000000000802', 'aplicado', '', null);
select is(public.buyer_credit_balance('00000000-0000-0000-0000-000000000001'),
  3000::numeric, 'más barato: lo que sobra vuelve como saldo');
select is((select origin || '/' || delivery_amount::text from public.order_refunds
           where order_id = '00000000-0000-0000-0000-000000000600'),
  'address_change/3000.00', 'con una devolución de domicilio por cambio de dirección');

insert into public.order_address_changes
  (id, order_id, buyer_id, from_address_id, to_address_id, to_address_snapshot, old_fee, new_fee, difference, status)
values
  ('00000000-0000-0000-0000-000000000803', '00000000-0000-0000-0000-000000000600', '00000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-000000000703', '00000000-0000-0000-0000-000000000701',
   '{"address_line": "Calle 1 # 2-3", "municipality": "Medellín"}', 13500, 15000, 1500, 'por_aplicar');
select public.resolver_cambio_de_direccion('00000000-0000-0000-0000-000000000803', 'rechazado', 'Ya hay un domiciliario asignado.', null);
select is(public.buyer_credit_balance('00000000-0000-0000-0000-000000000001'),
  4500::numeric, 'pagado y rechazado: lo pagado vuelve como saldo y la dirección no cambia');

select * from finish();
rollback;
