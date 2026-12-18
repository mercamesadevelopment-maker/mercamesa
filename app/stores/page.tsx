'use client';
import React, { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { fuzzyFilter } from '@/lib/search/fuzzy';
import { CategoryScroller } from '@/components/ui/category-scroller';
import { usePublicStores } from './hooks/usePublicStores';
import { usePublicMarketplaces } from '@/app/marketplaces/hooks/usePublicMarketplaces';
import { useSession } from '@/features/auth/session-context';
import { useFavorites } from '@/features/favorites/hooks/use-favorites';
import { StoreCard } from './components/StoreCard';
import { StoresPageSkeleton } from './components/StoresPageSkeleton';
import { SalesTypeFilter } from '@/features/stores/components/SalesTypeFilter';
import { matchesSalesType, type SalesTypeFilter as SalesTypeFilterValue } from '@/lib/stores/sales-type';

export default function StoresSectionPage() {
  const session = useSession();
  const { stores, loading: loadingStores, error } = usePublicStores();
  const { marketplaces, loading: loadingPlazas } = usePublicMarketplaces();
  const { isFavorite, toggleFavorite, fetchFavoriteIds } = useFavorites();

  const [search, setSearch] = useState('');
  const [plazaId, setPlazaId] = useState<string>('all');
  const [activeCat, setActiveCat] = useState('Todas');
  const [salesType, setSalesType] = useState<SalesTypeFilterValue>('all');

  useEffect(() => {
    if (session.isLoggedIn) fetchFavoriteIds();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.isLoggedIn]);

  const loading = loadingStores || loadingPlazas;

  /**
   * Las categorías reales de las tiendas listadas.
   *
   * Antes los filtros salían de la DESCRIPCIÓN de cada tienda, y por eso había
   * botones como «Local 24, sector 1». Las categorías viven en
   * `store_category_links` y ya llegan con cada tienda.
   */
  const allCategories = useMemo(() => {
    const nombres = new Set(stores.flatMap((s) => (s.categories ?? []).map((c) => c.name)));
    return ['Todas', ...Array.from(nombres).sort((a, b) => a.localeCompare(b, 'es'))];
  }, [stores]);

  const filteredStores = useMemo(() => {
    const filtradas = stores.filter((s) => {
      const categorias = (s.categories ?? []).map((c) => c.name);
      const matchesPlaza = plazaId === 'all' || s.marketplace_id === plazaId;
      const matchesCat = activeCat === 'Todas' || categorias.includes(activeCat);

      return matchesPlaza && matchesCat && matchesSalesType(s, salesType);
    });
    // Sin tildes y tolerante a errores de ortografía: «lacteos» y «lagteos»
    // encuentran «Lácteos». Los que mejor coinciden, primero.
    return fuzzyFilter(filtradas, search, (s) => [s.name, s.description, ...(s.categories ?? []).map((c) => c.name)]);
  }, [stores, search, plazaId, activeCat, salesType]);

  if (error) return <div className="p-12 text-center text-r">Error: {error}</div>;

  return (
    <div className="p-4 sm:p-6 lg:p-10 max-w-7xl mx-auto space-y-6 sm:space-y-8 animate-fade-up pb-24">
      <div>
        <h1 className="text-3xl sm:text-4xl font-display text-mm-g mb-1 sm:mb-2">Todos los Comercios</h1>
        <p className="text-sm sm:text-base text-mm-txs">Nuestros expertos comerciantes listos para servirte.</p>
      </div>

      {loading ? (
        <StoresPageSkeleton />
      ) : (
        <>

      <div data-tour="comercios-buscar" className="space-y-3 sm:space-y-4">
        <div className="flex flex-col lg:flex-row gap-3 sm:gap-4">
          <div className="relative flex-grow">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4.5 h-4.5 text-mm-txw" />
            {/* text-base en móvil: iOS hace zoom al enfocar campos de menos de 16px. */}
            <input
              type="text"
              enterKeyHint="search"
              placeholder="Buscar comercio o especialidad..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-white border border-mm-crd rounded-full py-2.5 pl-11 pr-4 text-base sm:text-sm outline-none focus:border-mm-g transition-all"
            />
          </div>
          <select
            className="w-full lg:w-auto lg:min-w-56 px-4 py-2.5 rounded-full border border-mm-crd text-base sm:text-sm outline-none focus:border-mm-g bg-white"
            value={plazaId}
            onChange={(e) => setPlazaId(e.target.value)}
          >
            <option value="all">Todas las Plazas</option>
            {marketplaces.map(p => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
          <SalesTypeFilter value={salesType} onChange={setSalesType} className="w-full lg:w-auto" />
        </div>
        <CategoryScroller categories={allCategories} activeCategory={activeCat} onSelect={setActiveCat} />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6">
        {filteredStores.map(store => (
          <StoreCard
            key={store.id}
            store={store}
            isLoggedIn={session.isLoggedIn}
            isFavorite={isFavorite(store.id)}
            onToggleFavorite={() => toggleFavorite(store.id)}
          />
        ))}
      </div>
      {filteredStores.length === 0 && (
        <div className="py-12 sm:py-20 text-center text-mm-txw">
          No encontramos comercios con esos filtros.
        </div>
      )}
        </>
      )}
    </div>
  );
}
