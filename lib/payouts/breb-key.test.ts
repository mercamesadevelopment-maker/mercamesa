import { describe, expect, it } from 'vitest';
import { estadoInscripcion, llaveListaParaPagar, tipoDeLlave, validarLlave } from './breb-key';

describe('validarLlave', () => {
  it('celular de 10 dígitos que empieza por 3, o cédula en números', () => {
    expect(validarLlave('celular', '3001112233')).toBeNull();
    expect(validarLlave('identificacion', '71385915')).toBeNull();
  });

  it('pide el tipo, solo números y el formato del celular', () => {
    expect(validarLlave(undefined, '3001112233')).toMatch(/celular o tu cédula/);
    expect(validarLlave('celular', '')).toMatch(/Escribe/);
    expect(validarLlave('identificacion', 'mi@correo.com')).toMatch(/solo puede tener números/);
    expect(validarLlave('celular', '6041234567')).toMatch(/empezar por 3/);
    expect(validarLlave('identificacion', '1234567890123456')).toMatch(/máximo 15/);
  });
});

describe('estadoInscripcion y llaveListaParaPagar', () => {
  const llave = { paymentMethod: 'breb', status: 'verified', isCurrent: true, bankBeneficiaryStatus: null };

  it('una llave verificada de antes, sin estado, está por inscribir y no se paga', () => {
    expect(estadoInscripcion(llave)).toBe('por_inscribir');
    expect(llaveListaParaPagar(llave)).toBe(false);
  });

  it('enviada todavía no se paga; inscrita sí', () => {
    expect(llaveListaParaPagar({ ...llave, bankBeneficiaryStatus: 'enviada' })).toBe(false);
    expect(llaveListaParaPagar({ ...llave, bankBeneficiaryStatus: 'inscrita' })).toBe(true);
  });

  it('una cuenta bancaria no se inscribe y se paga', () => {
    const cuenta = { ...llave, paymentMethod: 'account' };
    expect(estadoInscripcion(cuenta)).toBeNull();
    expect(llaveListaParaPagar(cuenta)).toBe(true);
  });

  it('una llave pendiente o reemplazada que nunca se mandó no tiene estado', () => {
    expect(estadoInscripcion({ ...llave, status: 'pending' })).toBeNull();
    expect(estadoInscripcion({ ...llave, isCurrent: false })).toBeNull();
  });
});

describe('tipoDeLlave', () => {
  it('el registrado manda', () => {
    expect(tipoDeLlave({ brebKeyType: 'identificacion', brebKey: '3001112233' })).toBe('identificacion');
  });

  it('cuentas viejas: igual al documento es identificación; 3 y 10 dígitos es celular', () => {
    expect(tipoDeLlave({ brebKey: '71385915', holderDocumentNumber: '71385915' })).toBe('identificacion');
    expect(tipoDeLlave({ brebKey: '3001112233', holderDocumentNumber: '71385915' })).toBe('celular');
  });

  it('una llave que no encaja no tiene tipo', () => {
    expect(tipoDeLlave({ brebKey: '@tienda', holderDocumentNumber: '1' })).toBeNull();
    expect(tipoDeLlave({ brebKey: '12345', holderDocumentNumber: '71385915' })).toBeNull();
  });
});
