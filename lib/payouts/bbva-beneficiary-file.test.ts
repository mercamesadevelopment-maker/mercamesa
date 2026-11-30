import { describe, expect, it } from 'vitest';
import {
  construirArchivoBeneficiarios,
  lineaBeneficiario,
  nombreArchivoBeneficiarios,
  nombreLimpio,
} from './bbva-beneficiary-file';

const base = {
  documentType: '01',
  documentNumber: '71385915',
  name: 'Darío Builes Peña',
  keyType: 'celular' as const,
  key: '3001112233',
  active: true,
};

describe('lineaBeneficiario', () => {
  it('arma la línea de 92 con cada campo en su posición', () => {
    const l = lineaBeneficiario(base);
    expect(l).toHaveLength(92);
    expect(l.slice(0, 15)).toBe('000000071385915');
    expect(l.slice(16, 18)).toBe('01');
    expect(l.slice(19, 55)).toBe('Dario Builes Pena'.padEnd(36, ' '));
    expect(l[56]).toBe('7');
    expect(l.slice(58, 75)).toBe('00000003001112233');
    expect(l.slice(76, 91)).toBe('Activo'.padEnd(15, ' '));
    // Los separadores, en las posiciones 16, 19, 56, 58, 76 y 92 de la tabla.
    for (const pos of [16, 19, 56, 58, 76, 92]) expect(l[pos - 1]).toBe(';');
  });

  it('llave de identificación (8) y baja (Inactivo)', () => {
    const l = lineaBeneficiario({ ...base, keyType: 'identificacion', key: '71385915', active: false });
    expect(l[56]).toBe('8');
    expect(l.slice(58, 75)).toBe('00000000071385915');
    expect(l.slice(76, 91)).toBe('Inactivo'.padEnd(15, ' '));
  });

  it('el NIT va sin dígito de verificación', () => {
    const l = lineaBeneficiario({ ...base, documentType: '03', documentNumber: '900123456' });
    expect(l.slice(0, 15)).toBe('000000900123456');
    expect(l.slice(16, 18)).toBe('03');
  });

  it('rechaza lo que el banco no aceptaría', () => {
    expect(() => lineaBeneficiario({ ...base, documentType: '10' })).toThrow(/tipo de documento/);
    expect(() => lineaBeneficiario({ ...base, documentNumber: 'AB123' })).toThrow(/no son números/);
    expect(() => lineaBeneficiario({ ...base, key: 'tienda@correo.com' })).toThrow(/solo números/);
    expect(() => lineaBeneficiario({ ...base, key: '1234567890123456' })).toThrow(/máximo 15/);
  });
});

describe('nombreLimpio', () => {
  it('quita los caracteres que prohíbe la tabla y cambia la ñ', () => {
    expect(nombreLimpio('Muñoz-Peña, S.A.S. {"La_Kelly"}; ¿ok? [x]: !+')).toBe('Munoz Pena S A S La Kelly ok? x');
  });
});

describe('construirArchivoBeneficiarios', () => {
  it('una línea por llave, CRLF y uno al final', () => {
    const archivo = construirArchivoBeneficiarios([base, { ...base, active: false }]);
    expect(archivo.split('\r\n')).toHaveLength(3);
    expect(archivo.endsWith('\r\n')).toBe(true);
  });

  it('sin llaves no hay archivo', () => {
    expect(() => construirArchivoBeneficiarios([])).toThrow();
  });

  it('nombre del archivo', () => {
    expect(nombreArchivoBeneficiarios(7)).toBe('BENEFICIARIOS_00007.txt');
  });
});
