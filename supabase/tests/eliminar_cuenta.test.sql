-- Eliminar la cuenta con saldo a favor: la devolución en dinero descuenta todo el
-- saldo una sola vez, y nadie desde su sesión lee las solicitudes.
-- Migración: 20261221173314_eliminar_cuenta.sql

begin;
\ir _helpers/fixtures.inc
select plan(9);

-- El comprador (…001) con $30.000 a favor.
select public.apply_buyer_credit('00000000-0000-0000-0000-000000000001', 30000, 'adjustment', null, null, 'prueba', null);

insert into public.account_deletion_requests (id, buyer_id, origin, buyer_email)
values ('00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-000000000001', 'comprador', 'comprador@prueba.test');

select throws_ok(
  $$ insert into public.account_deletion_requests (buyer_id, origin)
     values ('00000000-0000-0000-0000-000000000001', 'superadmin') $$,
  '23505', null, 'una sola solicitud abierta por comprador');

select throws_ok(
  $$ select public.registrar_devolucion_de_saldo('00000000-0000-0000-0000-00000000d001', null, '  ') $$,
  'P0001', 'FALTA_REFERENCIA', 'sin referencia no se registra');

select is(
  public.registrar_devolucion_de_saldo('00000000-0000-0000-0000-00000000d001', null, 'TRF-123'),
  30000::numeric, 'devuelve todo el saldo que tenía');
select is(public.buyer_credit_balance('00000000-0000-0000-0000-000000000001'), 0::numeric, 'y el saldo queda en 0');
select results_eq(
  $$ select status, credit_amount, reference from public.account_deletion_requests
     where id = '00000000-0000-0000-0000-00000000d001' $$,
  $$ values ('pagada'::text, 30000::numeric, 'TRF-123'::text) $$,
  'la solicitud queda pagada con el monto y la referencia');
select is(
  (select count(*) from public.buyer_credit_movements
    where buyer_id = '00000000-0000-0000-0000-000000000001' and kind = 'withdrawal' and amount = -30000),
  1::bigint, 'con un movimiento de devolución');

select throws_ok(
  $$ select public.registrar_devolucion_de_saldo('00000000-0000-0000-0000-00000000d001', null, 'TRF-123') $$,
  'P0001', 'SOLICITUD_NO_PENDIENTE', 'registrarla dos veces no devuelve dos veces');

-- Cancelada: el saldo no se toca.
select public.apply_buyer_credit('00000000-0000-0000-0000-000000000004', 5000, 'adjustment', null, null, 'prueba', null);
insert into public.account_deletion_requests (buyer_id, origin, status, cancelled_at, cancel_reason)
values ('00000000-0000-0000-0000-000000000004', 'inactividad', 'cancelada', now(), 'volvió');
select is(public.buyer_credit_balance('00000000-0000-0000-0000-000000000004'), 5000::numeric, 'una solicitud cancelada no toca el saldo');

select pg_temp.como('00000000-0000-0000-0000-000000000001');
select throws_ok($$ select * from public.account_deletion_requests $$, '42501', null, 'el comprador no lee las solicitudes');
select pg_temp.como_postgres();

select * from finish();
rollback;
