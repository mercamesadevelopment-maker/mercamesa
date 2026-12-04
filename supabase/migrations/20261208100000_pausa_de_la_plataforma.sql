-- Pausa de la plataforma.
--
-- Un superadmin puede apagar MercaMesa ante un evento planeado o no: mejoras,
-- fraude, ciberataque o vacaciones. Mientras está en pausa solo entra el
-- superadmin; todos los demás ven la pantalla `/pausa` con el mensaje público.
--
-- Es un histórico, como los plazos de PQRS: cada encendido o apagado es una
-- fila y la más reciente manda. Así queda quién la apagó, cuándo y por qué.

create table public.platform_pause_history (
  id uuid primary key default gen_random_uuid(),
  paused boolean not null,
  reason text
    constraint platform_pause_history_reason_check
      check (reason in ('mejoras', 'fraude', 'ciberataque', 'vacaciones', 'otro')),
  public_message text,
  expected_back_at timestamptz,
  internal_note text,
  changed_by uuid references public.profiles (id),
  -- clock_timestamp: dos registros en la misma transacción quedan en orden.
  created_at timestamptz not null default clock_timestamp(),
  constraint platform_pause_history_pausa_completa check (
    not paused or (reason is not null and nullif(btrim(public_message), '') is not null)
  )
);

comment on table public.platform_pause_history is
  'Encendidos y apagados de la plataforma. La fila más reciente es el estado vigente. Sin políticas: la lee y escribe el servidor.';
comment on column public.platform_pause_history.public_message is
  'Lo que ve la gente en /pausa. La nota interna nunca sale.';

create index platform_pause_history_created_at_idx on public.platform_pause_history (created_at desc);

-- Sin políticas: nadie la lee con la llave pública ni con una sesión.
alter table public.platform_pause_history enable row level security;
revoke all on public.platform_pause_history from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Estado vigente
-- ---------------------------------------------------------------------------
create or replace function public.plataforma_en_pausa()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select h.paused from public.platform_pause_history h order by h.created_at desc, h.id desc limit 1),
    false
  );
$$;

comment on function public.plataforma_en_pausa() is
  'true si el último registro de platform_pause_history apagó la plataforma.';

-- Lo público del estado: lo usan el proxy y la pantalla de pausa, sin llave de
-- servicio. No devuelve la nota interna ni quién la apagó.
create or replace function public.estado_de_la_plataforma()
returns table (
  paused boolean,
  reason text,
  public_message text,
  expected_back_at timestamptz,
  paused_since timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    coalesce(u.paused, false),
    case when u.paused then u.reason end,
    case when u.paused then u.public_message end,
    case when u.paused then u.expected_back_at end,
    case when u.paused then u.created_at end
  from (select 1) uno
  left join lateral (
    select h.paused, h.reason, h.public_message, h.expected_back_at, h.created_at
      from public.platform_pause_history h
     order by h.created_at desc, h.id desc
     limit 1
  ) u on true;
$$;

comment on function public.estado_de_la_plataforma() is
  'Estado público de la plataforma (en pausa, motivo, mensaje, regreso estimado). Lo puede llamar cualquiera.';

revoke all on function public.plataforma_en_pausa() from public;
revoke all on function public.estado_de_la_plataforma() from public;
grant execute on function public.plataforma_en_pausa() to anon, authenticated, service_role;
grant execute on function public.estado_de_la_plataforma() to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Freno en la base: en pausa no nace ningún pedido, venga por donde venga.
-- ---------------------------------------------------------------------------
create or replace function public.frenar_pedido_en_pausa()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.plataforma_en_pausa() then
    raise exception 'La plataforma está en pausa: no se pueden crear pedidos.'
      using errcode = 'P0001', hint = 'plataforma_en_pausa';
  end if;
  return new;
end;
$$;

create trigger frenar_pedido_en_pausa
  before insert on public.orders
  for each row execute function public.frenar_pedido_en_pausa();
