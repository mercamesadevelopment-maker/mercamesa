import { fuzzyFilter } from '@/lib/search/fuzzy';
import type { StoreOffer } from '../types/offer.types';
import { offerDisplayStatus, type OfferDisplayStatus } from './offer-display-status';

export type OfferStatusFilter = 'all' | OfferDisplayStatus;

/** Los chips del filtro, en orden: las pendientes primero, que son las que hay que revisar. */
export const OFFER_STATUS_FILTERS: OfferDisplayStatus[] = ['pending', 'verified', 'active', 'scheduled', 'expired', 'inactive'];

export function isOfferStatusFilter(value: string | null | undefined): value is OfferStatusFilter {
  return value === 'all' || OFFER_STATUS_FILTERS.includes(value as OfferDisplayStatus);
}

/**
 * Las ofertas que pasan el filtro: por estado (como lo ve el comprador, con
 * `offerDisplayStatus`) y por texto en el producto, el comercio o la etiqueta.
 * La búsqueda no distingue tildes y tolera errores (`fuzzyFilter`); con texto,
 * las que más se parecen van primero.
 */
export function filterOffers<T extends Pick<StoreOffer, 'status' | 'starts_at' | 'ends_at' | 'label' | 'store_products'>>(
  offers: T[],
  { status, query }: { status: OfferStatusFilter; query: string },
  now: Date = new Date()
): T[] {
  const porEstado = status === 'all' ? offers : offers.filter((o) => offerDisplayStatus(o, now) === status);
  return fuzzyFilter(porEstado, query, (o) => [
    o.store_products?.catalog_products?.name,
    o.store_products?.stores?.name,
    o.label,
  ]);
}

/** Cuántas ofertas hay en cada estado, para los chips. */
export function countByStatus(
  offers: Pick<StoreOffer, 'status' | 'starts_at' | 'ends_at'>[],
  now: Date = new Date()
): Record<OfferStatusFilter, number> {
  const cuenta = { all: offers.length } as Record<OfferStatusFilter, number>;
  for (const s of OFFER_STATUS_FILTERS) cuenta[s] = 0;
  for (const o of offers) cuenta[offerDisplayStatus(o, now)] += 1;
  return cuenta;
}
