'use client';

import { Search, X } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { OFFER_STATUS_LABELS } from '@/features/offers/utils/offer-display-status';
import { OFFER_STATUS_FILTERS, type OfferStatusFilter } from '@/features/offers/utils/filter-offers';

interface OffersFilterBarProps {
  query: string;
  onQueryChange: (query: string) => void;
  status: OfferStatusFilter;
  onStatusChange: (status: OfferStatusFilter) => void;
  counts: Record<OfferStatusFilter, number>;
}

/** Plural de cada estado para los chips: «Pendientes», «Vencidas». */
const plural = (label: string) => `${label}s`;

/** Búsqueda y filtro por estado de la gestión de ofertas del admin. */
export function OffersFilterBar({ query, onQueryChange, status, onStatusChange, counts }: OffersFilterBarProps) {
  const chips: { value: OfferStatusFilter; label: string }[] = [
    { value: 'all', label: 'Todas' },
    ...OFFER_STATUS_FILTERS.map((s) => ({ value: s, label: plural(OFFER_STATUS_LABELS[s]) })),
  ];

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-mm-txw" />
        <input
          type="search"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Buscar por producto, comercio o etiqueta"
          aria-label="Buscar ofertas"
          className="w-full rounded-2xl border border-mm-crd bg-white py-3 pl-11 pr-10 text-sm outline-none transition-all focus:border-mm-g"
        />
        {query && (
          <button
            type="button"
            onClick={() => onQueryChange('')}
            aria-label="Borrar la búsqueda"
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-mm-txw hover:text-mm-g"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por estado">
        {chips.map((chip) => {
          const activo = status === chip.value;
          return (
            <button
              key={chip.value}
              type="button"
              aria-pressed={activo}
              onClick={() => onStatusChange(chip.value)}
              className={cn(
                'flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition-colors',
                activo ? 'border-mm-g bg-mm-g text-white' : 'border-mm-crd bg-white text-mm-txs hover:border-mm-g/40 hover:text-mm-g'
              )}
            >
              {chip.label}
              <span className={cn('font-mono text-[11px]', activo ? 'text-white/80' : 'text-mm-txw')}>{counts[chip.value] ?? 0}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
