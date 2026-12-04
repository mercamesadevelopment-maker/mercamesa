-- MercaMesa corrige un dato de una cuenta verificada: fila nueva verificada, la
-- anterior deja de ser vigente y los borradores pasan a la nueva.
-- Migración: 20261206100000_correccion_cuenta_bancaria.sql

begin;
\ir _helpers/fixtures.inc
select plan(10);

-- Quien administra dispersiones: un auxiliar contable de prueba.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000c0a71', 'aux-correccion@prueba.test');
insert into public.profiles (id, email, full_name, role_id, is_active)
select '00000000-0000-0000-0000-0000000c0a71', 'aux-correccion@prueba.test', 'Auxiliar', id, true
from public.roles where name = 'accountant';

-- El banco de la cuenta. En el CI la tabla viene vacía: los bancos salen de la
-- copia de producción, que solo existe en local.
insert into public.banks (code, name) values ('0007', 'Banco de prueba') on conflict (code) do nothing;

-- La cuenta de la tienda A, verificada, con una liquidación aprobada y otra en borrador.
insert into public.store_bank_accounts (id, store_id, payment_method, bank_code, account_kind, account_number,
  holder_document_type, holder_document_number, holder_document_dv, holder_name, holder_address,
  authorization_version)
values ('00000000-0000-0000-0000-00000000ba01', '00000000-0000-0000-0000-000000000101', 'account', '0007', 'savings',
  '12345', '01', '123', '0', 'Ana Pérez', 'Medellín', '2026-10-27');
select pg_temp.como('00000000-0000-0000-0000-0000000c0a71');
update public.store_bank_accounts set status = 'verified' where id = '00000000-0000-0000-0000-00000000ba01';
select pg_temp.como_postgres();

insert into public.orders (id, buyer_id, consecutive) values
  ('00000000-0000-0000-0000-00000000b001', '00000000-0000-0000-0000-000000000001', 998801),
  ('00000000-0000-0000-0000-00000000b002', '00000000-0000-0000-0000-000000000001', 998802);
insert into public.store_orders (id, order_id, store_id, status) values
  ('00000000-0000-0000-0000-00000000b101', '00000000-0000-0000-0000-00000000b001', '00000000-0000-0000-0000-000000000101', 'delivered'),
  ('00000000-0000-0000-0000-00000000b102', '00000000-0000-0000-0000-00000000b002', '00000000-0000-0000-0000-000000000101', 'delivered');
insert into public.payouts (id, status, scheduled_for) values
  ('00000000-0000-0000-0000-00000000c001', 'approved', current_date),
  ('00000000-0000-0000-0000-00000000c002', 'draft', current_date);
insert into public.payout_items (payout_id, store_order_id, store_id, bank_account_id, amount) values
  ('00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-00000000b101', '00000000-0000-0000-0000-000000000101', '00000000-0000-0000-0000-00000000ba01', 1000),
  ('00000000-0000-0000-0000-00000000c002', '00000000-0000-0000-0000-00000000b102', '00000000-0000-0000-0000-000000000101', '00000000-0000-0000-0000-00000000ba01', 2000);

-- El comerciante no corrige por esta vía: registra una cuenta nueva.
select pg_temp.como('00000000-0000-0000-0000-000000000002');
select throws_ok(
  $$ select public.corregir_cuenta_bancaria('00000000-0000-0000-0000-00000000ba01',
       '{"payment_method":"account","bank_code":"0007","account_kind":"savings","account_number":"12346","holder_document_type":"01","holder_document_number":"123","holder_name":"Ana Pérez","holder_address":"Medellín"}', 'x') $$,
  '42501', null, 'un comerciante no corrige por MercaMesa');

select pg_temp.como('00000000-0000-0000-0000-0000000c0a71');
select throws_ok(
  $$ select public.corregir_cuenta_bancaria('00000000-0000-0000-0000-00000000ba01',
       '{"payment_method":"account","bank_code":"0007","account_kind":"savings","account_number":"12346","holder_document_type":"01","holder_document_number":"123","holder_name":"Ana Pérez","holder_address":"Medellín"}', '  ') $$,
  '23514', null, 'sin decir qué se corrigió, no');

select lives_ok(
  $$ select public.corregir_cuenta_bancaria('00000000-0000-0000-0000-00000000ba01',
       '{"payment_method":"account","bank_code":"0007","account_kind":"savings","account_number":"12346","holder_document_type":"01","holder_document_number":"123","holder_name":"Ana Pérez","holder_address":"Medellín"}',
       'El último dígito era 6, según el certificado') $$,
  'el admin corrige');

select pg_temp.como_postgres();
select is((select count(*)::int from public.store_bank_accounts
            where store_id = '00000000-0000-0000-0000-000000000101' and is_current), 1, 'queda una sola vigente');
select is((select account_number from public.store_bank_accounts
            where store_id = '00000000-0000-0000-0000-000000000101' and is_current), '12346', 'la vigente es la corregida');
select is((select status from public.store_bank_accounts
            where store_id = '00000000-0000-0000-0000-000000000101' and is_current), 'verified', 'y queda verificada');
select is((select verified_by from public.store_bank_accounts
            where store_id = '00000000-0000-0000-0000-000000000101' and is_current),
  '00000000-0000-0000-0000-0000000c0a71'::uuid, 'verificada por quien corrigió');
select is((select authorization_version from public.store_bank_accounts
            where store_id = '00000000-0000-0000-0000-000000000101' and is_current),
  '2026-10-27', 'con la autorización que aceptó el comercio');

select is((select bank_account_id from public.payout_items where payout_id = '00000000-0000-0000-0000-00000000c001'),
  '00000000-0000-0000-0000-00000000ba01'::uuid, 'lo aprobado sigue apuntando a la cuenta a la que se pagó');
select isnt((select bank_account_id from public.payout_items where payout_id = '00000000-0000-0000-0000-00000000c002'),
  '00000000-0000-0000-0000-00000000ba01'::uuid, 'el borrador pasa a la corregida');

select * from finish();
rollback;
