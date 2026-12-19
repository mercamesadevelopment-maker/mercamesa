-- Corre después de la copia de producción (`prod_data.sql`), tanto en la base
-- local (`pnpm db:reset`) como en staging (`pnpm staging:refresh`). Lo que es
-- solo de local —los secretos de Vault de mentira— está en `local.sql`.

-- Las tareas programadas que llaman hacia afuera se apagan. La sonda de pagos
-- apunta a las funciones del proyecto de producción (`call_edge_cron` tiene su
-- URL escrita), y las demás le pegarían a la aplicación cada pocos minutos: la
-- de facturas, sin credenciales de Siigo, agotaría los intentos de cada factura
-- y las dejaría en «failed». Cuando haga falta probar una, se llama a mano:
--   curl -X POST http://localhost:4005/api/siigo/invoices/process -H "Authorization: Bearer local-cron-secret"
-- Las dos que son SQL puro (vencer pedidos sin pagar y escalar PQRS) siguen activas.
select cron.unschedule(jobname)
from cron.job
where jobname in ('sonda', 'pibox_sync', 'siigo_invoices', 'siigo_credit_notes', 'payouts_draft', 'inactive_accounts');

-- Las validaciones de ofertas que `pre.sql` quitó para poder cargar los datos.
-- Mismas definiciones que la migración base.
alter table public.store_offers
  add constraint store_offers_dates_ordered
    check (ends_at is null or ends_at > starts_at) not valid,
  add constraint store_offers_discount_pct_range
    check (discount_pct is null or (discount_pct > 0 and discount_pct < 100)) not valid,
  add constraint store_offers_discount_xor_price
    check ((discount_pct is not null and special_price is null) or (discount_pct is null and special_price is not null)) not valid,
  add constraint store_offers_special_price_positive
    check (special_price is null or special_price > 0) not valid;

comment on constraint store_offers_discount_xor_price on public.store_offers is
  'Una oferta descuenta por porcentaje o fija un precio, nunca ambos ni ninguno.';

-- Los módulos nuevos nacen inactivos para que en producción no aparezcan en el
-- menú antes de que su código esté desplegado. En local y en staging el código
-- nuevo siempre está: se activan todos, o las pantallas nuevas no se verían.
-- Menos los retirados del menú a propósito (20261218130000_ofertas_fuera_de_secciones):
-- «Ventas en Sitio» y «Secciones», del comercio.
update public.modules set is_active = true
where not is_active
  and not (key = 'insiteSales' and path = '/seller/sales/')
  and not (key = 'sales' and path = '/seller/sales' and parent_id is null);

-- La copia no trae `roles` (salen de las migraciones) y se carga sin revisar
-- llaves foráneas: si una migración quitó un rol, sus cuentas llegan apuntando
-- a un rol que no existe. Se borran, como en producción (B2Chat, por ejemplo).
delete from auth.users
where id in (
  select p.id from public.profiles p
  where p.role_id is not null
    and not exists (select 1 from public.roles r where r.id = p.role_id)
);

-- El precio mínimo de compra pasó a `pricing_settings_history`, pero las
-- migraciones corren antes de cargar los datos: lo que traiga la copia en
-- `order_min_price_history` se pasa acá. Se quita cuando se borre esa tabla.
select public.copiar_precio_minimo_al_historial();

-- Los productos exclusivos de un grupo, en cada tienda del grupo, sin publicar,
-- como hizo la migración en producción. Va antes de los códigos.
select public.asignar_productos_de_grupo();

-- Los productos sin código reciben uno generado (`MM-000123`), como hizo la
-- migración en producción. La copia se carga sin triggers, así que acá no lo
-- pone el de `store_products`.
select public.asignar_codigos_faltantes();

-- Cada teléfono en una sola cuenta, como dejó la migración en producción, y el
-- índice único que `pre.sql` quitó para cargar la copia.
select public.limpiar_telefonos_repetidos();
create unique index if not exists profiles_phone_unique on public.profiles (phone) where phone is not null;

-- Identificadores de comercio de la copia, con la misma regla de la migración
-- `identificador_de_comercio` (lo quitó `pre.sql`).
update public.stores
   set slug = btrim(
         regexp_replace(
           lower(translate(btrim(slug), 'áéíóúüñÁÉÍÓÚÜÑàèìòùÀÈÌÒÙ', 'aeiouunaeiouunaeiouaeiou')),
           '[^a-z0-9]+', '-', 'g'),
         '-')
 where slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$';
alter table public.stores drop constraint if exists stores_slug_formato;
alter table public.stores
  add constraint stores_slug_formato check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
