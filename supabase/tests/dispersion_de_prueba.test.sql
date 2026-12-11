-- Dispersión de prueba: la línea de prueba, una sola viva por cuenta, marcarla
-- pagada (sin aviso de Meteor) o fallida.
-- Migración: 20261215100000_dispersion_de_prueba.sql

begin;
\ir _helpers/fixtures.inc
select plan(10);

insert into public.banks (code, name) values ('0007', 'Banco de prueba') on conflict (code) do nothing;

set local session_replication_role = replica;
insert into public.store_bank_accounts (id, store_id, payment_method, bank_code, account_kind, account_number,
  holder_document_type, holder_document_number, holder_document_dv, holder_name, holder_address,
  authorization_version, status)
values
  ('00000000-0000-0000-0000-00000000ba01', '00000000-0000-0000-0000-000000000101', 'account', '0007', 'savings',
   '12345', '01', '123', '0', 'Ana', 'Medellín', '2026-10-27', 'verified'),
  ('00000000-0000-0000-0000-00000000ba02', '00000000-0000-0000-0000-000000000102', 'account', '0007', 'savings',
   '67890', '01', '456', '0', 'Beto', 'Medellín', '2026-10-27', 'verified');
set local session_replication_role = origin;

insert into public.orders (id, buyer_id, consecutive)
values ('00000000-0000-0000-0000-00000000b001', '00000000-0000-0000-0000-000000000001', 998701);
insert into public.store_orders (id, order_id, store_id, status)
values ('00000000-0000-0000-0000-00000000b101', '00000000-0000-0000-0000-00000000b001', '00000000-0000-0000-0000-000000000101', 'delivered');

insert into public.payouts (id, status, scheduled_for, approved_at, kind) values
  ('00000000-0000-0000-0000-00000000c001', 'approved', current_date, now(), 'test'),
  ('00000000-0000-0000-0000-00000000c002', 'draft', current_date, null, 'test');

-- --- La línea de prueba
select lives_ok(
  $$ insert into public.payout_items (id, payout_id, store_id, bank_account_id, amount, is_test) values
     ('00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-000000000101', '00000000-0000-0000-0000-00000000ba01', 1, true),
     ('00000000-0000-0000-0000-00000000d002', '00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-000000000102', '00000000-0000-0000-0000-00000000ba02', 1, true) $$,
  'una línea de prueba no lleva pedido ni descuento');
select throws_ok(
  $$ insert into public.payout_items (payout_id, store_order_id, store_id, bank_account_id, amount, is_test) values
     ('00000000-0000-0000-0000-00000000c002', '00000000-0000-0000-0000-00000000b101', '00000000-0000-0000-0000-000000000101', '00000000-0000-0000-0000-00000000ba01', 1, true) $$,
  '23514', null, 'una línea de prueba con pedido no entra');
select throws_ok(
  $$ insert into public.payout_items (payout_id, store_id, bank_account_id, amount) values
     ('00000000-0000-0000-0000-00000000c002', '00000000-0000-0000-0000-000000000101', '00000000-0000-0000-0000-00000000ba01', 1) $$,
  '23514', null, 'una línea normal sin pedido ni descuento sigue sin entrar');
select throws_ok(
  $$ insert into public.payout_items (payout_id, store_id, bank_account_id, amount, is_test) values
     ('00000000-0000-0000-0000-00000000c002', '00000000-0000-0000-0000-000000000101', '00000000-0000-0000-0000-00000000ba01', 1, true) $$,
  '23505', null, 'no puede haber dos pruebas vivas para la misma cuenta');

-- --- Pagada: valida la cuenta, sin aviso de Meteor
select results_eq(
  $$ select store_id, orders, amount from public.marcar_dispersion_pagada('00000000-0000-0000-0000-00000000c001',
       array['00000000-0000-0000-0000-00000000d001']::uuid[], '00000000-0000-0000-0000-000000000003') $$,
  $$ values ('00000000-0000-0000-0000-000000000101'::uuid, 0, 1::numeric) $$,
  'la prueba se marca pagada');
select is((select count(*) from public.whatsapp_events where payout_id = '00000000-0000-0000-0000-00000000c001'),
  0::bigint, 'el pago de prueba no deja aviso de Meteor');

-- --- Fallida
select throws_ok(
  $$ select public.marcar_prueba_fallida('00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-000000000003') $$,
  'P0001', 'prueba_no_marcable', 'una prueba ya pagada no se marca fallida');
select is(public.marcar_prueba_fallida('00000000-0000-0000-0000-00000000d002', '00000000-0000-0000-0000-000000000003'),
  '00000000-0000-0000-0000-00000000ba02'::uuid, 'la fallida devuelve su cuenta, para pedir la corrección');
select is((select count(*) from public.marcar_dispersion_pagada('00000000-0000-0000-0000-00000000c001', null,
       '00000000-0000-0000-0000-000000000003')), 0::bigint, 'una prueba fallida no se marca pagada con «todas»');

-- Ya fallida, la cuenta puede recibir otra prueba.
select lives_ok(
  $$ insert into public.payout_items (payout_id, store_id, bank_account_id, amount, is_test) values
     ('00000000-0000-0000-0000-00000000c002', '00000000-0000-0000-0000-000000000102', '00000000-0000-0000-0000-00000000ba02', 1, true) $$,
  'después de una fallida se puede intentar otra prueba');

select * from finish();
rollback;
