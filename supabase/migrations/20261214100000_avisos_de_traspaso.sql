-- Avisos de traspaso para Meteor: los momentos en que un paquete cambia de manos.
--
-- - `traspaso_registrado`: el patinador recogió la parte en el comercio
--   (`status_to = 'recogida'`) o logística la recibió en la bahía
--   (`status_to = 'recepcion_bahia'`). Va a las dos partes del traspaso.
-- - `novedad_traspaso`: logística marcó que la parte llegó en mal estado. Va al
--   comprador, al comercio, al patinador y a logística.
-- - `salida_bahia`: logística le entregó el pedido al domiciliario. Va a quien
--   lo despachó.
-- - `entrega_registrada`: la parte quedó entregada. Va al equipo de su comercio.
--
-- Como en los demás avisos, la fila guarda solo la referencia; quién recibe y
-- qué dice se arma al consultar (`lib/whatsapp-events/`).

alter table public.whatsapp_events drop constraint whatsapp_events_event_type_check;
alter table public.whatsapp_events add constraint whatsapp_events_event_type_check
  check (event_type in (
    'pedido_confirmado', 'parte_estado', 'domicilio_en_camino', 'codigo_recogida', 'domicilio_recogido',
    'traspaso_registrado', 'novedad_traspaso', 'salida_bahia', 'entrega_registrada'
  ));

-- --------------------------------------------------------------------------
-- Traspasos y novedad de una parte
-- --------------------------------------------------------------------------

create function public.whatsapp_aviso_traspaso() returns trigger
    language plpgsql
    security definer
    set search_path to 'public'
    as $$
begin
  if new.collected_at is not null and old.collected_at is null then
    insert into whatsapp_events (event_type, order_id, store_order_id, status_to)
    values ('traspaso_registrado', new.order_id, new.id, 'recogida')
    on conflict do nothing;
  end if;

  if new.bay_received_at is not null and old.bay_received_at is null then
    insert into whatsapp_events (event_type, order_id, store_order_id, status_to)
    values ('traspaso_registrado', new.order_id, new.id, 'recepcion_bahia')
    on conflict do nothing;
  end if;

  if new.bay_damaged and not old.bay_damaged then
    insert into whatsapp_events (event_type, order_id, store_order_id)
    values ('novedad_traspaso', new.order_id, new.id)
    on conflict do nothing;
  end if;

  return new;
end;
$$;

create trigger whatsapp_aviso_traspaso
  after update of collected_at, bay_received_at, bay_damaged on public.store_orders
  for each row
  execute function public.whatsapp_aviso_traspaso();

-- --------------------------------------------------------------------------
-- Salida de la bahía
-- --------------------------------------------------------------------------

create function public.whatsapp_aviso_salida_bahia() returns trigger
    language plpgsql
    security definer
    set search_path to 'public'
    as $$
begin
  insert into whatsapp_events (event_type, order_id)
  values ('salida_bahia', new.id)
  on conflict do nothing;
  return new;
end;
$$;

create trigger whatsapp_aviso_salida_bahia
  after update of logistics_dispatched_at on public.orders
  for each row
  when (new.logistics_dispatched_at is not null and old.logistics_dispatched_at is null)
  execute function public.whatsapp_aviso_salida_bahia();

-- --------------------------------------------------------------------------
-- Entrega registrada: se suma al aviso de estado
-- --------------------------------------------------------------------------

-- Igual que en 20261104212325_avisos_whatsapp.sql, más `entrega_registrada`: una
-- por parte, también en un pedido de varias tiendas (cada comercio se entera de
-- la suya), mientras que al comprador la entrega se le avisa una sola vez.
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

revoke all on function public.whatsapp_aviso_traspaso() from public, anon, authenticated;
revoke all on function public.whatsapp_aviso_salida_bahia() from public, anon, authenticated;
revoke all on function public.whatsapp_aviso_estado() from public, anon, authenticated;
