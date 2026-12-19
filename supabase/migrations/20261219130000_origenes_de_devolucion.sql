-- Los cuatro orígenes de una devolución, sin importar el orden en que hayan
-- corrido las migraciones.
--
-- 20261219090000_cancelar_linea_del_pedido.sql (hotfix de `main`) agrega
-- `item_cancel` y 20261219100000_cambio_de_direccion.sql agrega
-- `address_change`. Cada una redefine la restricción: en una base nueva la del
-- cambio de dirección corre de última y quitaría `item_cancel`; en staging, que
-- ya tenía la del cambio de dirección, el hotfix corre después. Esta la deja
-- igual en todos lados.
alter table public.order_refunds drop constraint if exists order_refunds_origin_check;
alter table public.order_refunds add constraint order_refunds_origin_check
  check (origin in ('pqrs', 'store_cancel', 'item_cancel', 'address_change'));
