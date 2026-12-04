import { describe, expect, it } from 'vitest';
import { normalizeStoreSlug, parseStoreSlug, STORE_SLUG_PATTERN } from './store-slug';
import { buildStoreInsert } from './store-create';
import { buildStoreUpdate } from './store-update';

describe('identificador del comercio', () => {
  it('los dos casos de producción quedan como URL válida', () => {
    expect(normalizeStoreSlug('curcubitaceas ')).toBe('curcubitaceas');
    expect(normalizeStoreSlug('La-Kelly')).toBe('la-kelly');
    expect(normalizeStoreSlug('Curcubitáceas [Prueba]')).toBe('curcubitaceas-prueba');
    expect(STORE_SLUG_PATTERN.test(normalizeStoreSlug('  Frutas   Doña Rosa!! '))).toBe(true);
  });

  it('sin letras ni números no hay URL', () => {
    expect('error' in parseStoreSlug('  --  ')).toBe(true);
  });

  it('al crear y al editar se guarda normalizado', () => {
    const alta = buildStoreInsert({ name: 'Curcubitáceas', slug: 'curcubitaceas ', marketplace_id: 'p' } as any, 'id');
    expect('insert' in alta && alta.insert.slug).toBe('curcubitaceas');
    expect(buildStoreUpdate({ slug: 'La-Kelly' }, true)).toMatchObject({ updateData: { slug: 'la-kelly' } });
    expect('error' in buildStoreUpdate({ slug: ' ' }, true)).toBe(true);
  });
});
