import type { UserForExport } from '@/lib/users/users-workbook';
import { downloadBlob, XLSX_MIME } from '@/lib/utils/download';

/**
 * Exporta a Excel los usuarios que se ven en la tabla. Todo en el navegador:
 * ya están cargados y filtrados. `exceljs` pesa, así que se carga solo al exportar.
 */
export async function exportUsersWorkbook(users: UserForExport[]): Promise<void> {
  const { buildUsersWorkbook } = await import('@/lib/users/users-workbook');
  const buffer = await buildUsersWorkbook(users);
  const fecha = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
  downloadBlob(new Blob([buffer], { type: XLSX_MIME }), `usuarios-${fecha}.xlsx`);
}
