'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Loader2, Search, X } from 'lucide-react';
import { usePublicProducts, CONSULTA_INICIAL } from '@/app/products/hooks/usePublicProducts';
import { normalizeText } from '@/lib/utils/text';
import { ProductCard } from './ProductCard';
import { ProductCardSkeleton } from './ProductCardSkeleton';
import { SimilarResultsNotice } from './SimilarResultsNotice';

const RESULTADOS = 8;
const ESPERA_MS = 350;

/**
 * Buscar un producto sin salir de Plazas: la misma búsqueda de /products
 * (tolerante a errores de ortografía, en el servidor), con los primeros
 * resultados aquí y un enlace a todos. Sin texto no pide nada.
 */
export function ProductQuickSearch() {
  const [termino, setTermino] = useState('');
  const { products, total, sugerido, loading, fetchProducts } = usePublicProducts();
  const buscado = normalizeText(termino.trim());

  useEffect(() => {
    if (!buscado) return;
    const t = setTimeout(
      () => fetchProducts({ ...CONSULTA_INICIAL, pageSize: RESULTADOS, search: buscado }),
      ESPERA_MS,
    );
    return () => clearTimeout(t);
  }, [buscado, fetchProducts]);

  // El hook arranca «cargando»; sin búsqueda eso no significa nada.
  const buscando = Boolean(buscado) && loading;
  const sinResultados = Boolean(buscado) && !loading && products.length === 0;

  return (
    <section className="px-4 lg:px-8 max-w-7xl mx-auto pt-8" aria-label="Buscador de productos">
      <div data-tour="buscar-productos" className="relative">
        <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-mm-txw" aria-hidden />
        {/* text-base: iOS hace zoom al enfocar campos de menos de 16px. */}
        <input
          type="search"
          enterKeyHint="search"
          placeholder="¿Qué buscas hoy? Papa, aguacate, queso…"
          aria-label="Buscar productos"
          value={termino}
          onChange={(e) => setTermino(e.target.value)}
          className="w-full bg-white border-2 border-mm-crd rounded-full py-4 pl-14 pr-14 text-base shadow-sm outline-none focus:border-tinta transition-colors [&::-webkit-search-cancel-button]:hidden"
        />
        {buscando ? (
          <Loader2 className="absolute right-5 top-1/2 -translate-y-1/2 w-5 h-5 animate-spin text-mm-txw" aria-hidden />
        ) : (
          termino && (
            <button
              type="button"
              onClick={() => setTermino('')}
              aria-label="Borrar la búsqueda"
              className="absolute right-4 top-1/2 -translate-y-1/2 p-1.5 rounded-full text-mm-txw hover:bg-hueso"
            >
              <X className="w-4 h-4" />
            </button>
          )
        )}
      </div>

      {buscado && (
        <div className="mt-6 space-y-4" aria-live="polite">
          {sugerido && !buscando && <SimilarResultsNotice search={termino} />}

          {buscando && products.length === 0 ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
              {Array.from({ length: 4 }, (_, i) => (
                <ProductCardSkeleton key={i} />
              ))}
            </div>
          ) : sinResultados ? (
            <p className="py-8 text-center text-mm-txw">No se encontraron productos con «{termino.trim()}».</p>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
              {products.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}

          {!buscando && total > products.length && (
            <div className="flex justify-center">
              <Link
                href={`/products?q=${encodeURIComponent(termino.trim())}`}
                className="inline-flex items-center gap-2 rounded-full bg-tinta px-6 py-3 text-sm font-extrabold text-lima hover:bg-tinta-media"
              >
                Ver los {total} resultados <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
