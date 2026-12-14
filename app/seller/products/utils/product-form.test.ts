import { describe, expect, it } from 'vitest';
import type { Product } from '@/features/products/types/product.types';
import { EMPTY_PRODUCT_MINIMUMS, productFormMinimums } from './product-form';

// Lo que arma `useProducts` para un producto sin mayorista: `wsPrice` y `wsMin` traen el relleno.
const sinMayorista = {
  retailPrice: 43000,
  wsPrice: 34400,
  wsMin: 10,
  wholesalePrice: null,
  wholesaleMinQty: null,
  minStock: 1,
} as unknown as Product;

describe('productFormMinimums', () => {
  it('un producto sin mayorista no muestra el 80 % ni el mínimo de 10', () => {
    expect(productFormMinimums(sinMayorista)).toEqual({ wholesalePrice: 0, wholesaleMinQty: 0, minOrderQty: 1 });
  });

  it('muestra lo guardado', () => {
    const conMayorista = { ...sinMayorista, wholesalePrice: 30000, wholesaleMinQty: 20, minStock: 5 } as Product;
    expect(productFormMinimums(conMayorista)).toEqual({ wholesalePrice: 30000, wholesaleMinQty: 20, minOrderQty: 5 });
  });

  it('un producto nuevo arranca sin mínimo mayorista', () => {
    expect(EMPTY_PRODUCT_MINIMUMS.wholesaleMinQty).toBe(0);
  });
});
