-- Estado de la foto de un producto del catálogo: sin foto, imagen blanca o foto real.
-- Migración: 20261209100000_estado_de_foto_del_catalogo.sql

begin;
\ir _helpers/fixtures.inc
select plan(6);

insert into storage.buckets (id, name, public) values ('products', 'products', true) on conflict (id) do nothing;

insert into public.catalog_products (id, name, slug, siigo_id, image_url)
values
  ('00000000-0000-0000-0000-000000000a01', 'Sin ruta', 'foto-prueba-1', 'PRUEBAA01', null),
  ('00000000-0000-0000-0000-000000000a02', 'Ruta sin archivo', 'foto-prueba-2', 'PRUEBAA02', 'imgs/prueba/no-existe.jpg'),
  ('00000000-0000-0000-0000-000000000a03', 'Blanca pequeña', 'foto-prueba-3', 'PRUEBAA03', 'imgs/prueba/blanca-1.jpeg'),
  ('00000000-0000-0000-0000-000000000a04', 'Blanca grande', 'foto-prueba-4', 'PRUEBAA04', 'imgs/prueba/blanca-2.jpg'),
  ('00000000-0000-0000-0000-000000000a05', 'Foto real', 'foto-prueba-5', 'PRUEBAA05', 'imgs/prueba/real.jpg');

-- El eTag de Storage llega entre comillas.
insert into storage.objects (bucket_id, name, metadata)
values
  ('products', 'imgs/prueba/blanca-1.jpeg', '{"eTag": "\"b15d63f927e7a1d05790b98672c903f2\""}'),
  ('products', 'imgs/prueba/blanca-2.jpg', '{"eTag": "\"857df932b6dedb032816a1c7ba334e49\""}'),
  ('products', 'imgs/prueba/real.jpg', '{"eTag": "\"1b48a168e890c1a1adfe59d27ab2014a\""}');

select is(
  (select public.estado_de_foto(p) from public.catalog_products p where slug = 'foto-prueba-1'),
  'sin_foto', 'sin ruta es sin foto');
select is(
  (select public.estado_de_foto(p) from public.catalog_products p where slug = 'foto-prueba-2'),
  'sin_foto', 'una ruta cuyo archivo no existe también se ve como la cajita');
select is(
  (select array_agg(public.estado_de_foto(p) order by slug) from public.catalog_products p
   where slug in ('foto-prueba-3', 'foto-prueba-4')),
  array['blanca', 'blanca'], 'las dos versiones de la imagen blanca se reconocen por su contenido');
select is(
  (select public.estado_de_foto(p) from public.catalog_products p where slug = 'foto-prueba-5'),
  'con_foto', 'cualquier otra imagen es foto real');

-- Solo con sesión: el catálogo maestro es del equipo.
select ok(has_function_privilege('authenticated', 'public.estado_de_foto(public.catalog_products)', 'execute'),
  'con sesión se puede usar para filtrar');
select ok(not has_function_privilege('anon', 'public.estado_de_foto(public.catalog_products)', 'execute'),
  'sin sesión no');

select * from finish();
rollback;
