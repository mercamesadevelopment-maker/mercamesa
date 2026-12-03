-- En lo que ve la gente, «tienda» pasa a ser «comercio» y «tendero», «comerciante».
--
-- Solo cambian los textos: nombres de roles y módulos en el menú, y los mensajes
-- que arman las funciones. Las claves (`seller`, `store_owner`, `stores`…), las
-- tablas y los comentarios del esquema siguen igual. Lo ya escrito (mensajes de
-- PQRS viejos, notificaciones) se queda como está.

-- ---------------------------------------------------------------------------
-- Roles
-- ---------------------------------------------------------------------------
update public.roles set label = 'Comerciante', description = 'Comerciante / propietario del comercio'
 where name = 'seller';
update public.roles set label = 'Dueño del comercio', description = 'Usuario dueño del comercio'
 where name = 'store_owner';
update public.roles set description = 'Recoge en los comercios de una plaza y lleva los pedidos a la bahía'
 where name = 'runner';
update public.roles set description = 'Consulta pagos, notas crédito y devoluciones, y opera las dispersiones a los comercios'
 where name = 'accountant';

-- ---------------------------------------------------------------------------
-- Módulos (el menú)
-- ---------------------------------------------------------------------------
update public.modules set label = 'Registro de comercio' where key = 'onboarding';
update public.modules set label = 'Comercios', description = 'Gestión de comercios' where key = 'stores';
update public.modules set label = 'Comercios' where key = 'allStores';
update public.modules set description = 'Catálogo de productos por comercio' where key = 'catalog';
update public.modules set label = 'Mi comercio' where key = 'store-settings';
update public.modules set description = 'Casos de los compradores del comercio y solicitudes del comerciante'
 where key = 'seller-pqrs';
update public.modules set description = 'Liquidación de pagos a los comercios y archivo para el banco'
 where key = 'payouts';
update public.modules set description = 'Pedidos de varios comercios que el patinador lleva a la bahía'
 where key = 'runner-orders';
update public.modules set description = 'Pagos, notas crédito, dispersiones a los comercios y devoluciones en dinero'
 where key = 'accounting';

-- ---------------------------------------------------------------------------
-- PQRS vencida: el aviso que queda en el caso
-- ---------------------------------------------------------------------------
create or replace function public.escalate_overdue_pqrs() returns integer
    language plpgsql security definer
    set search_path to 'public'
    as $$
declare
  vencidas integer;
begin
  with vencidos as (
    update public.pqrs
       set status = 'in_review',
           store_response = 'expired'
     where status = 'awaiting_store'
       and store_response_due_at is not null
       and store_response_due_at <= now()
    returning id
  ),
  aviso as (
    insert into public.pqrs_messages (pqrs_id, author_as, body)
    select id, 'system',
           'El comercio no respondió dentro del plazo. El caso pasa a revisión de MercaMesa.'
      from vencidos
    returning 1
  )
  select count(*) into vencidas from aviso;

  return vencidas;
end;
$$;

-- ---------------------------------------------------------------------------
-- Unir un producto propuesto: el error que ve el admin
-- ---------------------------------------------------------------------------
create or replace function public.merge_catalog_product(p_pending uuid, p_target uuid) returns integer
    language plpgsql
    security definer
    set search_path to 'public'
    as $$
declare
  movidos integer;
  choque text;
begin
  if p_pending = p_target then
    raise exception 'No se puede unir un producto consigo mismo' using errcode = 'check_violation';
  end if;

  perform 1 from catalog_products where id = p_pending and review_status = 'pending' for update;
  if not found then
    raise exception 'El producto ya no está en revisión' using errcode = 'no_data_found';
  end if;

  perform 1 from catalog_products where id = p_target and review_status = 'approved' and is_active;
  if not found then
    raise exception 'El producto con el que se une debe estar aprobado y activo' using errcode = 'no_data_found';
  end if;

  select s.name into choque
  from store_products propio
  join store_products existente
    on existente.store_id = propio.store_id and existente.catalog_product_id = p_target
  join stores s on s.id = propio.store_id
  where propio.catalog_product_id = p_pending
  limit 1;

  if choque is not null then
    raise exception 'El comercio "%" ya vende ese producto. Retira uno de los dos antes de unirlos.', choque
      using errcode = 'unique_violation';
  end if;

  update store_products set catalog_product_id = p_target where catalog_product_id = p_pending;
  get diagnostics movidos = row_count;

  delete from catalog_products where id = p_pending;

  return movidos;
end;
$$;
