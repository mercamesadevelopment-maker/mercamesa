-- Menú del comercio: «Ofertas» sale de «Secciones» y queda como opción propia,
-- en el lugar de «Secciones». «Ventas en Sitio» (/seller/sales) se apaga, y con
-- ella «Secciones», que ya no agrupa nada y llevaría a esa misma pantalla.
-- No se borran: guardan sus permisos y se pueden volver a prender desde
-- Parametrización. En producción «Ventas en Sitio» ya estaba apagado.

update public.modules
set parent_id = null,
    sort_order = 5
where key = 'offers'
  and path = '/seller/sales/offers';

update public.modules
set is_active = false
where (key = 'insiteSales' and path = '/seller/sales/')
   or (key = 'sales' and path = '/seller/sales' and parent_id is null);
