import ExcelJS from 'exceljs';
import { styleHeaderRow } from '@/lib/spreadsheet/workbook';
import { toE164 } from '@/lib/phone/phone';

/**
 * El Excel de Admin → Usuarios: lo que muestra la tabla, con el teléfono.
 *
 * Se arma en el navegador con los usuarios ya cargados y filtrados. Un usuario
 * eliminado sale como en pantalla, «Usuario eliminado» y sin datos: su correo
 * es inventado y su teléfono ya no existe.
 */

/** Lo que el Excel necesita de cada usuario (un subconjunto de `AdminUser`). */
export interface UserForExport {
  fullName: string | null;
  email: string | null;
  phone: string | null;
  phoneVerifiedAt: string | null;
  createdAt: string | null;
  lastSignInAt: string | null;
  emailVerifiedAt: string | null;
  anonymizedAt: string | null;
  isActive: boolean;
  deactivation: { until: string | null } | null;
  role: { label: string } | null;
  stores: { name: string }[];
}

export interface UserExportRow {
  nombre: string;
  correo: string;
  telefono: string;
  telefonoVerificado: string;
  rol: string;
  estado: string;
  comercios: string;
  registro: Date | null;
  ultimoIngreso: Date | null;
  correoVerificado: string;
}

const COLUMNAS: { key: keyof UserExportRow; header: string; width: number; numFmt?: string }[] = [
  { key: 'nombre', header: 'Nombre', width: 32 },
  { key: 'correo', header: 'Correo', width: 34 },
  { key: 'telefono', header: 'Teléfono', width: 18, numFmt: '@' },
  { key: 'telefonoVerificado', header: 'Teléfono verificado', width: 14 },
  { key: 'rol', header: 'Rol', width: 20 },
  { key: 'estado', header: 'Estado', width: 26 },
  { key: 'comercios', header: 'Comercios', width: 36 },
  { key: 'registro', header: 'Registro', width: 12, numFmt: 'dd/mm/yyyy' },
  { key: 'ultimoIngreso', header: 'Último ingreso', width: 17, numFmt: 'dd/mm/yyyy hh:mm' },
  { key: 'correoVerificado', header: 'Correo verificado', width: 14 },
];

export const USERS_SHEET_NAME = 'Usuarios';
export const USERS_HEADERS = COLUMNAS.map((c) => c.header);

/** Colombia es UTC−5 todo el año (sin horario de verano). */
const COLOMBIA_OFFSET_MS = 5 * 60 * 60 * 1000;

/**
 * Una fecha para Excel, en hora de Colombia. Excel no tiene zona horaria: guarda
 * la hora "de pared", y exceljs la escribe desde la hora UTC del `Date`. Por eso
 * se corre cinco horas: así el archivo muestra lo mismo que la pantalla.
 */
function fechaExcel(iso: string | null): Date | null {
  if (!iso) return null;
  const ms = new Date(iso).getTime();
  return Number.isNaN(ms) ? null : new Date(ms - COLOMBIA_OFFSET_MS);
}

function fechaCortaColombia(iso: string): string {
  const d = fechaExcel(iso)!;
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getUTCFullYear()}`;
}

function estado(u: UserForExport): string {
  if (u.anonymizedAt) return 'Eliminado';
  if (u.isActive) return 'Activo';
  if (u.deactivation?.until) return `Inactivo hasta ${fechaCortaColombia(u.deactivation.until)}`;
  return u.deactivation ? 'Inactivo indefinidamente' : 'Inactivo';
}

export function userExportRows(users: UserForExport[]): UserExportRow[] {
  return users.map((u) => {
    const eliminado = !!u.anonymizedAt;
    const telefono = eliminado || !u.phone?.trim() ? '' : toE164(u.phone) ?? u.phone.trim();
    return {
      nombre: eliminado ? 'Usuario eliminado' : u.fullName?.trim() || 'Sin nombre',
      correo: eliminado ? '' : u.email ?? '',
      telefono,
      telefonoVerificado: telefono ? (u.phoneVerifiedAt ? 'Sí' : 'No') : '',
      rol: u.role?.label ?? 'Sin rol',
      estado: estado(u),
      comercios: u.stores.map((s) => s.name).join(', '),
      registro: fechaExcel(u.createdAt),
      ultimoIngreso: fechaExcel(u.lastSignInAt),
      correoVerificado: eliminado ? '' : u.emailVerifiedAt ? 'Sí' : 'No',
    };
  });
}

export async function buildUsersWorkbook(users: UserForExport[]): Promise<ArrayBuffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'MercaMesa';
  const sheet = workbook.addWorksheet(USERS_SHEET_NAME);

  sheet.columns = COLUMNAS.map((c) => ({
    key: c.key,
    header: c.header,
    width: c.width,
    style: c.numFmt ? { numFmt: c.numFmt } : undefined,
  }));

  // El teléfono va como texto (`numFmt: '@'` y valor string): como número, Excel
  // le quitaría el `+` y lo mostraría en notación científica.
  for (const row of userExportRows(users)) sheet.addRow(row);

  styleHeaderRow(sheet, COLUMNAS.length);
  return workbook.xlsx.writeBuffer() as Promise<ArrayBuffer>;
}
