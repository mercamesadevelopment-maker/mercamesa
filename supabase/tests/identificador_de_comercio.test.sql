-- El identificador de un comercio es su URL: la base no acepta espacios,
-- mayúsculas ni tildes.
-- Migración: 20261207100000_identificador_de_comercio.sql

begin;
\ir _helpers/fixtures.inc
select plan(4);

select throws_ok(
  $$ update public.stores set slug = 'curcubitaceas ' where id = '00000000-0000-0000-0000-000000000101' $$,
  '23514', null, 'con un espacio al final, no (el caso de producción)');
select throws_ok(
  $$ update public.stores set slug = 'La-Kelly' where id = '00000000-0000-0000-0000-000000000101' $$,
  '23514', null, 'con mayúsculas, no');
select throws_ok(
  $$ update public.stores set slug = 'curcubitáceas' where id = '00000000-0000-0000-0000-000000000101' $$,
  '23514', null, 'con tildes, no');
select lives_ok(
  $$ update public.stores set slug = 'curcubitaceas-prueba-2' where id = '00000000-0000-0000-0000-000000000101' $$,
  'minúsculas, números y guiones, sí');

select * from finish();
rollback;
