-- «Modificar pedido» cancela un pedido sin pagar para devolverlo a la canasta.
-- No es una cancelación para el comprador: no se le manda el aviso de Meteor.
-- `cancelar_pedido_sin_pagar` recibe `p_avisar` (por defecto sí avisa, como
-- antes). Las partes siguen con `aviso_del_pedido`, así que tampoco avisan solas.

drop function public.cancelar_pedido_sin_pagar(uuid, uuid, text, text, text);

create or replace function public.cancelar_pedido_sin_pagar(
  p_order_id uuid,
  p_actor uuid,
  p_reason text,
  p_actor_kind text,
  p_canal text default null,
  p_avisar boolean default true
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

  -- «Modificar pedido» no avisa: el comprador lo devuelve a su canasta para
  -- volver a pagarlo, no lo está cancelando.
  if p_avisar then
    insert into public.whatsapp_events (event_type, order_id, status_to)
    values ('parte_estado', p_order_id, 'cancelled')
    on conflict do nothing;
  end if;
end;
$$;

revoke all on function public.cancelar_pedido_sin_pagar(uuid, uuid, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.cancelar_pedido_sin_pagar(uuid, uuid, text, text, text, boolean) to service_role;
