-- Cancelar una línea de un pedido ya pagado.
--
-- El comercio no tiene uno de los productos (o no todo lo pedido): esa línea se
-- cancela, el comprador recibe lo que pagó por ella como saldo a favor, sale la
-- nota crédito por eso y el resto del pedido se despacha.
--
-- La cuenta de la plata llega hecha desde el servidor (`lib/pqrs/refund-amount.ts`),
-- como en las demás devoluciones. La nota crédito la encola el trigger
-- `siigo_credit_note_on_refund`, igual que siempre.

-- ---------------------------------------------------------------------------
-- La devolución por una línea cancelada
-- ---------------------------------------------------------------------------
-- `address_change` es de 20261219100000_cambio_de_direccion.sql, que está en
-- `development` y llega a producción después de este arreglo: se deja admitido
-- desde ya para que el orden en que corran no quite ninguno.
alter table public.order_refunds drop constraint if exists order_refunds_origin_check;
alter table public.order_refunds add constraint order_refunds_origin_check
  check (origin in ('pqrs', 'store_cancel', 'item_cancel', 'address_change'));

comment on column public.order_refunds.origin is
  'pqrs: la aprobó un caso. store_cancel: el comercio canceló su parte (o el pedido) ya pagado. '
  'item_cancel: el comercio canceló una línea (o parte de su cantidad) que no tenía.';

-- ---------------------------------------------------------------------------
-- Cuánto de cada línea se canceló
-- ---------------------------------------------------------------------------
-- Lo leen el comercio y el comprador desde el navegador (`order_items` sí tiene
-- políticas; las devoluciones no), para no empacar ni esperar lo cancelado.
-- Solo lo mueve `create_order_refund`.
alter table public.order_items
  add column cancelled_quantity numeric not null default 0,
  add constraint order_items_cancelado_valido
    check (cancelled_quantity >= 0 and cancelled_quantity <= quantity);

comment on column public.order_items.cancelled_quantity is
  'Cantidad que el comercio canceló porque no la tenía (devolución item_cancel). Lo que se despacha es quantity - cancelled_quantity.';

-- ---------------------------------------------------------------------------
-- create_order_refund: acepta el origen item_cancel
-- ---------------------------------------------------------------------------
-- Igual que en 20261016000200_devolucion_por_cancelacion.sql, salvo:
--   - el origen puede venir en `p->>'origin'`;
--   - una cancelación de línea no se reconoce como reintento por la parte (una
--     parte puede tener varias). El doble abono lo frena CANTIDAD_EXCEDE_PEDIDO;
--   - al cancelar una línea suma su cantidad en `order_items.cancelled_quantity`.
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
  if v_origin in ('store_cancel', 'item_cancel') and v_store_order is null then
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
  -- que ya existe.
  if v_origin = 'pqrs' then
    select id into v_id from public.order_refunds where pqrs_id = v_pqrs;
    if found then
      return v_id;
    end if;
  elsif v_origin = 'store_cancel' then
    select id into v_id from public.order_refunds
     where store_order_id = v_store_order and origin = 'store_cancel';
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
-- Aviso a Meteor: producto_cancelado
-- ---------------------------------------------------------------------------
-- Al comprador, una vez por línea cancelada. `status_to` lleva el id de la
-- devolución: de ahí salen el producto, la cantidad y el saldo al consultar.
alter table public.whatsapp_events drop constraint whatsapp_events_event_type_check;
alter table public.whatsapp_events add constraint whatsapp_events_event_type_check
  check (event_type in (
    'pedido_confirmado', 'parte_estado', 'domicilio_en_camino', 'codigo_recogida', 'domicilio_recogido',
    'traspaso_registrado', 'novedad_traspaso', 'salida_bahia', 'entrega_registrada',
    'pago_al_comercio', 'producto_cancelado'
  ));

create or replace function public.whatsapp_aviso_producto_cancelado() returns trigger
    language plpgsql
    security definer
    set search_path to 'public'
    as $$
begin
  if new.origin = 'item_cancel' then
    insert into whatsapp_events (event_type, order_id, store_order_id, status_to)
    values ('producto_cancelado', new.order_id, new.store_order_id, new.id::text)
    on conflict do nothing;
  end if;
  return new;
end;
$$;

revoke all on function public.whatsapp_aviso_producto_cancelado() from public, anon, authenticated;

create trigger whatsapp_aviso_producto_cancelado
  after insert on public.order_refunds
  for each row execute function public.whatsapp_aviso_producto_cancelado();

-- ---------------------------------------------------------------------------
-- «Mis Órdenes»: el comprador ve lo que el comercio canceló
-- ---------------------------------------------------------------------------
-- Igual que en 20261205100000_domiciliario_propio.sql, con `cancelled_quantity`
-- en cada producto.
create or replace view public.orders_detail_view as
 select o.id as order_id,
    o.buyer_id,
    so.store_id,
    s.name as store_name,
    o.created_at,
    so.status,
    o.payment_status,
    p.payment_method,
    p.payment_method_label,
    da.id as delivery_address_id,
    da.address_line,
    da.neighborhood,
    da.municipality,
    da.department,
    so.subtotal as total,
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'store_product_id', oi.store_product_id,
          'catalog_name', oi.catalog_name,
          'unit_name', oi.unit_name,
          'quantity', oi.quantity,
          'cancelled_quantity', oi.cancelled_quantity,
          'unit_price', oi.unit_price,
          'total_price', oi.total_price,
          'list_unit_price', oi.list_unit_price
        )
      ) filter (where oi.id is not null),
      '[]'::jsonb
    ) as products,
    so.code as order_code,
    o.code as parent_code,
    da.delivery_instructions,
    pu.payable_until,
    coalesce(
      sum((oi.list_unit_price - oi.unit_price) * oi.quantity)
        filter (where oi.list_unit_price > oi.unit_price),
      0
    ) as discount_total,
    o.total as order_total,
    o.subtotal as order_subtotal,
    o.delivery_fee,
    o.service_commission_amount,
    o.messages_amount,
    o.platform_commission_amount,
    o.credit_applied,
    so.id as store_order_id,
    so.split_index,
    (select count(*) from public.store_orders so2 where so2.order_id = o.id)::integer as store_count,
    (select coalesce(round(sum(oi2.total_price * oi2.iva_rate / (1 + oi2.iva_rate))), 0)
       from public.order_items oi2
      where oi2.order_id = o.id) as order_iva_total,
    o.delivery_mode,
    o.store_delivery_fee,
    o.store_delivery_collection
   from public.orders o
     join public.store_orders so on so.order_id = o.id
     join public.stores s on s.id = so.store_id
     left join lateral (
       select p_1.payment_method, p_1.payment_method_label
         from public.payments p_1
        where p_1.order_id = o.id
        order by (p_1.status = 'approved') desc, p_1.created_at desc
        limit 1
     ) p on true
     left join lateral (select public.payable_until(o.*) as payable_until) pu on true
     left join public.delivery_addresses da on da.id = o.delivery_address_id
     left join (
       public.order_items oi
       join public.store_products sp on sp.id = oi.store_product_id
     ) on oi.order_id = o.id and sp.store_id = so.store_id
  group by o.id, o.buyer_id, so.id, so.store_id, s.name, o.created_at, so.status, o.payment_status, p.payment_method,
    p.payment_method_label, da.id, da.address_line, da.neighborhood, da.municipality, da.department,
    da.delivery_instructions, so.subtotal, so.code, o.code, pu.payable_until;
