-- Cada persona marca sus recorridos guiados vistos, y solo los suyos.
-- Migración: 20261218120000_recorridos_vistos.sql

begin;
\ir _helpers/fixtures.inc
select plan(4);

select is(
  (select onboarding_seen from public.profiles where id = '00000000-0000-0000-0000-000000000001'),
  '{}'::text[],
  'un perfil empieza sin recorridos vistos');

select pg_temp.como('00000000-0000-0000-0000-000000000001');

update public.profiles set onboarding_seen = array['comprador.bienvenida']
where id = '00000000-0000-0000-0000-000000000001';

-- El extraño no se puede tocar: la política lo deja fuera sin error.
update public.profiles set onboarding_seen = array['comprador.bienvenida']
where id = '00000000-0000-0000-0000-000000000004';

select pg_temp.como_postgres();

select is(
  (select onboarding_seen from public.profiles where id = '00000000-0000-0000-0000-000000000001'),
  array['comprador.bienvenida'],
  'el usuario marca su recorrido visto');

select is(
  (select onboarding_seen from public.profiles where id = '00000000-0000-0000-0000-000000000004'),
  '{}'::text[],
  'no puede marcar los de otro');

select throws_ok(
  $$ update public.profiles set onboarding_seen = null where id = '00000000-0000-0000-0000-000000000001' $$,
  '23502', null, 'nunca queda en null');

select * from finish();
rollback;
