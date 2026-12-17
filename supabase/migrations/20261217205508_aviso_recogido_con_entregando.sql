-- El aviso `domicilio_recogido` (con el código de entrega del comprador) sale
-- también si la reserva llega a «Entregando» (7) sin haber pasado por «Paquete a
-- bordo» (6).
--
-- Antes salía solo con el 6. Si ese aviso de Pibox se perdía o llegaba después
-- del 7, el comprador no recibía su código por WhatsApp y el mensajero no podía
-- cerrar la entrega. Sigue saliendo una sola vez: del 6 al 7 no se repite (y el
-- índice único de `whatsapp_events` lo respalda).
--
-- `status_cd`: 6 «paquete a bordo», 7 «entregando» (`lib/pibox/constants.ts`).

create or replace function public.whatsapp_aviso_domicilio_recogido() returns trigger
    language plpgsql
    security definer
    set search_path to 'public'
    as $$
declare
  v_order uuid;
begin
  if tg_op = 'UPDATE' and old.status_cd in (6, 7) then
    return new;
  end if;

  v_order := whatsapp_pedido_de_reserva(new.order_id, new.store_order_id);
  if v_order is null then
    return new;
  end if;

  insert into whatsapp_events (event_type, order_id, store_order_id)
  values ('domicilio_recogido', v_order, new.store_order_id)
  on conflict do nothing;
  return new;
end;
$$;

drop trigger whatsapp_aviso_domicilio_recogido on public.pibox_bookings;

create trigger whatsapp_aviso_domicilio_recogido
  after insert or update of status_cd on public.pibox_bookings
  for each row
  when (new.status_cd in (6, 7))
  execute function public.whatsapp_aviso_domicilio_recogido();

revoke all on function public.whatsapp_aviso_domicilio_recogido() from public, anon, authenticated;
