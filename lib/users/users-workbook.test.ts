import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import {
  buildUsersWorkbook,
  userExportRows,
  USERS_HEADERS,
  USERS_SHEET_NAME,
  type UserForExport,
} from './users-workbook';

function usuario(over: Partial<UserForExport> = {}): UserForExport {
  return {
    fullName: 'Ana Gómez',
    email: 'ana@ejemplo.com',
    phone: '3001234567',
    phoneVerifiedAt: '2026-12-01T15:00:00Z',
    createdAt: '2026-11-02T03:30:00Z',
    lastSignInAt: '2026-12-10T22:15:00Z',
    emailVerifiedAt: '2026-11-02T03:31:00Z',
    anonymizedAt: null,
    isActive: true,
    deactivation: null,
    role: { label: 'Comprador' },
    stores: [],
    ...over,
  };
}

describe('userExportRows', () => {
  it('el teléfono sale en E.164, como texto', () => {
    const [fila] = userExportRows([usuario()]);
    expect(fila.telefono).toBe('+573001234567');
    expect(fila.telefonoVerificado).toBe('Sí');
  });

  it('un teléfono que no es válido se exporta tal cual, sin verificado', () => {
    const [fila] = userExportRows([usuario({ phone: ' 123 ', phoneVerifiedAt: null })]);
    expect(fila.telefono).toBe('123');
    expect(fila.telefonoVerificado).toBe('No');
  });

  it('sin teléfono, las dos columnas quedan vacías', () => {
    const [fila] = userExportRows([usuario({ phone: null, phoneVerifiedAt: null })]);
    expect(fila.telefono).toBe('');
    expect(fila.telefonoVerificado).toBe('');
  });

  it('un usuario eliminado no expone correo ni teléfono', () => {
    const [fila] = userExportRows([
      usuario({ anonymizedAt: '2026-12-01T00:00:00Z', email: 'anon-123@eliminado.local', isActive: false }),
    ]);
    expect(fila).toMatchObject({ nombre: 'Usuario eliminado', correo: '', telefono: '', estado: 'Eliminado' });
  });

  it('el estado de un inactivo dice hasta cuándo, en hora de Colombia', () => {
    const [conFecha, indefinido] = userExportRows([
      // 03:00 UTC del 1 de enero son las 22:00 del 31 de diciembre en Colombia.
      usuario({ isActive: false, deactivation: { until: '2027-01-01T03:00:00Z' } }),
      usuario({ isActive: false, deactivation: { until: null } }),
    ]);
    expect(conFecha.estado).toBe('Inactivo hasta 31/12/2026');
    expect(indefinido.estado).toBe('Inactivo indefinidamente');
  });

  it('los comercios van separados por coma y las fechas en hora de Colombia', () => {
    const [fila] = userExportRows([usuario({ stores: [{ name: 'Alikamp' }, { name: 'Decorarte' }] })]);
    expect(fila.comercios).toBe('Alikamp, Decorarte');
    // 03:30 UTC del 2 de noviembre = 22:30 del 1 de noviembre en Colombia.
    expect(fila.registro?.toISOString()).toBe('2026-11-01T22:30:00.000Z');
  });
});

describe('buildUsersWorkbook', () => {
  it('se puede volver a leer: encabezado y primera fila', async () => {
    const buffer = await buildUsersWorkbook([usuario()]);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer);
    const hoja = wb.getWorksheet(USERS_SHEET_NAME)!;
    expect((hoja.getRow(1).values as unknown[]).slice(1)).toEqual(USERS_HEADERS);
    const telefono = hoja.getRow(2).getCell(3);
    expect(telefono.value).toBe('+573001234567');
    expect(telefono.numFmt).toBe('@');
    expect(hoja.getRow(2).getCell(1).value).toBe('Ana Gómez');
  });
});
