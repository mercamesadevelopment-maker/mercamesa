-- Pago al comercio: MercaMesa marca como pagada cada orden de una dispersión
-- aprobada cuando el banco la pagó, y el comercio recibe un aviso por Meteor.
--
-- Hasta hoy «pagado» era «en una dispersión aprobada»: nadie confirmaba que el
-- banco hubiera pagado. Las líneas de las dispersiones ya aprobadas quedan
-- pagadas en la fecha de aprobación, sin aviso.
--
-- Lo ven el admin, el superadmin y el comercio; el comprador no.

alter table public.payout_items
  add column paid_at timestamptz,
  -- A `auth.users` y no a `profiles`, como `bay_ready_by`.
  add column paid_by uuid references auth.users (id) on delete set null,
  -- Lo marcado en un mismo clic: un aviso por comercio y por clic.
  add column paid_batch uuid;

comment on column public.payout_items.paid_at is
  'Cuándo MercaMesa marcó la línea como pagada por el banco. Lo ven el admin y el comercio, no el comprador.';
comment on column public.payout_items.paid_batch is
  'Lo marcado como pagado en un mismo clic. Es el `status_to` del aviso `pago_al_comercio`.';

create index payout_items_paid_batch_idx on public.payout_items (paid_batch) where paid_batch is not null;

update public.payout_items pi
   set paid_at = p.approved_at
  from public.payouts p
 where p.id = pi.payout_id
   and p.status = 'approved'
   and pi.paid_at is null;

-- --------------------------------------------------------------------------
-- El aviso al comercio no es de un pedido
-- --------------------------------------------------------------------------

alter table public.whatsapp_events
  alter column order_id drop not null,
  add column payout_id uuid references public.payouts (id) on delete cascade,
  add column store_id uuid references public.stores (id) on delete cascade,
  add constraint whatsapp_events_de_pedido_o_de_pago
    check (order_id is not null or (payout_id is not null and store_id is not null));

alter table public.whatsapp_events drop constraint whatsapp_events_event_type_check;
alter table public.whatsapp_events add constraint whatsapp_events_event_type_check
  check (event_type in (
    'pedido_confirmado', 'parte_estado', 'domicilio_en_camino', 'codigo_recogida', 'domicilio_recogido',
    'traspaso_registrado', 'novedad_traspaso', 'salida_bahia', 'entrega_registrada',
    'pago_al_comercio'
  ));

create unique index whatsapp_events_pago_unico on public.whatsapp_events (payout_id, store_id, status_to)
  where payout_id is not null;

-- --------------------------------------------------------------------------
-- Marcar pagadas
-- --------------------------------------------------------------------------

-- `p_items` null marca todas las que faltan. Los descuentos de un comercio
-- (`store_charge_id`) se marcan con su primera orden pagada: el banco le paga
-- una sola línea por comercio, con los descuentos ya restados.
create function public.marcar_dispersion_pagada(p_payout uuid, p_items uuid[], p_actor uuid)
returns table (store_id uuid, orders integer, amount numeric)
    language plpgsql
    security definer
    set search_path to 'public'
    as $$
declare
  v_status text;
  v_batch uuid := gen_random_uuid();
  v_now timestamptz := now();
begin
  select p.status into v_status from payouts p where p.id = p_payout for update;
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
     and pi.store_order_id is not null
     and (p_items is null or pi.id = any (p_items));

  update payout_items pi
     set paid_at = v_now, paid_by = p_actor, paid_batch = v_batch
   where pi.payout_id = p_payout
     and pi.paid_at is null
     and pi.store_charge_id is not null
     and pi.store_id in (select x.store_id from payout_items x where x.paid_batch = v_batch);

  insert into whatsapp_events (event_type, payout_id, store_id, status_to)
  select distinct 'pago_al_comercio', p_payout, x.store_id, v_batch::text
    from payout_items x
   where x.paid_batch = v_batch
  on conflict do nothing;

  return query
    select x.store_id,
           (count(*) filter (where x.store_order_id is not null))::integer,
           sum(x.amount)
      from payout_items x
     where x.paid_batch = v_batch
     group by x.store_id;
end;
$$;

revoke all on function public.marcar_dispersion_pagada(uuid, uuid[], uuid) from public, anon, authenticated;
grant execute on function public.marcar_dispersion_pagada(uuid, uuid[], uuid) to service_role;
