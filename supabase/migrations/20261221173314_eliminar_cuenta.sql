-- Eliminar la cuenta de un comprador, con su saldo a favor devuelto antes.
--
-- El comprador puede eliminar su cuenta desde Mi Cuenta. Si tiene saldo a favor,
-- MercaMesa primero le devuelve ese dinero por fuera (a los compradores no se les
-- pide cuenta bancaria), Contabilidad lo registra y recién ahí se suprimen sus
-- datos. Lo mismo cuando el superadmin suprime los datos de alguien con saldo, y
-- cuando el cierre por inactividad llega a una cuenta con saldo: antes se
-- suprimía y el dinero se perdía.
--
-- La supresión en sí sigue siendo `anonymize_buyer` (lib/accounts/anonymize-account.ts).

-- --------------------------------------------------------------------------
-- 1. La solicitud
-- --------------------------------------------------------------------------

create table public.account_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references public.profiles (id) on delete restrict,
  origin text not null check (origin in ('comprador', 'superadmin', 'inactividad')),
  status text not null default 'pendiente_pago'
    check (status in ('pendiente_pago', 'pagada', 'eliminada', 'cancelada')),
  requested_at timestamptz not null default now(),
  requested_by uuid references public.profiles (id) on delete restrict,
  -- Copia del contacto: Contabilidad lo necesita para devolver el dinero, y la
  -- supresión vacía el perfil antes del correo final.
  buyer_name text,
  buyer_email text,
  buyer_phone text,
  -- Lo que se devolvió: el saldo que tenía al registrar la devolución.
  credit_amount numeric(14, 2),
  reference text,
  paid_at timestamptz,
  paid_by uuid references public.profiles (id) on delete restrict,
  deleted_at timestamptz,
  cancelled_at timestamptz,
  cancelled_by uuid references public.profiles (id) on delete restrict,
  cancel_reason text,
  constraint account_deletion_requests_pagada
    check (status in ('pendiente_pago', 'cancelada') or (paid_at is not null and reference is not null)),
  constraint account_deletion_requests_cancelada
    check (status <> 'cancelada' or (cancelled_at is not null and cancel_reason is not null))
);

comment on table public.account_deletion_requests is
  'Solicitudes para eliminar la cuenta de un comprador con saldo a favor: Contabilidad le devuelve el dinero por fuera, lo registra (registrar_devolucion_de_saldo) y la cuenta se suprime. Se conserva después de la supresión como constancia contable de la devolución. Sin políticas: solo el servidor.';

-- Una abierta por comprador: una segunda devolvería el saldo dos veces.
create unique index account_deletion_requests_abierta
  on public.account_deletion_requests (buyer_id)
  where status in ('pendiente_pago', 'pagada');

create index account_deletion_requests_por_fecha on public.account_deletion_requests (requested_at desc);

alter table public.account_deletion_requests enable row level security;
revoke all on table public.account_deletion_requests from anon, authenticated;

-- --------------------------------------------------------------------------
-- 2. El saldo devuelto en dinero
-- --------------------------------------------------------------------------

alter table public.buyer_credit_movements drop constraint buyer_credit_movements_kind_check;
alter table public.buyer_credit_movements add constraint buyer_credit_movements_kind_check
  check (kind in ('refund', 'redemption', 'release', 'reversal', 'adjustment', 'withdrawal'));

-- Descuenta todo el saldo que tenga el comprador en ese momento y deja la
-- solicitud pagada. Todo en una transacción y con el mismo candado del saldo:
-- no se devuelve dos veces ni queda un resto si algo entró en medio.
create function public.registrar_devolucion_de_saldo(p_request uuid, p_by uuid, p_reference text)
returns numeric
    language plpgsql
    security definer
    set search_path to 'public'
    as $$
declare
  r public.account_deletion_requests%rowtype;
  saldo numeric;
begin
  if coalesce(btrim(p_reference), '') = '' then
    raise exception 'FALTA_REFERENCIA' using errcode = 'P0001';
  end if;

  select * into r from public.account_deletion_requests where id = p_request for update;
  if not found then
    raise exception 'SOLICITUD_NO_EXISTE' using errcode = 'P0001';
  end if;
  if r.status <> 'pendiente_pago' then
    raise exception 'SOLICITUD_NO_PENDIENTE' using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('buyer_credit:' || r.buyer_id::text, 0));
  saldo := public.buyer_credit_balance(r.buyer_id);

  if saldo > 0 then
    perform public.apply_buyer_credit(
      r.buyer_id, -saldo, 'withdrawal', null, null,
      'Saldo devuelto en dinero antes de eliminar la cuenta. Ref. ' || btrim(p_reference), p_by
    );
  end if;

  update public.account_deletion_requests
     set status = 'pagada',
         credit_amount = greatest(saldo, 0),
         reference = btrim(p_reference),
         paid_at = now(),
         paid_by = p_by
   where id = p_request;

  return greatest(saldo, 0);
end;
$$;

revoke all on function public.registrar_devolucion_de_saldo(uuid, uuid, text) from public, anon, authenticated;

-- --------------------------------------------------------------------------
-- 3. Códigos y bitácora
-- --------------------------------------------------------------------------

alter table public.verification_codes drop constraint verification_codes_purpose_check;
alter table public.verification_codes add constraint verification_codes_purpose_check check (purpose in
  ('admin_login', 'password_change', 'email_change', 'password_reset', 'signup_email', 'phone_verification',
   'account_deletion'));

alter table public.admin_user_actions drop constraint admin_user_actions_action_check;
alter table public.admin_user_actions add constraint admin_user_actions_action_check
  check (action = any (array[
    'password_reset_sent', 'sessions_revoked', 'data_anonymized',
    'user_deactivated', 'user_reactivated', 'closed_inactive',
    'self_deleted', 'self_deletion_requested'
  ]));
