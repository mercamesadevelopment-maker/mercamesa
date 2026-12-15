import { describe, expect, it } from 'vitest';
import { estadoDePrueba, listaParaPrueba, necesitaPrueba, type LineaDeCuenta } from './payment-test-rules';

const linea = (l: Partial<LineaDeCuenta>): LineaDeCuenta => ({
  isTest: false,
  paidAt: null,
  failedAt: null,
  payoutStatus: 'approved',
  ...l,
});

describe('el pago de prueba de una cuenta', () => {
  it('una cuenta que ya recibió un pago, de prueba o normal, está validada', () => {
    expect(estadoDePrueba([linea({ paidAt: '2026-12-01' })])).toBe('validada');
    expect(estadoDePrueba([linea({ isTest: true, paidAt: '2026-12-01' })])).toBe('validada');
  });

  it('una cuenta nueva, o la fila nueva de una corregida, no tiene prueba', () => {
    expect(estadoDePrueba([])).toBe('sin_prueba');
    expect(necesitaPrueba(estadoDePrueba([]))).toBe(true);
  });

  it('una prueba en un borrador o en una aprobada sin marcar está en curso y no se repite', () => {
    expect(estadoDePrueba([linea({ isTest: true, payoutStatus: 'draft' })])).toBe('pendiente');
    expect(estadoDePrueba([linea({ isTest: true })])).toBe('pendiente');
    expect(necesitaPrueba('pendiente')).toBe(false);
  });

  it('una prueba que no llegó vuelve a necesitar prueba', () => {
    expect(estadoDePrueba([linea({ isTest: true, failedAt: '2026-12-02' })])).toBe('fallida');
    expect(necesitaPrueba('fallida')).toBe(true);
  });

  it('una línea normal sin pagar no valida ni cuenta como prueba', () => {
    expect(estadoDePrueba([linea({ payoutStatus: 'approved' })])).toBe('sin_prueba');
  });

  it('una llave Bre-B sin inscribir en el banco no recibe prueba hasta inscribirse', () => {
    expect(listaParaPrueba({ estado: 'sin_prueba', llaveInscrita: false })).toBe(false);
    expect(listaParaPrueba({ estado: 'sin_prueba', llaveInscrita: true })).toBe(true);
    expect(listaParaPrueba({ estado: 'fallida', llaveInscrita: true })).toBe(true);
    expect(listaParaPrueba({ estado: 'validada', llaveInscrita: true })).toBe(false);
  });
});
