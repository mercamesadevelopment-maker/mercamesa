-- El identificador de un comercio (`stores.slug`) es su URL pública, y se
-- guardaba tal cual lo escribía el admin. En producción quedaron «curcubitaceas »
-- (con un espacio al final) y «La-Kelly»: la página del comercio buscaba el texto
-- exacto, no lo encontraba y mostraba el error crudo de la base.
--
-- La aplicación ya lo normaliza al guardar (`lib/stores/store-slug.ts`). Acá se
-- arreglan los que ya están guardados, con la misma regla —minúsculas, sin
-- tildes, palabras unidas con guiones—, y la base lo exige desde ahora. Los
-- enlaces viejos siguen sirviendo: la página prueba también con el normalizado.

update public.stores
   set slug = btrim(
         regexp_replace(
           lower(translate(btrim(slug), 'áéíóúüñÁÉÍÓÚÜÑàèìòùÀÈÌÒÙ', 'aeiouunaeiouunaeiouaeiou')),
           '[^a-z0-9]+', '-', 'g'),
         '-')
 where slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$';

alter table public.stores
  add constraint stores_slug_formato check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$');

comment on constraint stores_slug_formato on public.stores is
  'El identificador es la URL del comercio: minúsculas, números y guiones entre palabras.';
