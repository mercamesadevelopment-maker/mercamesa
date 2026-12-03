-- Listas de compras del comprador.
--
-- Cada renglón es un producto de una tienda con su cantidad, igual que la
-- canasta. Una lista se puede compartir por link (`share_token`): quien la abre,
-- con sesión, la ve en solo lectura. Esa lectura la hace el servidor con la
-- llave de servicio después de comprobar el token; no hay política para leer
-- una lista ajena.

create table public.shopping_lists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text not null constraint shopping_lists_nombre check (char_length(btrim(name)) between 1 and 80),
  -- null: no está compartida. Dejar de compartir lo vuelve a null y el link viejo muere.
  share_token text unique,
  -- El pedido del que salió, si salió de uno. Solo informativo.
  source_order_id uuid references public.orders (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.shopping_lists is
  'Listas de compras del comprador. Compartidas por share_token; una ajena solo la lee el servidor.';

create index shopping_lists_owner_id_idx on public.shopping_lists (owner_id);

create table public.shopping_list_items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.shopping_lists (id) on delete cascade,
  store_product_id uuid not null references public.store_products (id) on delete cascade,
  quantity numeric(12, 3) not null constraint shopping_list_items_cantidad check (quantity > 0),
  created_at timestamptz not null default now(),
  constraint shopping_list_items_un_producto unique (list_id, store_product_id)
);

create index shopping_list_items_store_product_id_idx on public.shopping_list_items (store_product_id);

-- Cualquier cambio en los renglones mueve también la fecha de la lista, para
-- ordenar «la más reciente primero».
create function public.tocar_lista_de_compras() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'shopping_lists' then
    new.updated_at := now();
    return new;
  end if;
  update public.shopping_lists set updated_at = now()
  where id = coalesce(new.list_id, old.list_id);
  return null;
end $$;

create trigger shopping_lists_updated_at
before update on public.shopping_lists
for each row execute function public.tocar_lista_de_compras();

create trigger shopping_list_items_toca_lista
after insert or update or delete on public.shopping_list_items
for each row execute function public.tocar_lista_de_compras();

alter table public.shopping_lists enable row level security;
alter table public.shopping_list_items enable row level security;

create policy "El dueño maneja sus listas" on public.shopping_lists
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy "El dueño maneja los renglones de sus listas" on public.shopping_list_items
  for all to authenticated
  using (exists (select 1 from public.shopping_lists l where l.id = list_id and l.owner_id = auth.uid()))
  with check (exists (select 1 from public.shopping_lists l where l.id = list_id and l.owner_id = auth.uid()));

revoke all on public.shopping_lists, public.shopping_list_items from anon;
grant select, insert, update, delete on public.shopping_lists, public.shopping_list_items to authenticated;
grant all on public.shopping_lists, public.shopping_list_items to service_role;
