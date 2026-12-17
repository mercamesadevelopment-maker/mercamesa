import { describe, expect, it } from 'vitest';
import { checkTransition, courierOwnsStep } from './status-transitions';

describe('checkTransition', () => {
  it('avanza un paso a la vez, en el orden del panel', () => {
    expect(checkTransition('pending', 'confirmed').kind).toBe('advance');
    expect(checkTransition('confirmed', 'packing').kind).toBe('advance');
    expect(checkTransition('paid', 'packing').kind).toBe('advance');
    expect(checkTransition('packing', 'at_collection').kind).toBe('advance');
    expect(checkTransition('at_collection', 'dispatched').kind).toBe('advance');
    expect(checkTransition('dispatched', 'delivered').kind).toBe('advance');
  });

  it('no salta pasos ni retrocede', () => {
    expect(checkTransition('pending', 'delivered').kind).toBe('invalid');
    expect(checkTransition('confirmed', 'at_collection').kind).toBe('invalid');
    expect(checkTransition('packing', 'confirmed').kind).toBe('invalid');
  });

  it('una parte cerrada no se revive', () => {
    expect(checkTransition('cancelled', 'packing').kind).toBe('invalid');
    expect(checkTransition('returned', 'confirmed').kind).toBe('invalid');
    expect(checkTransition('delivered', 'dispatched').kind).toBe('invalid');
  });

  it('cancelar no es un avance: va por su propia ruta', () => {
    expect(checkTransition('packing', 'cancelled').kind).toBe('invalid');
  });

  it('el mismo estado no es un error: es un reintento', () => {
    expect(checkTransition('packing', 'packing').kind).toBe('same');
  });
  it('con domiciliario propio del comercio se salta «Listo Recogida»', () => {
    expect(checkTransition('packing', 'dispatched', 'store').kind).toBe('advance');
    expect(checkTransition('packing', 'at_collection', 'store').kind).toBe('invalid');
    expect(checkTransition('dispatched', 'delivered', 'store').kind).toBe('advance');
    // Con Pibox sigue igual.
    expect(checkTransition('packing', 'dispatched', 'pibox').kind).toBe('invalid');
  });
});

describe('courierOwnsStep: con mensajero de Picap, «En camino» y «Entregado» los pone Picap', () => {
  const comercio = { mode: 'pibox', hasActiveCourier: true, isAdmin: false } as const;

  it('MM-2026-001111: el comercio no marca «Entregado» con el mensajero en camino', () => {
    expect(courierOwnsStep({ ...comercio, target: 'delivered' })).toBe(true);
  });

  it('tampoco «En camino»: eso pasa cuando el conductor recoge', () => {
    expect(courierOwnsStep({ ...comercio, target: 'dispatched' })).toBe(true);
  });

  it('el admin puede destrabar un pedido cuando Picap falla', () => {
    expect(courierOwnsStep({ ...comercio, target: 'delivered', isAdmin: true })).toBe(false);
  });

  it('sin mensajero vigente no hay código que esconder: el comercio avanza', () => {
    expect(courierOwnsStep({ ...comercio, target: 'delivered', hasActiveCourier: false })).toBe(false);
  });

  it('con domiciliario propio el comercio marca todos sus pasos', () => {
    expect(courierOwnsStep({ ...comercio, target: 'dispatched', mode: 'store' })).toBe(false);
    expect(courierOwnsStep({ ...comercio, target: 'delivered', mode: 'store' })).toBe(false);
  });

  it('los pasos antes de la recogida siguen siendo del comercio', () => {
    expect(courierOwnsStep({ ...comercio, target: 'at_collection' })).toBe(false);
    expect(courierOwnsStep({ ...comercio, target: 'packing' })).toBe(false);
  });
});
