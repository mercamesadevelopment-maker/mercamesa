-- Pedido mínimo por comercio, en precio y en peso.
--
-- Cada comercio puede fijar su propio mínimo; null es «usa el de MercaMesa»
-- (la fila vigente de pricing_settings_history). Se cumple comercio por
-- comercio: en un pedido de varios comercios, cada parte alcanza el suyo.
-- El peso cuenta solo los productos vendidos por kg o lb (lib/orders/minimum-order.ts).

alter table public.stores
  add column min_order_price numeric,
  add column min_order_weight_kg numeric,
  add constraint stores_min_order_price_check check (min_order_price is null or min_order_price >= 0),
  add constraint stores_min_order_weight_kg_check check (min_order_weight_kg is null or min_order_weight_kg >= 0);

comment on column public.stores.min_order_price is
  'Valor mínimo de los productos de este comercio en un pedido. Null: el de MercaMesa.';
comment on column public.stores.min_order_weight_kg is
  'Peso mínimo (kg, solo productos por kg o lb) de este comercio en un pedido. Null: el de MercaMesa.';

alter table public.pricing_settings_history
  add column order_min_weight_kg numeric,
  add constraint pricing_settings_history_order_min_weight_kg_check
    check (order_min_weight_kg is null or order_min_weight_kg >= 0);

comment on column public.pricing_settings_history.order_min_weight_kg is
  'Peso mínimo de MercaMesa por comercio, para los comercios sin uno propio. Null: sin peso mínimo.';
