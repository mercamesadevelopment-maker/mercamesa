-- Comercios con domiciliario propio.
--
-- Algunos comercios entregan con su propio domiciliario: MercaMesa no les pide
-- Pibox y el domiciliario no tiene cuenta en la plataforma. El comercio fija el
-- valor del domicilio y decide si lo cobra a través de MercaMesa (va en el total
-- que paga el comprador y se le dispersa completo, sin comisión) o por fuera (el
-- comprador se lo paga al recibir).
--
-- Reglas del negocio:
-- - nunca va en un pedido con otros comercios;
-- - entrega solo en su ciudad (la suya o, si no tiene dirección propia, la de su plaza);
-- - el pedido pasa de «Preparando» a «En camino» y «Entregado», sin «Listo Recogida».

-- ---------------------------------------------------------------------------
-- Configuración del comercio
-- ---------------------------------------------------------------------------
alter table public.stores
  add column own_delivery boolean not null default false,
  add column own_delivery_fee numeric(10,2) not null default 0
    constraint stores_own_delivery_fee_check check (own_delivery_fee >= 0),
  add column own_delivery_collection text not null default 'outside'
    constraint stores_own_delivery_collection_check check (own_delivery_collection in ('mercamesa', 'outside'));

comment on column public.stores.own_delivery is
  'El comercio entrega con su propio domiciliario: no se pide Pibox y su pedido nunca se junta con otros comercios.';
comment on column public.stores.own_delivery_fee is
  'Valor del domicilio del comercio, en pesos. 0 es gratis.';
comment on column public.stores.own_delivery_collection is
  'mercamesa: el comprador lo paga en el total y se le dispersa completo. outside: el comprador se lo paga al recibir.';

-- Con domiciliario propio el comercio es un punto aparte: `sharePickupPoint` y la
-- canasta no lo dejan juntarse con ningún otro. La columna generada no se puede
-- alterar: se recrea con la misma regla y un caso más.
alter table public.stores drop column pickup_group;
alter table public.stores
  add column pickup_group text generated always as (
    case
      when own_delivery then 'propio:' || id::text
      when nullif(btrim(address), '') is null then 'plaza:' || marketplace_id::text
      else 'tienda:' || id::text
    end
  ) stored;

comment on column public.stores.pickup_group is
  'Punto de recogida. Dos comercios pueden ir en el mismo pedido solo si tienen el mismo valor. Con domiciliario propio es único (propio:<id>).';

-- ---------------------------------------------------------------------------
-- Copia en el pedido: cambiar el comercio no afecta los pedidos en curso
-- ---------------------------------------------------------------------------
alter table public.orders
  add column delivery_mode text not null default 'pibox'
    constraint orders_delivery_mode_check check (delivery_mode in ('pibox', 'store')),
  add column store_delivery_fee numeric(10,2)
    constraint orders_store_delivery_fee_check check (store_delivery_fee >= 0),
  add column store_delivery_collection text
    constraint orders_store_delivery_collection_check check (store_delivery_collection in ('mercamesa', 'outside'));

alter table public.orders
  add constraint orders_store_delivery_completo check (
    (delivery_mode = 'pibox' and store_delivery_fee is null and store_delivery_collection is null)
    or (delivery_mode = 'store' and store_delivery_fee is not null and store_delivery_collection is not null
        and fulfillment = 'store')
  );

comment on column public.orders.delivery_mode is
  'pibox: MercaMesa pide el mensajero. store: lo entrega el domiciliario del comercio (sin Pibox).';
comment on column public.orders.store_delivery_fee is
  'Domicilio del comercio. Con store_delivery_collection = mercamesa está dentro de total y se le dispersa al comercio.';
comment on column public.orders.store_delivery_collection is
  'Quién cobra el domicilio del comercio: mercamesa (en el total) u outside (el comprador lo paga al recibir).';

-- «Mis Órdenes»: el comprador ve si lo entrega el comercio y cuánto le paga al
-- recibir. Al final: `create or replace view` no deja mover columnas.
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
