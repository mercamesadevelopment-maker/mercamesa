-- En lo que ve la gente se dice «comercio» y «comerciante», no «tienda» ni «tendero».
-- Migración: 20261204110000_terminologia_comercio.sql

begin;
\ir _helpers/fixtures.inc
select plan(4);

select is((select label from public.roles where name = 'seller'), 'Comerciante', 'el rol del vendedor se llama Comerciante');

select is(
  (select count(*)::int from public.roles
    where label ~* 'tiend|tender' or coalesce(description, '') ~* 'tiend|tender'),
  0, 'ningún rol dice tienda ni tendero');

select is(
  (select count(*)::int from public.modules
    where label ~* 'tiend|tender' or coalesce(description, '') ~* 'tiend|tender'),
  0, 'ningún módulo del menú dice tienda ni tendero');

-- Una PQRS vencida deja el aviso con la palabra nueva.
select ok(
  pg_get_functiondef('public.escalate_overdue_pqrs()'::regprocedure) like '%El comercio no respondió%',
  'el aviso de PQRS vencida dice «El comercio»');

select * from finish();
rollback;
