-- Cancelar un pedido: el comprador y MercaMesa.
--
-- Hasta acá solo el comercio cancelaba, y solo un pedido ya pagado. Un pedido
-- sin pagar no lo cancelaba nadie: se vencía solo (`expire_unpaid_orders`).
--
-- Ahora:
--   - el comprador cancela un pedido sin pagar, o uno pagado mientras su parte
--     siga en «Confirmado» o «Pagado» (antes de empacar). Lo pagado le queda
--     como saldo a favor: devolución `buyer_cancel`;
--   - el admin y el superadmin cancelan también un pedido sin pagar.
--
-- La cancelación de un pedido pagado sigue pasando por `create_order_refund`
-- desde el servidor (`lib/orders/cancel-store-part.ts`). La de uno sin pagar es
-- `cancelar_pedido_sin_pagar`, abajo.

-- ---------------------------------------------------------------------------
-- Quién canceló y por qué
-- ---------------------------------------------------------------------------
-- `cancelled_by` va sin llave foránea a `profiles` a propósito: una segunda
-- relación entre `orders` y `profiles` vuelve ambiguo todo `orders ( profiles (…) )`
-- de PostgREST, y las consultas que traen al comprador del pedido fallan.
alter table public.orders
  add column cancelled_at timestamptz,
  add column cancelled_by uuid,
  add column cancel_reason text;

comment on column public.orders.cancelled_at is
  'Cuándo se canceló el pedido a mano (comprador o MercaMesa). Un pedido vencido usa expired_at.';
comment on column public.orders.cancelled_by is
  'Quién lo canceló (profiles.id). Sin llave foránea: una segunda relación con profiles rompe los embeds de PostgREST.';
comment on column public.orders.cancel_reason is 'Por qué lo canceló, si lo dijo.';

-- Quién canceló, para el aviso de Meteor: el comercio, el comprador o MercaMesa.
alter table public.orders
  add column cancel_actor text check (cancel_actor in ('store', 'buyer', 'admin'));
comment on column public.orders.cancel_actor is
  'Quién canceló el pedido completo de una vez: store, buyer o admin. Nulo si se venció o se canceló antes de esta columna.';

-- Lo mismo por parte: el aviso de una parte cancelada dice quién y por qué.
alter table public.store_orders
  add column cancelled_at timestamptz,
  add column cancelled_by uuid,
  add column cancel_actor text check (cancel_actor in ('store', 'buyer', 'admin')),
  add column cancel_reason text;
comment on column public.store_orders.cancelled_at is 'Cuándo se canceló la parte.';
comment on column public.store_orders.cancelled_by is
  'Quién la canceló (profiles.id). Sin llave foránea, como orders.cancelled_by.';
comment on column public.store_orders.cancel_actor is 'Quién la canceló: store, buyer o admin.';
comment on column public.store_orders.cancel_reason is
  'El motivo tal cual lo dijo quien canceló, sin notas del sistema. Lo lee el comprador en el aviso.';

-- ---------------------------------------------------------------------------
-- Una cancelación, un aviso
-- ---------------------------------------------------------------------------
-- Al cancelar todo un pedido de varios comercios de una vez, cada parte deja su
-- historial con `aviso_del_pedido` y no genera aviso propio: sale uno solo, del
-- pedido (`store_order_id` nulo). Si no, el comprador recibía un mensaje por
-- comercio por una sola cancelación.
alter table public.store_order_status_history
  add column aviso_del_pedido boolean not null default false;
comment on column public.store_order_status_history.aviso_del_pedido is
  'La parte se canceló dentro de una cancelación del pedido completo: su aviso va con el del pedido.';

-- Igual que en 20261214100000_avisos_de_traspaso.sql, más `aviso_del_pedido`.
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

-- ---------------------------------------------------------------------------
-- La devolución cuando cancela el comprador
-- ---------------------------------------------------------------------------
alter table public.order_refunds drop constraint if exists order_refunds_origin_check;
alter table public.order_refunds add constraint order_refunds_origin_check
  check (origin in ('pqrs', 'store_cancel', 'item_cancel', 'address_change', 'buyer_cancel'));

comment on column public.order_refunds.origin is
  'pqrs: la aprobó un caso. store_cancel: el comercio (o MercaMesa) canceló su parte (o el pedido) ya pagado. '
  'item_cancel: el comercio canceló una línea (o parte de su cantidad) que no tenía. '
  'address_change: diferencia de un cambio de dirección. buyer_cancel: el comprador canceló su parte (o el pedido) ya pagado.';

-- ---------------------------------------------------------------------------
-- create_order_refund: acepta el origen buyer_cancel
-- ---------------------------------------------------------------------------
-- Igual que en 20261221100000_cancelar_linea_del_pedido.sql, salvo que
-- `buyer_cancel` se trata como `store_cancel`: exige la parte y un reintento
-- por la misma parte devuelve la que ya existe (de cualquiera de los dos).
create or replace function public.create_order_refund(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_pqrs uuid := nullif(p->>'pqrs_id', '')::uuid;
  v_origin text := coalesce(
    nullif(p->>'origin', ''),
    case when nullif(p->>'pqrs_id', '') is null then 'store_cancel' else 'pqrs' end
  );
  v_store_order uuid := nullif(p->>'store_order_id', '')::uuid;
  v_order uuid := (p->>'order_id')::uuid;
  v_buyer uuid := (p->>'buyer_id')::uuid;
  v_total numeric := (p->>'total_amount')::numeric;
  v_products numeric := (p->>'products_amount')::numeric;
  v_by uuid := nullif(p->>'created_by', '')::uuid;
  v_order_total numeric;
  v_payment text;
  v_previo numeric;
  item jsonb;
  v_pedida numeric;
  v_devuelta numeric;
begin
  if v_origin in ('store_cancel', 'item_cancel', 'buyer_cancel') and v_store_order is null then
    raise exception 'CANCELACION_SIN_PARTE' using errcode = 'P0001';
  end if;

  -- El candado del pedido va primero: dos devoluciones del mismo pedido se
  -- hacen en fila, y la segunda ve lo que dejó la primera.
  select total, payment_status::text into v_order_total, v_payment
    from public.orders where id = v_order for update;

  if not found then
    raise exception 'PEDIDO_NO_EXISTE' using errcode = 'P0001';
  end if;

  -- Reintento de la misma aprobación o de la misma cancelación: se devuelve la
  -- que ya existe. Una parte se cancela una vez, la cancele quien la cancele.
  if v_origin = 'pqrs' then
    select id into v_id from public.order_refunds where pqrs_id = v_pqrs;
    if found then
      return v_id;
    end if;
  elsif v_origin in ('store_cancel', 'buyer_cancel') then
    select id into v_id from public.order_refunds
     where store_order_id = v_store_order and origin in ('store_cancel', 'buyer_cancel');
    if found then
      return v_id;
    end if;
  end if;

  if v_payment is distinct from 'approved' then
    raise exception 'PEDIDO_SIN_PAGO' using errcode = 'P0001';
  end if;

  select coalesce(sum(total_amount), 0) into v_previo from public.order_refunds where order_id = v_order;
  if v_previo + v_total > v_order_total then
    raise exception 'DEVOLUCION_EXCEDE_PEDIDO' using errcode = 'P0001';
  end if;

  for item in select * from jsonb_array_elements(coalesce(p->'items', '[]'::jsonb)) loop
    select quantity into v_pedida from public.order_items
     where id = (item->>'order_item_id')::uuid and order_id = v_order
     for update;
    if not found then
      raise exception 'PRODUCTO_NO_ES_DEL_PEDIDO' using errcode = 'P0001';
    end if;

    select coalesce(sum(ri.quantity), 0) into v_devuelta
      from public.order_refund_items ri
     where ri.order_item_id = (item->>'order_item_id')::uuid;

    if v_devuelta + (item->>'quantity')::numeric > v_pedida then
      raise exception 'CANTIDAD_EXCEDE_PEDIDO' using errcode = 'P0001';
    end if;
  end loop;

  insert into public.order_refunds (
    pqrs_id, origin, order_id, store_order_id, store_id, buyer_id, scope,
    products_amount, service_commission_amount, platform_commission_amount,
    messages_amount, delivery_amount, total_amount, liable, created_by
  ) values (
    v_pqrs, v_origin, v_order, v_store_order, (p->>'store_id')::uuid, v_buyer, p->>'scope',
    v_products,
    coalesce((p->>'service_commission_amount')::numeric, 0),
    coalesce((p->>'platform_commission_amount')::numeric, 0),
    coalesce((p->>'messages_amount')::numeric, 0),
    coalesce((p->>'delivery_amount')::numeric, 0),
    v_total, p->>'liable', v_by
  )
  returning id into v_id;

  insert into public.order_refund_items (refund_id, order_item_id, quantity, amount)
  select v_id, (i->>'order_item_id')::uuid, (i->>'quantity')::numeric, (i->>'amount')::numeric
    from jsonb_array_elements(coalesce(p->'items', '[]'::jsonb)) i;

  if v_origin = 'item_cancel' then
    update public.order_items oi
       set cancelled_quantity = oi.cancelled_quantity + (i->>'quantity')::numeric
      from jsonb_array_elements(coalesce(p->'items', '[]'::jsonb)) i
     where oi.id = (i->>'order_item_id')::uuid;
  end if;

  perform public.apply_buyer_credit(v_buyer, v_total, 'refund', v_id, v_order, null, v_by);

  -- La tienda solo asume el valor de sus productos, nunca las comisiones. En
  -- una cancelación de la parte no hay nada que descontarle: esa parte nunca se
  -- le va a pagar. En una de línea sí: la parte se le paga por su subtotal, que
  -- incluye lo que no entregó.
  if p->>'liable' = 'store' and v_products > 0 then
    insert into public.store_charges (store_id, store_order_id, refund_id, amount)
    values ((p->>'store_id')::uuid, v_store_order, v_id, v_products);
  end if;

  return v_id;
end;
$$;

revoke all on function public.create_order_refund(jsonb) from public, anon, authenticated;
grant execute on function public.create_order_refund(jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- cancelar_pedido_sin_pagar
-- ---------------------------------------------------------------------------
-- Cancela un pedido que no se ha pagado, con todas sus partes. No hay plata que
-- devolver: el saldo a favor que tenía apartado lo libera `fn_order_credit_guard`
-- al pasar el pedido a `cancelled`.
--
-- No deja si hay un pago en curso en la pasarela (`processing`): el comprador
-- está pagando en ese momento. Si aun así el pago se aprueba después, el pedido
-- vuelve (`fn_confirm_store_orders_on_payment`, abajo), como uno vencido.
--
-- Quién puede (el dueño, un admin) lo decide el servidor antes de llamarla.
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

-- ---------------------------------------------------------------------------
-- Un pago que se aprueba tarde revive el pedido
-- ---------------------------------------------------------------------------
-- Igual que antes, y ahora también si el pedido se canceló sin pagar: la plata
-- nunca queda en un pedido muerto: sus partes vuelven a `confirmed`, como las de
-- uno vencido.
create or replace function public.fn_confirm_store_orders_on_payment()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if NEW.payment_status = 'approved'
     and OLD.payment_status is distinct from 'approved' then

    update public.store_orders
    set status = 'confirmed'
    where order_id = NEW.id
      and (status = 'pending'
           or (status = 'cancelled' and (NEW.expired_at is not null or NEW.cancelled_at is not null)));
  end if;

  return NEW;
end;
$$;

-- ---------------------------------------------------------------------------
-- «Órdenes» pasa a «Pedidos» en el menú
-- ---------------------------------------------------------------------------
update public.modules set label = 'Mis pedidos' where key = 'myOrders';
update public.modules set label = 'Pedidos' where key = 'orders';
update public.modules set description = 'Gestión de pedidos' where key = 'orders' and description = 'Gestión de órdenes';
