-- La canasta ya no se vacía al ir a la pasarela: el comprador que vuelve de ZonaPagos
-- porque le faltó algo la encuentra como la dejó. Lo comprado sale de la canasta
-- cuando el pago se aprueba, llegue la aprobación por donde llegue (página de
-- estado, sonda, pago con token, «Pagar» desde Mis órdenes).
--
-- Antes los productos pasaban a `pending` ligados al pedido y se borraban por
-- `order_id`; eso sigue sirviendo para los renglones que quedaron así. Los nuevos
-- se quedan `active` y sin `order_id`: se reconocen por comprador y producto.

create or replace function public.vaciar_canasta_al_aprobar()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.cart_items ci
   where ci.buyer_id = new.buyer_id
     and ci.status = 'active'
     and ci.store_product_id in (
       select oi.store_product_id from public.order_items oi where oi.order_id = new.id
     );
  return null;
end;
$$;

revoke all on function public.vaciar_canasta_al_aprobar() from public, anon, authenticated;

create trigger vaciar_canasta_al_aprobar
after update of payment_status on public.orders
for each row
when (
  new.payment_status = 'approved'
  and old.payment_status is distinct from 'approved'
  and new.client_id is null
)
execute function public.vaciar_canasta_al_aprobar();
