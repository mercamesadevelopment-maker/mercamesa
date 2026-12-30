-- Pone al día a staging con 20261224100000_cancelar_pedido.sql.
--
-- Ese archivo se editó (66aaf2a) después de que su primera versión ya se había
-- aplicado en staging, y `db push` no vuelve a correr una migración registrada.
-- Staging quedó sin `orders.cancel_actor`, las columnas de cancelación de
-- `store_orders`, `aviso_del_pedido`, el disparador de avisos al día y con
-- `cancelar_pedido_sin_pagar` de tres argumentos; por eso falló
-- 20261230110000_modificar_pedido_sin_aviso.sql.
--
-- Donde ya está todo (producción, local, el CI) esto no cambia nada: las columnas
-- van con `if not exists` y las funciones son las mismas de 20261224100000.

alter table public.orders
  add column if not exists cancel_actor text check (cancel_actor in ('store', 'buyer', 'admin'));
comment on column public.orders.cancel_actor is
  'Quién canceló el pedido completo de una vez: store, buyer o admin. Nulo si se venció o se canceló antes de esta columna.';

alter table public.store_orders
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancelled_by uuid,
  add column if not exists cancel_actor text check (cancel_actor in ('store', 'buyer', 'admin')),
  add column if not exists cancel_reason text;
comment on column public.store_orders.cancelled_at is 'Cuándo se canceló la parte.';
comment on column public.store_orders.cancelled_by is
  'Quién la canceló (profiles.id). Sin llave foránea, como orders.cancelled_by.';
comment on column public.store_orders.cancel_actor is 'Quién la canceló: store, buyer o admin.';
comment on column public.store_orders.cancel_reason is
  'El motivo tal cual lo dijo quien canceló, sin notas del sistema. Lo lee el comprador en el aviso.';

alter table public.store_order_status_history
  add column if not exists aviso_del_pedido boolean not null default false;
comment on column public.store_order_status_history.aviso_del_pedido is
  'La parte se canceló dentro de una cancelación del pedido completo: su aviso va con el del pedido.';

create or replace function public.whatsapp_aviso_estado() returns trigger
    language plpgsql
    security definer
    set search_path to 'public'
    as $$
declare
  v_order uuid;
  v_fulfillment text;
begin
  if new.is_reversal
     or new.status not in ('packing', 'at_collection', 'dispatched', 'delivered', 'cancelled', 'returned') then
    return new;
  end if;

  if new.status = 'cancelled' and new.aviso_del_pedido then
    return new;
  end if;

  select so.order_id, o.fulfillment into v_order, v_fulfillment
  from store_orders so join orders o on o.id = so.order_id
  where so.id = new.store_order_id;

  if v_order is null then
    return new;
  end if;

  if new.status = 'delivered' then
    insert into whatsapp_events (event_type, order_id, store_order_id)
    values ('entrega_registrada', v_order, new.store_order_id)
    on conflict do nothing;
  end if;

  if v_fulfillment = 'consolidated' and new.status = 'delivered' then
    if exists (
      select 1 from store_orders
      where order_id = v_order and status not in ('delivered', 'cancelled', 'returned')
    ) then
      return new;
    end if;
    insert into whatsapp_events (event_type, order_id, status_to)
    values ('parte_estado', v_order, 'delivered')
    on conflict do nothing;
    return new;
  end if;

  insert into whatsapp_events (event_type, order_id, store_order_id, status_to)
  values ('parte_estado', v_order, new.store_order_id, new.status::text)
  on conflict do nothing;
  return new;
end;
$$;

revoke all on function public.whatsapp_aviso_estado() from public, anon, authenticated;

-- La versión vieja, de tres argumentos, solo existe en staging.
drop function if exists public.cancelar_pedido_sin_pagar(uuid, uuid, text);

create or replace function public.cancelar_pedido_sin_pagar(
  p_order_id uuid,
  p_actor uuid,
  p_reason text,
  p_actor_kind text,
  p_canal text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_nota text;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'PEDIDO_NO_EXISTE' using errcode = 'P0001';
  end if;

  if p_actor_kind not in ('buyer', 'admin') then
    raise exception 'ACTOR_INVALIDO' using errcode = 'P0001';
  end if;

  if v_order.payment_status = 'approved' then
    raise exception 'PEDIDO_PAGADO' using errcode = 'P0001';
  end if;

  if v_order.status = 'cancelled' then
    raise exception 'PEDIDO_YA_CANCELADO' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.store_orders so
     where so.order_id = p_order_id and so.status not in ('pending', 'cancelled')
  ) then
    raise exception 'PEDIDO_EN_PROCESO' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.payments pa
     where pa.order_id = p_order_id and pa.status = 'processing'
  ) then
    raise exception 'PAGO_EN_CURSO' using errcode = 'P0001';
  end if;

  update public.orders
     set status = 'cancelled',
         cancelled_at = now(),
         cancelled_by = p_actor,
         cancel_reason = nullif(btrim(coalesce(p_reason, '')), ''),
         cancel_actor = p_actor_kind,
         updated_at = now()
   where id = p_order_id;

  v_nota := 'Pedido sin pagar cancelado'
    || coalesce(': ' || nullif(btrim(coalesce(p_reason, '')), ''), '.')
    || coalesce(' (' || nullif(btrim(coalesce(p_canal, '')), '') || ')', '');

  -- Con `aviso_del_pedido`: el aviso es uno solo, del pedido, abajo.
  insert into public.store_order_status_history (store_order_id, status, notes, changed_by, aviso_del_pedido)
  select so.id, 'cancelled', v_nota, p_actor, true
    from public.store_orders so
   where so.order_id = p_order_id and so.status = 'pending';

  update public.store_orders
     set status = 'cancelled',
         cancelled_at = now(),
         cancelled_by = p_actor,
         cancel_actor = p_actor_kind,
         cancel_reason = nullif(btrim(coalesce(p_reason, '')), ''),
         updated_at = now()
   where order_id = p_order_id and status = 'pending';

  insert into public.whatsapp_events (event_type, order_id, status_to)
  values ('parte_estado', p_order_id, 'cancelled')
  on conflict do nothing;
end;
$$;

revoke all on function public.cancelar_pedido_sin_pagar(uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.cancelar_pedido_sin_pagar(uuid, uuid, text, text, text) to service_role;
