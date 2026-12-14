import type { Product } from '@/features/products/types/product.types';

/** Los campos mayoristas y de mínimo del formulario de producto del tendero. */
export type ProductFormMinimums = {
  wholesalePrice: number;
  wholesaleMinQty: number;
  minOrderQty: number;
};

/** Un producto nuevo: sin precio ni mínimo mayorista. 0 se guarda como «sin valor». */
export const EMPTY_PRODUCT_MINIMUMS: ProductFormMinimums = {
  wholesalePrice: 0,
  wholesaleMinQty: 0,
  minOrderQty: 1,
};

/**
 * Lo que muestra el formulario al editar: lo guardado, nada más.
 *
 * Antes salía de `wsPrice` y `wsMin`, que rellenan un producto sin mayorista con el
 * 80 % del precio y un mínimo de 10. El formulario los mostraba como si fueran del
 * producto, y al guardar los escribía: un producto sin mayorista quedaba con precio
 * mayorista y con mínimo de 10.
 */
export function productFormMinimums(p: Product): ProductFormMinimums {
  return {
    wholesalePrice: p.wholesalePrice ?? 0,
    wholesaleMinQty: p.wholesaleMinQty ?? 0,
    minOrderQty: p.minStock || 1,
  };
}
