-- Menú del comercio: «Ofertas» es opción propia; «Ventas en Sitio» y «Secciones» apagadas.
-- Migración: 20261218130000_ofertas_fuera_de_secciones.sql

begin;
select plan(4);

select is((select parent_id from public.modules where key = 'offers' and path = '/seller/sales/offers'), null,
  'Ofertas ya no cuelga de Secciones');
select is((select is_active from public.modules where key = 'offers' and path = '/seller/sales/offers'), true,
  'Ofertas sigue activa');
select is((select is_active from public.modules where key = 'insiteSales' and path = '/seller/sales/'), false,
  'Ventas en Sitio queda apagada');
select is((select is_active from public.modules where key = 'sales' and path = '/seller/sales' and parent_id is null), false,
  'Secciones queda apagada');

select * from finish();
rollback;
