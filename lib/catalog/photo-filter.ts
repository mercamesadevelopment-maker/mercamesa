/**
 * Filtro por foto del Catálogo Maestro. El estado lo calcula la base
 * (`public.estado_de_foto`, campo calculado de `catalog_products`):
 *
 * - `sin_foto`: sin imagen, o la ruta no tiene archivo; se ve la cajita.
 * - `blanca`: la imagen blanca que se subió para limpiar la vista.
 * - `con_foto`: una foto de verdad.
 */
export const PHOTO_FILTERS = ['sin_foto', 'blanca', 'con_foto'] as const;

export type PhotoFilter = (typeof PHOTO_FILTERS)[number];

export const PHOTO_FILTER_LABELS: Record<PhotoFilter, string> = {
  sin_foto: 'Sin foto',
  blanca: 'Foto en blanco',
  con_foto: 'Con foto real',
};

export function isPhotoFilter(value: unknown): value is PhotoFilter {
  return typeof value === 'string' && (PHOTO_FILTERS as readonly string[]).includes(value);
}
