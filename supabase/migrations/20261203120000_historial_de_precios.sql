-- Historial de precios por producto de tienda: quién cambió el precio o el
-- precio mayorista, cuándo, y de cuánto a cuánto. Sirve para auditar un cobro
-- equivocado y para revertir un cambio (lib/store-products/price-history.ts).
--
-- Lo registra un disparador, así que queda cualquier camino: la tabla del
-- tendero, el modal, Inventarios del admin, el MCP de Meteor o SQL suelto.

create table public.store_product_price_changes (
  id uuid primary key default gen_random_uuid(),
  store_product_id uuid not null references public.store_products (id) on delete cascade,
  store_id uuid not null references public.stores (id) on delete cascade,
  field text not null check (field in ('price', 'wholesale_price')),
  old_value numeric,
  new_value numeric,
  changed_by uuid references public.profiles (id) on delete set null,
  origin text not null check (origin in ('panel', 'tabla', 'whatsapp', 'reversion', 'sistema')),
  reverts_id uuid references public.store_product_price_changes (id) on delete set null,
  created_at timestamptz not null default now()
);

comment on table public.store_product_price_changes is
  'Cada cambio de precio o precio mayorista de un producto de tienda. Lo escribe el disparador registrar_cambio_de_precio; solo lo lee el servidor.';

create index store_product_price_changes_producto_idx
  on public.store_product_price_changes (store_product_id, created_at desc);
create index store_product_price_changes_tienda_idx
  on public.store_product_price_changes (store_id, created_at desc);

-- Sin políticas: como store_products no tiene RLS, el control es canManageStore
-- en el servidor, que lee con la llave de servicio.
alter table public.store_product_price_changes enable row level security;

-- Columnas «de paso»: el código dice quién y desde dónde cambia el precio, porque
-- el MCP y los scripts escriben con la llave de servicio, sin sesión. El
-- disparador las lee y las deja otra vez en null.
alter table public.store_products
  add column price_changed_by uuid references public.profiles (id) on delete set null,
  add column price_change_origin text;

comment on column public.store_products.price_changed_by is
  'De paso: quién cambia el precio en esta actualización. El disparador la vacía.';
comment on column public.store_products.price_change_origin is
  'De paso: desde dónde se cambia el precio (panel, tabla, whatsapp, reversion). El disparador la vacía.';

create or replace function public.registrar_cambio_de_precio()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := coalesce(auth.uid(), new.price_changed_by);
  v_origen text := coalesce(new.price_change_origin, case when v_actor is null then 'sistema' else 'panel' end);
  v_revierte uuid;
begin
  if v_origen not in ('panel', 'tabla', 'whatsapp', 'reversion', 'sistema') then
    v_origen := 'sistema';
  end if;

  -- Una reversión dice cuál cambio deshace: va en el origen como 'reversion:<id>'.
  if new.price_change_origin like 'reversion:%' then
    v_origen := 'reversion';
    v_revierte := nullif(substr(new.price_change_origin, 11), '')::uuid;
  end if;

  if new.price_per_unit is distinct from old.price_per_unit then
    insert into public.store_product_price_changes
      (store_product_id, store_id, field, old_value, new_value, changed_by, origin, reverts_id)
    values (new.id, new.store_id, 'price', old.price_per_unit, new.price_per_unit, v_actor, v_origen, v_revierte);
  end if;

  if new.wholesale_price is distinct from old.wholesale_price then
    insert into public.store_product_price_changes
      (store_product_id, store_id, field, old_value, new_value, changed_by, origin, reverts_id)
    values (new.id, new.store_id, 'wholesale_price', old.wholesale_price, new.wholesale_price, v_actor, v_origen, v_revierte);
  end if;

  new.price_changed_by := null;
  new.price_change_origin := null;
  return new;
end;
$$;

revoke execute on function public.registrar_cambio_de_precio() from public, anon, authenticated;

create trigger registrar_cambio_de_precio
  before update of price_per_unit, wholesale_price, price_changed_by, price_change_origin
  on public.store_products
  for each row
  execute function public.registrar_cambio_de_precio();
