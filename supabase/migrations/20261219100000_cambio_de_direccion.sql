-- =============================================================================
-- Cambio de dirección de un pedido ya pagado
-- =============================================================================
-- El comprador puede cambiar la dirección de entrega durante unos minutos
-- después de pagar (parámetro en Parametrización, 5 por defecto), mientras no
-- haya un domiciliario asignado. Pibox no edita reservas: si ya había una
-- buscando conductor, la aplicación la cancela y pide otra a la dirección nueva.
--
-- El total del pedido no cambia (es lo que se facturó). La diferencia del
-- domicilio va aparte:
--   - si cuesta más, se paga con un intento propio (`payments.address_change_id`)
--     y lleva su factura propia (`siigo_address_change_invoices`);
--   - si cuesta menos, vuelve como saldo a favor con una devolución
--     (`order_refunds.origin = 'address_change'`) y su nota crédito.
-- `orders.address_change_fee` suma lo cobrado por cambios.

-- -----------------------------------------------------------------------------
-- Cuándo se aprobó el pago: el inicio de la ventana
-- -----------------------------------------------------------------------------
alter table public.orders add column if not exists paid_at timestamptz;

comment on column public.orders.paid_at is
  'Cuándo se aprobó el pago del pedido. Lo pone el disparador marcar_pedido_pagado; desde aquí corre la ventana para cambiar la dirección.';

create or replace function public.marcar_pedido_pagado()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.payment_status = 'approved'
     and (tg_op = 'INSERT' or old.payment_status is distinct from 'approved')
     and new.paid_at is null then
    new.paid_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists marcar_pedido_pagado on public.orders;
create trigger marcar_pedido_pagado
  before insert or update of payment_status on public.orders
  for each row execute function public.marcar_pedido_pagado();

-- Los ya pagados: su primer pago aprobado o, si no tienen (saldo a favor), la
-- última actualización del pedido. Solo importa para que la columna no quede
-- vacía: la ventana de esos pedidos ya pasó.
update public.orders o
   set paid_at = coalesce(
         (select min(p.updated_at) from public.payments p where p.order_id = o.id and p.status = 'approved'),
         o.updated_at,
         o.created_at
       )
 where o.payment_status = 'approved' and o.paid_at is null;

-- -----------------------------------------------------------------------------
-- Parámetro: minutos para cambiar la dirección
-- -----------------------------------------------------------------------------
create table if not exists public.address_change_settings_history (
  id uuid primary key default gen_random_uuid(),
  window_minutes integer not null,
  notes text,
  changed_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  -- Más de media hora es un error de digitación: con el domiciliario ya en
  -- camino, cambiar la dirección cancela su viaje.
  constraint address_change_settings_window_check check (window_minutes between 1 and 30)
);

comment on table public.address_change_settings_history is
  'Minutos que tiene el comprador, después de pagar, para cambiar la dirección de entrega. La fila más reciente es la vigente.';

create index if not exists address_change_settings_history_created_at_idx
  on public.address_change_settings_history (created_at desc);

-- Sin políticas: la lee y la escribe el servidor, después de comprobar el permiso.
alter table public.address_change_settings_history enable row level security;

insert into public.address_change_settings_history (window_minutes, notes)
values (5, 'Valor inicial acordado con MercaMesa.');

-- -----------------------------------------------------------------------------
-- Los cambios
-- -----------------------------------------------------------------------------
create table if not exists public.order_address_changes (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  buyer_id uuid not null references public.profiles (id),
  from_address_id uuid references public.delivery_addresses (id),
  to_address_id uuid not null references public.delivery_addresses (id),
  -- La dirección nueva tal como era al pedir el cambio: la que se copia al pedido.
  to_address_snapshot jsonb not null,
  old_fee numeric(12,2) not null,
  new_fee numeric(12,2) not null,
  -- new_fee - old_fee: > 0 se paga, < 0 vuelve como saldo.
  difference numeric(12,2) not null,
  -- pendiente_pago: espera el pago de la diferencia.
  -- por_aplicar:    pagado, o sin nada que pagar; falta aplicarlo.
  -- aplicado:       el pedido ya tiene la dirección nueva.
  -- rechazado:      ya no se podía (llegó un domiciliario): lo pagado volvió como saldo.
  -- vencido:        nunca se pagó.
  status text not null,
  status_note text,
  refund_id uuid references public.order_refunds (id),
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  applied_at timestamptz,
  constraint order_address_changes_status_check
    check (status in ('pendiente_pago', 'por_aplicar', 'aplicado', 'rechazado', 'vencido')),
  constraint order_address_changes_difference_check check (difference = new_fee - old_fee)
);

comment on table public.order_address_changes is
  'Cambios de dirección de un pedido pagado. Los lee y los escribe el servidor (lib/orders/address-change.ts).';

create index if not exists order_address_changes_order_idx on public.order_address_changes (order_id, created_at desc);
create index if not exists order_address_changes_status_idx on public.order_address_changes (status)
  where status in ('pendiente_pago', 'por_aplicar');

-- Uno solo esperando pago por pedido: el nuevo vence al anterior.
create unique index if not exists order_address_changes_un_pendiente
  on public.order_address_changes (order_id) where status = 'pendiente_pago';

alter table public.order_address_changes enable row level security;

-- El intento de pago de una diferencia.
alter table public.payments
  add column if not exists address_change_id uuid references public.order_address_changes (id);

create index if not exists payments_address_change_idx on public.payments (address_change_id)
  where address_change_id is not null;

-- -----------------------------------------------------------------------------
-- La factura de una diferencia
-- -----------------------------------------------------------------------------
-- Cola aparte de `siigo_invoices`, que es una por pedido: varias pantallas y la
-- nota crédito leen esa tabla como «la factura del pedido».
create table if not exists public.siigo_address_change_invoices (
  id uuid primary key default gen_random_uuid(),
  address_change_id uuid not null unique references public.order_address_changes (id) on delete cascade,
  order_id uuid not null references public.orders (id) on delete cascade,
  status text not null default 'pending',
  siigo_invoice_id text,
  siigo_number text,
  stamped boolean not null default false,
  attempts integer not null default 0,
  last_error text,
  request_payload jsonb,
  response_payload jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint siigo_address_change_invoices_status_check
    check (status in ('pending', 'sent', 'failed', 'skipped'))
);

comment on table public.siigo_address_change_invoices is
  'Cola de facturas de Siigo por la diferencia de domicilio de un cambio de dirección. Una por cambio.';

create index if not exists siigo_address_change_invoices_status_idx
  on public.siigo_address_change_invoices (status, attempts);

alter table public.siigo_address_change_invoices enable row level security;

-- El pago aprobado de una diferencia encola su factura y deja el cambio listo
-- para aplicar; el de un pedido sigue como antes.
create or replace function public.enqueue_siigo_invoice()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.address_change_id is not null then
    insert into public.siigo_address_change_invoices (address_change_id, order_id)
    values (new.address_change_id, new.order_id)
    on conflict (address_change_id) do nothing;

    -- También un cambio vencido: el comprador pagó, y aplicarlo o devolverle
    -- la plata lo decide la aplicación.
    update public.order_address_changes
       set status = 'por_aplicar', paid_at = coalesce(paid_at, now())
     where id = new.address_change_id
       and status in ('pendiente_pago', 'vencido');

    return new;
  end if;

  insert into public.siigo_invoices (order_id)
  values (new.order_id)
  on conflict (order_id) do nothing;

  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Devolución a saldo por un cambio de dirección
-- -----------------------------------------------------------------------------
alter table public.order_refunds drop constraint if exists order_refunds_origin_check;
alter table public.order_refunds add constraint order_refunds_origin_check
  check (origin in ('pqrs', 'store_cancel', 'address_change'));

-- -----------------------------------------------------------------------------
-- Aplicar o rechazar un cambio
-- -----------------------------------------------------------------------------
-- Lo llama la aplicación después de resolver el domiciliario con Pibox. En una
-- sola transacción: la dirección del pedido, lo cobrado y el saldo.
--
-- p_resultado:
--   'aplicado'  el pedido pasa a la dirección nueva. Si era más barata, la
--               diferencia vuelve como saldo.
--   'rechazado' el pedido se queda con su dirección. Si la diferencia ya se
--               pagó, vuelve como saldo.
create or replace function public.resolver_cambio_de_direccion(
  p_change uuid,
  p_resultado text,
  p_nota text,
  p_actor uuid
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  c public.order_address_changes%rowtype;
  v_store uuid;
  v_devolver numeric := 0;
  v_cobrado numeric := 0;
  v_refund uuid;
begin
  if p_resultado not in ('aplicado', 'rechazado') then
    raise exception 'RESULTADO_INVALIDO' using errcode = 'P0001';
  end if;

  select * into c from public.order_address_changes where id = p_change for update;
  if not found then
    raise exception 'CAMBIO_NO_EXISTE' using errcode = 'P0002';
  end if;

  -- Reintento: ya lo resolvió otra llamada. Se distingue con «ya_» para que
  -- solo quien lo resolvió cancele y pida el domiciliario en Pibox.
  if c.status in ('aplicado', 'rechazado') then
    return 'ya_' || c.status;
  end if;
  if c.status <> 'por_aplicar' then
    raise exception 'CAMBIO_SIN_PAGAR' using errcode = 'P0001';
  end if;

  perform 1 from public.orders where id = c.order_id for update;

  -- Lo que se cobró por este cambio: la diferencia, si era positiva (ya pagada).
  v_cobrado := greatest(c.difference, 0);

  if p_resultado = 'aplicado' then
    update public.orders
       set delivery_address_id = c.to_address_id,
           delivery_address_snapshot = c.to_address_snapshot,
           address_change_fee = address_change_fee + v_cobrado,
           updated_at = now()
     where id = c.order_id;
    v_devolver := greatest(-c.difference, 0);
  else
    update public.orders
       set address_change_fee = address_change_fee + v_cobrado,
           updated_at = now()
     where id = c.order_id;
    v_devolver := v_cobrado;
  end if;

  if v_devolver > 0 then
    -- La devolución es del pedido completo; la tienda solo cumple con la
    -- columna obligatoria (MercaMesa asume, `liable = 'platform'`).
    select store_id into v_store
      from public.store_orders where order_id = c.order_id
     order by created_at
     limit 1;

    insert into public.order_refunds (
      origin, order_id, store_id, buyer_id, scope,
      products_amount, service_commission_amount, platform_commission_amount,
      messages_amount, delivery_amount, total_amount, liable, method, status, created_by
    ) values (
      'address_change', c.order_id, v_store, c.buyer_id, 'order',
      0, 0, 0, 0, v_devolver, v_devolver, 'platform', 'credit', 'credited', p_actor
    )
    returning id into v_refund;

    perform public.apply_buyer_credit(c.buyer_id, v_devolver, 'refund', v_refund, c.order_id,
      'Diferencia del domicilio por cambio de dirección', p_actor);
  end if;

  update public.order_address_changes
     set status = p_resultado,
         status_note = p_nota,
         refund_id = v_refund,
         applied_at = now()
   where id = c.id;

  return p_resultado;
end;
$$;

revoke all on function public.resolver_cambio_de_direccion(uuid, text, text, uuid) from public, anon, authenticated;
grant execute on function public.resolver_cambio_de_direccion(uuid, text, text, uuid) to service_role;
