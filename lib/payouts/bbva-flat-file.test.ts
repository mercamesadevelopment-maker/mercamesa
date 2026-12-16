import { describe, expect, it } from 'vitest';
import { LARGO_LINEA, lineaDePago, nombreBeneficiario, type Beneficiario } from './bbva-flat-file';

describe('nombreBeneficiario', () => {
  it('quita los puntos de la razón social (BBVA rechazó «S.A.S»)', () => {
    expect(nombreBeneficiario('INVERSIONES TORO ARISTIZABAL S.A.S', 36).trimEnd()).toBe(
      'INVERSIONES TORO ARISTIZABAL SAS'
    );
  });

  it('corta en la última palabra completa (BBVA rechazó «…Valencia Casta»)', () => {
    expect(nombreBeneficiario('Magdalena Del Socorro Valencia Castaño', 36)).toBe(
      'Magdalena Del Socorro Valencia'.padEnd(36, ' ')
    );
  });

  it('quita tildes y pasa los demás signos a espacio', () => {
    expect(nombreBeneficiario('  José Pérez-Gómez & Cía., Ltda  ', 36).trimEnd()).toBe(
      'Jose Perez Gomez Cia Ltda'
    );
  });

  it('un nombre que cabe justo no se corta', () => {
    const justo = 'A'.repeat(10) + ' ' + 'B'.repeat(25);
    expect(nombreBeneficiario(justo, 36)).toBe(justo);
  });

  it('una sola palabra más larga que el campo se corta al largo', () => {
    expect(nombreBeneficiario('X'.repeat(40), 36)).toBe('X'.repeat(36));
  });
});

describe('lineaDePago', () => {
  const base: Beneficiario = {
    paymentMethod: 'account',
    bankCode: '0007',
    accountKind: 'savings',
    accountNumber: '12345678901',
    documentType: '03',
    documentNumber: '900123456',
    documentDv: '8',
    name: 'INVERSIONES TORO ARISTIZABAL S.A.S',
    address: 'Calle 1 # 2-3',
    email: 'pagos@ejemplo.com',
    amount: 1000,
  };

  it('escribe el nombre limpio en las posiciones 86 a 121', () => {
    const linea = lineaDePago(base, 'Prueba de cuenta MercaMesa');
    expect(linea).toHaveLength(LARGO_LINEA);
    expect(linea.slice(85, 121).trimEnd()).toBe('INVERSIONES TORO ARISTIZABAL SAS');
  });
});
