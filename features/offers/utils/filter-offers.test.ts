import { describe, expect, it } from 'vitest';
import { countByStatus, filterOffers, isOfferStatusFilter } from './filter-offers';

const now = new Date('2026-12-05T12:00:00Z');

const oferta = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  status: 'active' as const,
  starts_at: '2026-12-01T00:00:00Z',
  ends_at: null as string | null,
  label: null as string | null,
  store_products: { id: 'sp', store_id: 's', price_per_unit: 1, stock: 1, catalog_products: { name: 'Tomate', image_url: null }, stores: { name: 'Frutas Doña Rosa' } },
  ...over,
});

const ofertas = [
  oferta('a'),
  oferta('b', { status: 'pending' }),
  oferta('c', { ends_at: '2026-12-02T00:00:00Z' }),
  oferta('d', { starts_at: '2026-12-10T00:00:00Z' }),
  oferta('e', {
    status: 'pending',
    label: 'Fin de semana',
    store_products: { id: 'sp', store_id: 's', price_per_unit: 1, stock: 1, catalog_products: { name: 'Aguacate', image_url: null }, stores: { name: 'Carnicería Tolú' } },
  }),
];

describe('filterOffers', () => {
  it('por estado, como lo ve el comprador: vencida y programada aparte de activa', () => {
    const ids = (status: any) => filterOffers(ofertas, { status, query: '' }, now).map((o) => o.id);
    expect(ids('active')).toEqual(['a']);
    expect(ids('expired')).toEqual(['c']);
    expect(ids('scheduled')).toEqual(['d']);
    expect(ids('pending')).toEqual(['b', 'e']);
    expect(ids('all')).toHaveLength(5);
  });

  it('busca en el producto, el comercio y la etiqueta, sin importar tildes', () => {
    expect(filterOffers(ofertas, { status: 'all', query: 'carniceria tolu' }, now).map((o) => o.id)).toEqual(['e']);
    expect(filterOffers(ofertas, { status: 'all', query: 'fin de semana' }, now).map((o) => o.id)).toEqual(['e']);
    expect(filterOffers(ofertas, { status: 'all', query: 'aguacte' }, now).map((o) => o.id)).toEqual(['e']);
  });

  it('estado y búsqueda juntos', () => {
    expect(filterOffers(ofertas, { status: 'active', query: 'aguacate' }, now)).toHaveLength(0);
  });
});

describe('countByStatus', () => {
  it('cuenta cada estado y el total', () => {
    expect(countByStatus(ofertas, now)).toEqual({
      all: 5, pending: 2, verified: 0, active: 1, scheduled: 1, expired: 1, inactive: 0,
    });
  });
});

it('isOfferStatusFilter: solo los estados conocidos', () => {
  expect(isOfferStatusFilter('pending')).toBe(true);
  expect(isOfferStatusFilter('borrada')).toBe(false);
  expect(isOfferStatusFilter(null)).toBe(false);
});
