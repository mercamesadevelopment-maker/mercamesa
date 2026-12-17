import { describe, expect, it } from 'vitest';
import { getStatusConfig } from './order-status';

describe('el botón de avance del panel con mensajero de Picap', () => {
  it('MM-2026-001111: el comercio no tiene «Entregado» con el mensajero en camino', () => {
    const config = getStatusConfig('dispatched', 'pibox', { courierActive: true, isAdmin: false });
    expect(config.next).toBeNull();
    expect(config.action).toBeNull();
    expect(config.detailAction).toBeNull();
    expect(config.courierNote).toBeTruthy();
  });

  it('ni «En camino» desde «Listo Recogida»', () => {
    expect(getStatusConfig('at_collection', 'pibox', { courierActive: true, isAdmin: false }).next).toBeNull();
  });

  it('el admin sí lo tiene', () => {
    expect(getStatusConfig('dispatched', 'pibox', { courierActive: true, isAdmin: true }).next).toBe('delivered');
  });

  it('sin mensajero vigente, o con domiciliario propio, el comercio avanza', () => {
    expect(getStatusConfig('dispatched', 'pibox', { courierActive: false, isAdmin: false }).next).toBe('delivered');
    expect(getStatusConfig('dispatched', 'store', { courierActive: true, isAdmin: false }).next).toBe('delivered');
    expect(getStatusConfig('packing', 'store', { courierActive: true, isAdmin: false }).next).toBe('dispatched');
  });

  it('los pasos antes de la recogida no cambian', () => {
    expect(getStatusConfig('packing', 'pibox', { courierActive: true, isAdmin: false }).next).toBe('at_collection');
  });
});
