-- Pago al comercio: marcar órdenes de una dispersión aprobada como pagadas, con
-- un aviso por comercio y por clic, y que lo ya aprobado quedó pagado.
-- Migración: 20261214100001_pago_al_comercio.sql

begin;
\ir _helpers/fixtures.inc
select plan(12);

insert into public.banks (code, name) values ('0007', 'Banco de prueba') on conflict (code) do nothing;

-- Una cuenta verificada por comercio. Sin pasar por la verificación: aquí solo
-- importa que la línea tenga cuenta.
set local session_replication_role = replica;
insert into public.store_bank_accounts (id, store_id, payment_method, bank_code, account_kind, account_number,
  holder_document_type, holder_document_number, holder_document_dv, holder_name, holder_address,
  authorization_version, status)
values
  ('00000000-0000-0000-0000-00000000ba01', '00000000-0000-0000-0000-000000000101', 'account', '0007', 'savings',
   '12345', '01', '123', '0', 'Ana', 'Medellín', '2026-10-27', 'verified'),
  ('00000000-0000-0000-0000-00000000ba02', '00000000-0000-0000-0000-000000000102', 'account', '0007', 'savings',
   '67890', '01', '456', '0', 'Beto', 'Medellín', '2026-10-27', 'verified');

-- Un descuento del comercio A por una devolución (sin la devolución: no hace falta aquí).
insert into public.store_charges (id, store_id, refund_id, amount)
values ('00000000-0000-0000-0000-00000000cc01', '00000000-0000-0000-0000-000000000101', gen_random_uuid(), 500);
set local session_replication_role = origin;

insert into public.orders (id, buyer_id, consecutive) values
  ('00000000-0000-0000-0000-00000000b001', '00000000-0000-0000-0000-000000000001', 998901),
  ('00000000-0000-0000-0000-00000000b002', '00000000-0000-0000-0000-000000000001', 998902),
  ('00000000-0000-0000-0000-00000000b003', '00000000-0000-0000-0000-000000000001', 998903);
insert into public.store_orders (id, order_id, store_id, status) values
  ('00000000-0000-0000-0000-00000000b101', '00000000-0000-0000-0000-00000000b001', '00000000-0000-0000-0000-000000000101', 'delivered'),
  ('00000000-0000-0000-0000-00000000b102', '00000000-0000-0000-0000-00000000b002', '00000000-0000-0000-0000-000000000101', 'delivered'),
  ('00000000-0000-0000-0000-00000000b103', '00000000-0000-0000-0000-00000000b003', '00000000-0000-0000-0000-000000000102', 'delivered');

-- Una aprobada (A: dos órdenes y el descuento; B: una orden) y un borrador.
insert into public.payouts (id, status, scheduled_for, approved_at) values
  ('00000000-0000-0000-0000-00000000c001', 'approved', current_date, now()),
  ('00000000-0000-0000-0000-00000000c002', 'draft', current_date, null);
insert into public.payout_items (id, payout_id, store_order_id, store_charge_id, store_id, bank_account_id, amount) values
  ('00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-00000000b101', null,
   '00000000-0000-0000-0000-000000000101', '00000000-0000-0000-0000-00000000ba01', 1000),
  ('00000000-0000-0000-0000-00000000d002', '00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-00000000b102', null,
   '00000000-0000-0000-0000-000000000101', '00000000-0000-0000-0000-00000000ba01', 2000),
  ('00000000-0000-0000-0000-00000000d003', '00000000-0000-0000-0000-00000000c001', null, '00000000-0000-0000-0000-00000000cc01',
   '00000000-0000-0000-0000-000000000101', '00000000-0000-0000-0000-00000000ba01', -500),
  ('00000000-0000-0000-0000-00000000d004', '00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-00000000b103', null,
   '00000000-0000-0000-0000-000000000102', '00000000-0000-0000-0000-00000000ba02', 3000);

create function pg_temp.avisos() returns bigint language sql as $$
  select count(*) from public.whatsapp_events
  where event_type = 'pago_al_comercio' and payout_id = '00000000-0000-0000-0000-00000000c001'
$$;

-- --- Solo con la llave de servicio
select pg_temp.como('00000000-0000-0000-0000-000000000003');
select throws_ok(
  $$ select * from public.marcar_dispersion_pagada('00000000-0000-0000-0000-00000000c001', null, '00000000-0000-0000-0000-000000000003') $$,
  '42501', null, 'desde el navegador no se puede marcar nada');
select pg_temp.como_postgres();

-- --- Un borrador no se marca
select throws_ok(
  $$ select * from public.marcar_dispersion_pagada('00000000-0000-0000-0000-00000000c002', null, '00000000-0000-0000-0000-000000000003') $$,
  'P0001', 'dispersion_no_aprobada', 'un borrador no se marca como pagado');

-- --- Una orden del comercio A
select results_eq(
  $$ select store_id, orders, amount from public.marcar_dispersion_pagada('00000000-0000-0000-0000-00000000c001',
       array['00000000-0000-0000-0000-00000000d001']::uuid[], '00000000-0000-0000-0000-000000000003') $$,
  $$ values ('00000000-0000-0000-0000-000000000101'::uuid, 1, 500::numeric) $$,
  'marca la orden y, con ella, el descuento del comercio');
select ok((select paid_at is not null from public.payout_items where id = '00000000-0000-0000-0000-00000000d003'),
  'el descuento queda pagado con la primera orden');
select ok((select paid_at is null from public.payout_items where id = '00000000-0000-0000-0000-00000000d002'),
  'la otra orden del comercio sigue sin pagar');
select is(pg_temp.avisos(), 1::bigint, 'un aviso para el comercio A');

-- --- Marcar otra vez la misma no hace nada
select is((select count(*) from public.marcar_dispersion_pagada('00000000-0000-0000-0000-00000000c001',
       array['00000000-0000-0000-0000-00000000d001']::uuid[], '00000000-0000-0000-0000-000000000003')),
  0::bigint, 'una orden ya pagada no se vuelve a marcar');
select is(pg_temp.avisos(), 1::bigint, 'ni repite el aviso');

-- --- Todas las que faltan
select results_eq(
  $$ select store_id, orders, amount from public.marcar_dispersion_pagada('00000000-0000-0000-0000-00000000c001', null,
       '00000000-0000-0000-0000-000000000003') order by store_id $$,
  $$ values ('00000000-0000-0000-0000-000000000101'::uuid, 1, 2000::numeric),
            ('00000000-0000-0000-0000-000000000102'::uuid, 1, 3000::numeric) $$,
  '«todas» marca lo que faltaba, por comercio');
select is(pg_temp.avisos(), 3::bigint, 'un aviso por comercio y por clic');
select is((select count(*) from public.payout_items
           where payout_id = '00000000-0000-0000-0000-00000000c001' and paid_at is null), 0::bigint,
  'no queda nada sin pagar');

-- --- El aviso no es de un pedido, pero tiene comercio y dispersión
select throws_ok(
  $$ insert into public.whatsapp_events (event_type) values ('pago_al_comercio') $$,
  '23514', null, 'un aviso sin pedido necesita dispersión y comercio');

select * from finish();
rollback;
