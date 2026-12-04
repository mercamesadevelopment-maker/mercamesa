import { describe, expect, it } from 'vitest';
import { isPhotoFilter, PHOTO_FILTER_LABELS, PHOTO_FILTERS } from './photo-filter';

describe('isPhotoFilter', () => {
  it('acepta los tres estados de la base', () => {
    for (const f of PHOTO_FILTERS) expect(isPhotoFilter(f)).toBe(true);
  });

  it('ignora cualquier otro valor que llegue en la URL', () => {
    for (const v of ['', 'blanco', 'SIN_FOTO', 'image_url', null, undefined, 1]) expect(isPhotoFilter(v)).toBe(false);
  });

  it('cada estado tiene su etiqueta', () => {
    expect(Object.keys(PHOTO_FILTER_LABELS).sort()).toEqual([...PHOTO_FILTERS].sort());
  });
});
