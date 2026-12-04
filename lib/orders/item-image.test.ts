import { beforeAll, describe, expect, it, vi } from 'vitest';

// `supabase-image` lee la URL al cargarse: se fija antes de importarlo.
vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://demo.supabase.co');

let mod: typeof import('./item-image');
beforeAll(async () => {
  mod = await import('./item-image');
});

describe('orderItemImageUrl', () => {
  it('sin ruta no hay foto', () => {
    expect(mod.orderItemImageUrl(null)).toBeNull();
    expect(mod.orderItemImageUrl('')).toBeNull();
  });

  it('con ruta da el derivado thumb del bucket products', () => {
    expect(mod.orderItemImageUrl('imgs/abc/img-1.jpg')).toBe(
      'https://demo.supabase.co/storage/v1/object/public/products/imgs/abc/img-1__thumb.webp'
    );
  });
});

describe('orderItemQtyLabel', () => {
  it('cantidad con su unidad', () => {
    expect(mod.orderItemQtyLabel(2, 'kg')).toBe('2 kg');
    expect(mod.orderItemQtyLabel('1.5', 'lb')).toBe('1,5 lb');
  });

  it('sin unidad guardada dice und', () => {
    expect(mod.orderItemQtyLabel(3, null)).toBe('3 und');
    expect(mod.orderItemQtyLabel(3, '  ')).toBe('3 und');
    expect(mod.orderItemUnit('')).toBe('und');
  });
});

describe('withItemImages', () => {
  it('pone la foto a los que la tienen y deja igual a los demás', () => {
    const fotos = new Map([['sp-1', 'https://foto/1']]);
    const out = mod.withItemImages(
      [
        { store_product_id: 'sp-1', catalog_name: 'Tomate' },
        { store_product_id: 'sp-2', catalog_name: 'Papa' },
        { store_product_id: null, catalog_name: 'Viejo' },
      ],
      fotos
    );
    expect(out.map((p) => p.image_url)).toEqual(['https://foto/1', undefined, undefined]);
    expect(out[1]).not.toHaveProperty('image_url');
  });

  it('sin productos devuelve lista vacía', () => {
    expect(mod.withItemImages(null, new Map())).toEqual([]);
  });
});
