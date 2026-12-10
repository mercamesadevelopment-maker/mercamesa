-- El mínimo de compra de cada producto también sale de «Mín. mayorista»
-- (`store_products.wholesale_min_qty`), que es la columna que el comerciante ve
-- en su tabla de productos: el mínimo es el mayor entre ella y `min_order_qty`
-- (`productMinQty`, lib/orders/product-minimum.ts). La vitrina expone las dos.
--
-- Va al final: `create or replace view` no deja cambiar el orden de las columnas.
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
    sp.min_order_qty,
    sp.wholesale_min_qty
   from store_products sp
     join catalog_products cp on cp.id = sp.catalog_product_id
     left join categories c on c.id = cp.category_id
     left join categories pc on pc.id = c.parent_id
     join stores s on s.id = sp.store_id
     left join marketplaces m on m.id = s.marketplace_id
     left join measurement_units mu on mu.id = sp.unit_id
  where sp.is_active and s.is_active;
