import { slugify } from '@/lib/catalog-import/slug';

/**
 * El identificador de un comercio (`stores.slug`): es su URL pública,
 * `/stores/<slug>`.
 *
 * Se guardaba tal cual lo escribía el admin, y en producción quedaron
 * «curcubitaceas » (con un espacio al final) y «La-Kelly»: la página del
 * comercio busca el texto exacto, no lo encontraba y mostraba el error crudo de
 * la base. Ahora se normaliza al guardar: minúsculas, sin tildes ni espacios,
 * palabras unidas con guiones. La base lo exige con `stores_slug_formato`.
 */
export const STORE_SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function normalizeStoreSlug(value: unknown): string {
  return slugify(String(value ?? ''));
}

/** El identificador normalizado, o el error si no queda nada con qué armar la URL. */
export function parseStoreSlug(value: unknown): { slug: string } | { error: string } {
  const slug = normalizeStoreSlug(value);
  if (!slug) return { error: 'El identificador del comercio necesita letras o números: es su dirección en la web.' };
  return { slug };
}
