-- Cuántos comercios de una misma plaza caben en un pedido.
--
-- Estaba fijo en el código (9). Ahora se ajusta en Parametrización → Reglas del
-- pedido. Histórico append-only, como el tiempo para cambiar la dirección: la
-- fila más reciente manda.
create table if not exists public.order_store_limit_history (
  id uuid primary key default gen_random_uuid(),
  max_stores integer not null,
  notes text,
  changed_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  -- Más de 50 es un error de digitación.
  constraint order_store_limit_max_stores_check check (max_stores between 1 and 50)
);

comment on table public.order_store_limit_history is
  'Máximo de comercios por pedido. La fila más reciente es la vigente.';

create index if not exists order_store_limit_history_created_at_idx
  on public.order_store_limit_history (created_at desc);

-- La canasta lo lee desde el navegador, como el pedido mínimo
-- (pricing_settings_history). Nadie escribe desde el navegador: lo hace el
-- servidor después de comprobar el permiso.
alter table public.order_store_limit_history enable row level security;

create policy order_store_limit_select on public.order_store_limit_history
  for select to authenticated using (true);

revoke insert, update, delete on public.order_store_limit_history from anon, authenticated;

insert into public.order_store_limit_history (max_stores, notes)
values (9, 'Valor que estaba fijo en el código.');
