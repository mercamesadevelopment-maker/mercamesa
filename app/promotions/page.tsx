'use client';

import { useState, useMemo } from 'react';
import { Search } from 'lucide-react';
import { usePublicOffers } from '@/app/marketplaces/hooks/usePublicOffers';
import { usePublicStores } from '@/app/stores/hooks/usePublicStores';
import { OfferCard } from '@/app/marketplaces/components/OfferCard';
import { OfferDetailModal } from '@/app/marketplaces/components/OfferDetailModal';
import { StoreOffer } from '@/features/offers/types/offer.types';
import { fuzzyFilter } from '@/lib/search/fuzzy';
import { PromotionsPageSkeleton } from './components/PromotionsPageSkeleton';

export default function PromotionsPage() {
  const { offers, loading: loadingOffers } = usePublicOffers();
  const { stores, loading: loadingStores } = usePublicStores();

  const [search, setSearch] = useState('');
  const [storeId, setStoreId] = useState<string>('all');

  const [selectedOffer, setSelectedOffer] = useState<StoreOffer | null>(null);

  const filteredOffers = useMemo(() => {
    const deLaTienda = offers.filter(
      (offer) => storeId === 'all' || offer.store_products?.store_id === storeId
    );
    // Tolerante a errores de ortografía, y las que mejor coinciden primero.
    return fuzzyFilter(deLaTienda, search, (offer) => [offer.store_products?.catalog_products?.name, offer.label]);
  }, [offers, search, storeId]);

  const loading = loadingOffers || loadingStores;

  return (
    <div className="p-4 sm:p-6 lg:p-10 max-w-7xl mx-auto space-y-6 sm:space-y-8 pb-24">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <h1 className="text-3xl sm:text-4xl font-display text-mm-g mb-1 sm:mb-2">
            Promociones y Ofertas 🔥
          </h1>
          <p className="text-sm sm:text-base text-mm-txs">
            Ahorra con los mejores descuentos de nuestros comercios asociados.
          </p>
        </div>
      </div>

      {loading ? (
        <PromotionsPageSkeleton />
      ) : (
        <>
      <div data-tour="promociones-buscar" className="space-y-4">
        <div className="flex flex-col lg:flex-row gap-4">
          <div className="relative flex-grow">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4.5 h-4.5 text-mm-txw" />

            <input
              type="text"
              placeholder="Buscar ofertas..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-white border border-mm-crd rounded-full py-2.5 pl-11 pr-4 text-sm outline-none focus:border-mm-g transition-all"
            />
          </div>

          <select
            className="px-4 py-2.5 rounded-full border border-mm-crd text-sm outline-none focus:border-mm-g bg-white"
            value={storeId}
            onChange={(e) => setStoreId(e.target.value)}
          >
            <option value="all">Todos los Comercios</option>

            {stores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {filteredOffers.length > 0 ? (
        // Dos columnas desde móvil: cada tarjeta mide ~165px a 375px, por eso todo lo de adentro se compacta por debajo de `sm`.
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-6">
          {filteredOffers.map((offer, i) => (
            <OfferCard
              key={offer.id}
              offer={offer}
              index={i}
              onClick={() => setSelectedOffer(offer)}
            />
          ))}
        </div>
      ) : (
        <div className="py-20 text-center text-mm-txw bg-mm-gbg/30 rounded-[40px] border border-mm-crd/50">
          <span className="text-4xl mb-4 block">😔</span>

          <p className="font-medium text-mm-g">
            No se encontraron ofertas
          </p>

          <p className="text-sm mt-1">
            Prueba ajustando los filtros de búsqueda
          </p>
        </div>
      )}
        </>
      )}

      <OfferDetailModal
        offer={selectedOffer}
        onClose={() => setSelectedOffer(null)}
      />
    </div>
  );
}
