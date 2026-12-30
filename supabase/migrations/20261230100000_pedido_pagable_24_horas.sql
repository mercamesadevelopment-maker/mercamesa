-- Un pedido sin pagar se puede pagar durante 24 horas desde que se creó.
--
-- Antes eran 2 horas desde el último intento de pago. Un comprador que salía de
-- la pasarela, o de la página, perdía «Pagar ahora» al rato y tenía que armar
-- la canasta otra vez. Se cuenta desde la creación para que cada reintento no
-- alargue el plazo sin fin.
--
-- Lo leen el vencimiento (`expire_unpaid_orders`), Mis pedidos
-- (`orders_detail_view`), el reintento con la misma canasta
-- (`findReusableOrderId`) y `zonapagos-inicio`.

create or replace function public.payable_until(o public.orders)
returns timestamp with time zone
language sql
stable
set search_path to 'public'
as $$
  select case
    when o.client_id is null
     and o.status = 'pending'
     and o.payment_status is distinct from 'approved'
     and o.expired_at is null
    then o.created_at + interval '24 hours'
  end;
$$;

-- No se vence un pedido con un pago en curso: si el comprador abrió la
-- pasarela justo antes del plazo, el pago todavía puede aprobarse. Se vence en
-- la siguiente corrida, cuando la sonda lo resuelva.
create or replace function public.expire_unpaid_orders()
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  vencidos uuid[];
begin
  select coalesce(array_agg(id), '{}') into vencidos
  from (
    select o.id
    from public.orders o
    where o.client_id is null
      and o.status = 'pending'
      and o.expired_at is null
      and public.payable_until(o) < now()
      and not exists (
        select 1 from public.store_orders so
        where so.order_id = o.id
          and so.status not in ('pending', 'cancelled')
      )
      and not exists (
        select 1 from public.payments pa
        where pa.order_id = o.id
          and pa.status = 'processing'
      )
    for update skip locked
  ) candidatos;

  if cardinality(vencidos) = 0 then
    return 0;
  end if;

  update public.orders
  set status = 'cancelled', expired_at = now(), updated_at = now()
  where id = any(vencidos);

  update public.store_orders
  set status = 'cancelled', updated_at = now()
  where order_id = any(vencidos)
    and status = 'pending';

  return cardinality(vencidos);
end;
$$;
