import { describe, expect, it } from 'vitest';
import { changedBankFields, parseBankAccountInput } from './bank-account-rules';

const cuenta = {
  paymentMethod: 'account',
  bankCode: '0007',
  accountKind: 'savings',
  accountNumber: '123-456',
  holderDocumentType: '01',
  holderDocumentNumber: '1.020.300',
  holderName: ' Ana Pérez ',
  holderAddress: 'Medellín',
};

describe('parseBankAccountInput', () => {
  it('limpia y arma la fila de una cuenta bancaria', () => {
    const r = parseBankAccountInput(cuenta);
    expect('data' in r && r.data).toMatchObject({
      payment_method: 'account',
      bank_code: '0007',
      account_number: '123456',
      holder_document_number: '1020300',
      holder_document_dv: '0',
      holder_name: 'Ana Pérez',
      breb_key: null,
      bbva_office_code: null,
    });
  });

  it('una llave Bre-B no guarda datos de cuenta', () => {
    const r = parseBankAccountInput({ ...cuenta, paymentMethod: 'breb', brebKey: '3001234567' });
    expect('data' in r && r.data).toMatchObject({ payment_method: 'breb', breb_key: '3001234567', bank_code: null, account_number: null });
  });

  it('rechaza lo que el banco no puede pagar', () => {
    const error = (over: Record<string, unknown>) => {
      const r = parseBankAccountInput({ ...cuenta, ...over });
      return 'error' in r ? r.error : null;
    };
    expect(error({ bankCode: '' })).toMatch(/banco/);
    expect(error({ accountKind: 'x' })).toMatch(/corriente o de ahorros/);
    expect(error({ bankCode: '0013', bbvaOfficeCode: '' })).toMatch(/oficina/);
    // BBVA solo inscribe llaves de celular o de cédula, en números: un correo no se puede pagar.
    expect(error({ paymentMethod: 'breb', brebKey: 'un-correo@x.co' })).toMatch(/celular o tu cédula/);
    expect(error({ paymentMethod: 'breb', brebKey: 'un-correo@x.co', brebKeyType: 'identificacion' })).toMatch(/solo puede tener números/);
    expect(error({ paymentMethod: 'breb', brebKey: '3001234567', brebKeyType: 'celular' })).toBeNull();
    // Sin tipo (la corrección del admin) se deduce: un celular es celular.
    expect(error({ paymentMethod: 'breb', brebKey: '3001234567' })).toBeNull();
    expect(error({ holderDocumentType: '09' })).toMatch(/tipo de documento/);
    expect(error({ holderAddress: ' ' })).toMatch(/dirección/);
    expect(error({ holderDocumentType: '03', holderDocumentNumber: '900123456', holderDocumentDv: '0' })).not.toBeNull();
  });
});

describe('changedBankFields', () => {
  it('dice qué cambió, con nombres para el comercio', () => {
    const r = parseBankAccountInput(cuenta);
    if (!('data' in r)) throw new Error('debería servir');
    expect(changedBankFields({ ...r.data, account_number: '123455', holder_name: 'Ana Perez' }, r.data)).toEqual([
      'número de la cuenta',
      'nombre del titular',
    ]);
  });
});
