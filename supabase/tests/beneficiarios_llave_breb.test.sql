-- La inscripción de las llaves Bre-B en BBVA: solo la mueve el servidor, verificar
-- una llave la deja por inscribir y dejar de usar una llave ya mandada la deja por
-- retirar. Los archivos de beneficiarios no los lee un tendero.
-- Migración: 20261216100000_beneficiarios_llave_breb.sql

begin;
\ir _helpers/fixtures.inc
select plan(14);

-- Como el servidor (la llave de servicio).
create function pg_temp.como_servidor() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
  set local role service_role;
end $$;

-- Quien administra dispersiones: un auxiliar contable de prueba.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000c0a71', 'aux-breb@contabilidad.test');
insert into public.profiles (id, email, full_name, role_id, is_active)
select '00000000-0000-0000-0000-0000000c0a71', 'aux-breb@contabilidad.test', 'Auxiliar de prueba', id, true
from public.roles where name = 'accountant';

-- El tendero de la tienda A registra una llave de celular.
select pg_temp.como('00000000-0000-0000-0000-000000000002');
insert into public.store_bank_accounts (id, store_id, payment_method, breb_key, breb_key_type, holder_document_type,
  holder_document_number, holder_document_dv, holder_name, holder_address, authorization_version, bank_beneficiary_status)
values ('00000000-0000-0000-0000-000000000901', '00000000-0000-0000-0000-000000000101', 'breb', '3001234567', 'celular',
  '01', '123', '0', 'Ana', 'Medellín', '2026-10-27', 'inscrita');

select pg_temp.como_postgres();
select is(
  (select bank_beneficiary_status from public.store_bank_accounts where id = '00000000-0000-0000-0000-000000000901'),
  null, 'al registrarla no nace inscrita, aunque lo mande quien la registra');

select throws_ok(
  $$ insert into public.store_bank_accounts (store_id, payment_method, breb_key, breb_key_type, holder_document_type,
       holder_document_number, holder_document_dv, holder_name, holder_address, authorization_version)
     values ('00000000-0000-0000-0000-000000000102', 'breb', '3001234567', 'correo', '01', '123', '0', 'Ana', 'Medellín', '2026-10-27') $$,
  '23514', null, 'el tipo de llave es celular o identificación');

-- El auxiliar la verifica: queda por inscribir.
select pg_temp.como('00000000-0000-0000-0000-0000000c0a71');
update public.store_bank_accounts set status = 'verified' where id = '00000000-0000-0000-0000-000000000901';
select pg_temp.como_postgres();
select is(
  (select bank_beneficiary_status from public.store_bank_accounts where id = '00000000-0000-0000-0000-000000000901'),
  'por_inscribir', 'verificar una llave la deja por inscribir');

-- Ni el tendero ni quien verifica desde el navegador la marcan inscrita: eso lo lleva el servidor.
select pg_temp.como('00000000-0000-0000-0000-000000000002');
select throws_ok(
  $$ update public.store_bank_accounts set bank_beneficiary_status = 'inscrita'
     where id = '00000000-0000-0000-0000-000000000901' $$,
  '42501', null, 'el tendero no marca su llave como inscrita');

select pg_temp.como('00000000-0000-0000-0000-0000000c0a71');
select throws_ok(
  $$ update public.store_bank_accounts set bank_beneficiary_status = 'inscrita'
     where id = '00000000-0000-0000-0000-000000000901' $$,
  '42501', null, 'tampoco quien verifica, desde el navegador');

select pg_temp.como_servidor();
select lives_ok(
  $$ update public.store_bank_accounts set bank_beneficiary_status = 'inscrita'
     where id = '00000000-0000-0000-0000-000000000901' $$,
  'el servidor sí, al confirmar el archivo');

-- La tienda registra otra cuenta: baja la vigente, y la llave inscrita queda por retirar.
select pg_temp.como('00000000-0000-0000-0000-000000000002');
update public.store_bank_accounts set is_current = false where id = '00000000-0000-0000-0000-000000000901';
select pg_temp.como_postgres();
select is(
  (select bank_beneficiary_status from public.store_bank_accounts where id = '00000000-0000-0000-0000-000000000901'),
  'por_retirar', 'dejar de usar una llave inscrita la deja por retirar');

-- Una llave por inscribir que se reemplaza antes de mandarla no queda en nada.
select pg_temp.como('00000000-0000-0000-0000-000000000002');
insert into public.store_bank_accounts (id, store_id, payment_method, breb_key, breb_key_type, holder_document_type,
  holder_document_number, holder_document_dv, holder_name, holder_address, authorization_version)
values ('00000000-0000-0000-0000-000000000902', '00000000-0000-0000-0000-000000000101', 'breb', '123', 'identificacion',
  '01', '123', '0', 'Ana', 'Medellín', '2026-10-27');
select pg_temp.como('00000000-0000-0000-0000-0000000c0a71');
update public.store_bank_accounts set status = 'verified' where id = '00000000-0000-0000-0000-000000000902';
select pg_temp.como('00000000-0000-0000-0000-000000000002');
update public.store_bank_accounts set is_current = false where id = '00000000-0000-0000-0000-000000000902';
select pg_temp.como_postgres();
select is(
  (select bank_beneficiary_status from public.store_bank_accounts where id = '00000000-0000-0000-0000-000000000902'),
  null, 'una llave que nunca se mandó no queda por retirar');

-- Una corrección de MercaMesa (`corregir_cuenta_bancaria`) sobre una llave inscrita.
select pg_temp.como('00000000-0000-0000-0000-000000000002');
insert into public.store_bank_accounts (id, store_id, payment_method, breb_key, breb_key_type, holder_document_type,
  holder_document_number, holder_document_dv, holder_name, holder_address, authorization_version)
values ('00000000-0000-0000-0000-000000000903', '00000000-0000-0000-0000-000000000101', 'breb', '3009998877', 'celular',
  '01', '123', '0', 'Ana Perez', 'Medellín', '2026-10-27');
select pg_temp.como('00000000-0000-0000-0000-0000000c0a71');
update public.store_bank_accounts set status = 'verified' where id = '00000000-0000-0000-0000-000000000903';
select pg_temp.como_servidor();
update public.store_bank_accounts set bank_beneficiary_status = 'inscrita' where id = '00000000-0000-0000-0000-000000000903';

-- Se corrige el nombre del titular, con la misma llave: la nueva hereda la inscripción
-- y la anterior no se da de baja en el banco.
select pg_temp.como('00000000-0000-0000-0000-0000000c0a71');
select public.corregir_cuenta_bancaria('00000000-0000-0000-0000-000000000903',
  '{"payment_method":"breb","breb_key":"3009998877","breb_key_type":"celular","holder_document_type":"01","holder_document_number":"123","holder_document_dv":"0","holder_name":"Ana Pérez Gómez","holder_address":"Medellín"}'::jsonb,
  'Nombre según el certificado') as corregida \gset
select pg_temp.como_postgres();
select is((select bank_beneficiary_status from public.store_bank_accounts where id = :'corregida'),
  'inscrita', 'una corrección con la misma llave hereda la inscripción');
select is((select bank_beneficiary_status from public.store_bank_accounts where id = '00000000-0000-0000-0000-000000000903'),
  null, 'y la anterior no queda por retirar: es la misma llave');
select is((select breb_key_type from public.store_bank_accounts where id = :'corregida'),
  'celular', 'conserva el tipo de llave');

-- Se corrige la llave: la nueva queda por inscribir y la anterior, por retirar.
select pg_temp.como('00000000-0000-0000-0000-0000000c0a71');
select public.corregir_cuenta_bancaria(:'corregida',
  '{"payment_method":"breb","breb_key":"3001112233","breb_key_type":"celular","holder_document_type":"01","holder_document_number":"123","holder_document_dv":"0","holder_name":"Ana Pérez Gómez","holder_address":"Medellín"}'::jsonb,
  'Llave según el certificado') as otra \gset
select pg_temp.como_postgres();
select is((select bank_beneficiary_status from public.store_bank_accounts where id = :'otra'),
  'por_inscribir', 'una corrección con otra llave queda por inscribir');
select is((select bank_beneficiary_status from public.store_bank_accounts where id = :'corregida'),
  'por_retirar', 'y la llave anterior, por retirar en el banco');

-- Los archivos de beneficiarios no los lee un tendero.
insert into public.bank_beneficiary_files (file_name, file_path) values ('BENEFICIARIOS_00001.txt', 'x');
select pg_temp.como('00000000-0000-0000-0000-000000000002');
select is((select count(*) from public.bank_beneficiary_files), 0::bigint, 'un tendero no ve los archivos de beneficiarios');

select pg_temp.como_postgres();
select * from finish();
rollback;
