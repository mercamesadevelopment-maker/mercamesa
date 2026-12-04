-- Estado de la foto de un producto del catálogo maestro, para filtrar en
-- Catálogo Maestro (/admin/products) los que necesitan una foto real.
--
-- - `sin_foto`: sin `image_url`, o con una ruta cuyo archivo no está en el
--   bucket `products`. Los dos se ven como la cajita.
-- - `blanca`: la imagen blanca que se subió a muchos productos para limpiar la
--   vista. Se reconoce por su contenido: el `eTag` de Storage es el md5 del
--   archivo (se sube en un solo envío, por URL firmada). Hay dos versiones:
--     b15d63f927e7a1d05790b98672c903f2  480×360, 4.940 bytes
--     857df932b6dedb032816a1c7ba334e49  1920×1080, 116.138 bytes
--   Otra versión de la imagen blanca se agrega aquí, en una migración nueva.
-- - `con_foto`: lo demás.
--
-- Recibe la fila entera: así PostgREST lo trata como un campo calculado de
-- `catalog_products` y se filtra con `estado_de_foto=eq.blanca`.

create or replace function public.estado_de_foto(p public.catalog_products)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when coalesce(p.image_url, '') = '' then 'sin_foto'
    else coalesce(
      (
        select case
          when btrim(o.metadata ->> 'eTag', '"') in (
            'b15d63f927e7a1d05790b98672c903f2',
            '857df932b6dedb032816a1c7ba334e49'
          ) then 'blanca'
          else 'con_foto'
        end
        from storage.objects o
        where o.bucket_id = 'products' and o.name = p.image_url
      ),
      'sin_foto'
    )
  end
$$;

comment on function public.estado_de_foto(public.catalog_products) is
  'sin_foto, blanca (la imagen blanca de relleno) o con_foto. Para el filtro de Catálogo Maestro.';

revoke all on function public.estado_de_foto(public.catalog_products) from public, anon;
grant execute on function public.estado_de_foto(public.catalog_products) to authenticated, service_role;
