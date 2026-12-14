-- Dispersión de prueba: antes de pagarle montos grandes a un comercio, se le
-- envía un pago pequeño (por defecto $1) para comprobar que su cuenta recibe.
--
-- Una cuenta está validada cuando tiene alguna línea de dispersión pagada
-- (`payout_items.paid_at`), sea de prueba o normal. Mientras no lo esté, sus
-- pedidos quedan retenidos (`lib/payouts/build-draft.ts`). Las cuentas que ya
-- recibieron una dispersión quedaron pagadas con 20261214100001_pago_al_comercio.
--
-- Una prueba que no llega se marca fallida y se le pide al comercio corregir la
-- cuenta; la corregida es una fila nueva y necesita su propia prueba.

alter table public.payouts
  add column kind text not null default 'regular'
    constraint payouts_kind_check check (kind in ('regular', 'test'));

comment on column public.payouts.kind is
  '`test`: dispersión de prueba, una línea pequeña por cuenta sin validar. `regular`: pedidos y descuentos.';

alter table public.payout_items
  add column is_test boolean not null default false,
  add column failed_at timestamptz,
  add column failed_by uuid references auth.users (id) on delete set null;

comment on column public.payout_items.is_test is
  'Pago de prueba a la cuenta: sin pedido ni descuento.';
comment on column public.payout_items.failed_at is
  'El pago de prueba no llegó: se le pidió al comercio corregir la cuenta.';

alter table public.payout_items drop constraint payout_items_amount_check;
alter table public.payout_items add constraint payout_items_amount_check check (
  (not is_test and store_charge_id is null and store_order_id is not null and amount > 0)
  or (not is_test and store_charge_id is not null and store_order_id is null and amount < 0)
  or (is_test and store_charge_id is null and store_order_id is null and amount > 0)
);

-- Una sola prueba viva por cuenta. La de una dispersión cancelada se borra con ella.
create unique index payout_items_prueba_activa on public.payout_items (bank_account_id)
  where is_test and failed_at is null;

alter table public.payout_settings_history
  add column test_amount numeric(14, 2) not null default 1
    constraint payout_settings_history_test_amount_check check (test_amount > 0);

comment on column public.payout_settings_history.test_amount is
  'Cuánto se envía en un pago de prueba a una cuenta sin validar.';

-- --------------------------------------------------------------------------
-- Marcar pagadas: también las pruebas, y sin aviso de Meteor para ellas
-- --------------------------------------------------------------------------

create or replace function public.marcar_dispersion_pagada(p_payout uuid, p_items uuid[], p_actor uuid)
returns table (store_id uuid, orders integer, amount numeric)
    language plpgsql
    security definer
    set search_path to 'public'
    as $$
declare
  v_status text;
  v_kind text;
  v_batch uuid := gen_random_uuid();
  v_now timestamptz := now();
begin
  select p.status, p.kind into v_status, v_kind from payouts p where p.id = p_payout for update;
  if v_status is null then
    raise exception 'dispersion_no_existe';
  end if;
  if v_status <> 'approved' then
    raise exception 'dispersion_no_aprobada';
  end if;

  update payout_items pi
     set paid_at = v_now, paid_by = p_actor, paid_batch = v_batch
   where pi.payout_id = p_payout
     and pi.paid_at is null
     and pi.failed_at is null
     and (pi.store_order_id is not null or pi.is_test)
     and (p_items is null or pi.id = any (p_items));

  update payout_items pi
     set paid_at = v_now, paid_by = p_actor, paid_batch = v_batch
   where pi.payout_id = p_payout
     and pi.paid_at is null
     and pi.store_charge_id is not null
     and pi.store_id in (select x.store_id from payout_items x where x.paid_batch = v_batch);

  -- Meteor no tiene plantilla para el pago de prueba: el comercio se entera por la campana.
  if v_kind <> 'test' then
    insert into whatsapp_events (event_type, payout_id, store_id, status_to)
    select distinct 'pago_al_comercio', p_payout, x.store_id, v_batch::text
      from payout_items x
     where x.paid_batch = v_batch
    on conflict do nothing;
  end if;

  return query
    select x.store_id,
           (count(*) filter (where x.store_order_id is not null))::integer,
           sum(x.amount)
      from payout_items x
     where x.paid_batch = v_batch
     group by x.store_id;
end;
$$;

-- --------------------------------------------------------------------------
-- La prueba no llegó
-- --------------------------------------------------------------------------

-- Devuelve la cuenta de la línea, para pedirle al comercio que la corrija.
create function public.marcar_prueba_fallida(p_item uuid, p_actor uuid)
returns uuid
    language plpgsql
    security definer
    set search_path to 'public'
    as $$
declare
  v_cuenta uuid;
begin
  update payout_items pi
     set failed_at = now(), failed_by = p_actor
    from payouts p
   where pi.id = p_item
     and p.id = pi.payout_id
     and p.status = 'approved'
     and pi.is_test
     and pi.paid_at is null
     and pi.failed_at is null
  returning pi.bank_account_id into v_cuenta;

  if v_cuenta is null then
    raise exception 'prueba_no_marcable';
  end if;
  return v_cuenta;
end;
$$;

revoke all on function public.marcar_dispersion_pagada(uuid, uuid[], uuid) from public, anon, authenticated;
grant execute on function public.marcar_dispersion_pagada(uuid, uuid[], uuid) to service_role;
revoke all on function public.marcar_prueba_fallida(uuid, uuid) from public, anon, authenticated;
grant execute on function public.marcar_prueba_fallida(uuid, uuid) to service_role;
