-- Pedido mínimo por producto: cada producto de un comercio puede exigir una
-- cantidad mínima en su unidad (`store_products.min_order_qty`, «se vende desde
-- 20 kg»). La columna ya existía pero no se aplicaba; ahora la aplican la canasta,
-- el servidor al crear el pedido y el MCP.
--
-- Reemplaza al mínimo por comercio de 20261210100000: sus columnas quedan sin uso
-- y se borran en una migración posterior, cuando el código que ya no las lee esté
-- publicado (el código anterior las lee al crear un pedido).

-- 1. La vitrina expone el mínimo. Va al final: `create or replace view` no deja
--    cambiar el orden de las columnas que ya existen.
create or replace view public.vitrina_productos with (security_invoker = true) as
 select sp.id,
    sp.store_id,
    sp.price_per_unit,
    sp.stock,
    sp.is_featured,
    sp.featured_at,
    cp.name as product_name,
    cp.search_text as product_search_text,
    cp.image_url as product_image_url,
    c.name as category_name,
    s.name as store_name,
    s.slug as store_slug,
    s.marketplace_id,
    m.name as marketplace_name,
    mu.abbreviation as unit_abbreviation,
    (exists ( select 1
           from store_offers o
          where o.store_product_id = sp.id and o.status = 'active'::text and o.starts_at <= now() and (o.ends_at is null or o.ends_at >= now()))) as has_active_offer,
    coalesce(pc.name, c.name) as parent_category_name,
    cp.search_phonetic as product_search_phonetic,
    cp.id as catalog_product_id,
    sp.min_order_qty
   from store_products sp
     join catalog_products cp on cp.id = sp.catalog_product_id
     left join categories c on c.id = cp.category_id
     left join categories pc on pc.id = c.parent_id
     join stores s on s.id = sp.store_id
     left join marketplaces m on m.id = s.marketplace_id
     left join measurement_units mu on mu.id = sp.unit_id
  where sp.is_active and s.is_active;

-- 2. Lo que un comercio fijó como peso mínimo pasa a cada uno de sus productos por
--    peso: lo que quería decir era «20 kg de cada producto». Los de kg toman el
--    peso; los de lb, el doble (1 lb = 0,5 kg). Nunca baja un mínimo ya mayor.
--    En una base recién creada no hay comercios y no hace nada.
update public.store_products sp
set min_order_qty = greatest(
      sp.min_order_qty,
      ceil(case lower(mu.abbreviation) when 'lb' then s.min_order_weight_kg * 2 else s.min_order_weight_kg end)
    )
from public.stores s, public.measurement_units mu
where s.id = sp.store_id
  and mu.id = sp.unit_id
  and s.min_order_weight_kg > 0
  and lower(mu.abbreviation) in ('kg', 'lb');

comment on column public.store_products.min_order_qty is
  'Cantidad mínima por pedido, en la unidad del producto («se vende desde 20 kg»). 1 o menos es sin mínimo. La aplican la canasta, createOrder y el MCP (lib/orders/product-minimum.ts).';
comment on column public.stores.min_order_price is 'Sin uso desde 20261211100000 (mínimo por producto). Se borra después.';
comment on column public.stores.min_order_weight_kg is 'Sin uso desde 20261211100000: pasó a store_products.min_order_qty. Se borra después.';
comment on column public.pricing_settings_history.order_min_weight_kg is 'Sin uso desde 20261211100000. Se borra después.';
