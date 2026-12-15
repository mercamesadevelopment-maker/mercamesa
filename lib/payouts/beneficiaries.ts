import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchAllRows } from '@/lib/supabase/fetch-all';
import { PAYOUTS_BUCKET } from './generate-file';
import {
  construirArchivoBeneficiarios,
  nombreArchivoBeneficiarios,
  type BeneficiarioLlave,
} from './bbva-beneficiary-file';
import { estadoInscripcion, tipoDeLlave, type EstadoInscripcion, type TipoLlave } from './breb-key';

/**
 * La inscripción de las llaves Bre-B como beneficiarios en BBVA.
 *
 * Una llave verificada queda «por inscribir» (lo hace el disparador de
 * `store_bank_accounts`). El archivo de beneficiarios las da de alta y deja
 * «enviada»; el admin confirma cuando el banco las inscribió. Cuando la tienda
 * deja de usar una llave ya mandada, el disparador la deja «por retirar» y el
 * siguiente archivo la da de baja. Solo el servidor cambia estos estados.
 */

export class BeneficiariosError extends Error {}

export interface LlaveEnInscripcion {
  bankAccountId: string;
  storeId: string;
  storeName: string;
  holderName: string;
  documentType: string;
  documentNumber: string;
  key: string;
  keyType: TipoLlave | null;
  status: EstadoInscripcion;
}

export interface ArchivoBeneficiarios {
  id: string;
  consecutive: number;
  fileName: string;
  status: 'enviado' | 'inscrito' | 'rechazado';
  createdAt: string;
  createdByName: string | null;
  confirmedAt: string | null;
  altas: number;
  bajas: number;
}

export interface ResumenBeneficiarios {
  porInscribir: LlaveEnInscripcion[];
  porRetirar: LlaveEnInscripcion[];
  /** Llaves de antes que no son celular ni identificación: no se pueden inscribir. */
  sinTipo: LlaveEnInscripcion[];
  enviadas: LlaveEnInscripcion[];
  inscritas: number;
  archivos: ArchivoBeneficiarios[];
}

const COLUMNAS = `id, store_id, payment_method, status, is_current, bank_beneficiary_status,
  breb_key, breb_key_type, holder_name, holder_document_type, holder_document_number,
  stores!inner ( name )`;

function aLlave(row: any): LlaveEnInscripcion | null {
  const status = estadoInscripcion({
    paymentMethod: row.payment_method,
    status: row.status,
    isCurrent: row.is_current,
    bankBeneficiaryStatus: row.bank_beneficiary_status,
  });
  if (!status) return null;
  return {
    bankAccountId: row.id,
    storeId: row.store_id,
    storeName: row.stores?.name ?? 'Tienda',
    holderName: row.holder_name,
    documentType: row.holder_document_type,
    documentNumber: row.holder_document_number,
    key: row.breb_key,
    keyType: tipoDeLlave({
      brebKeyType: row.breb_key_type,
      brebKey: row.breb_key,
      holderDocumentNumber: row.holder_document_number,
    }),
    status,
  };
}

/** Las llaves que tienen algo que ver con el banco: las vigentes verificadas y las que llevan estado. */
async function cargarLlaves(service: SupabaseClient<any>): Promise<LlaveEnInscripcion[]> {
  const filas = await fetchAllRows<any>((from, to) =>
    service
      .from('store_bank_accounts')
      .select(COLUMNAS)
      .eq('payment_method', 'breb')
      .or('bank_beneficiary_status.not.is.null,and(status.eq.verified,is_current.eq.true)')
      .order('created_at', { ascending: true })
      .range(from, to)
  );
  return filas.map(aLlave).filter((l): l is LlaveEnInscripcion => l !== null);
}

export async function cargarResumen(service: SupabaseClient<any>): Promise<ResumenBeneficiarios> {
  const llaves = await cargarLlaves(service);
  const { data: archivos } = await service
    .from('bank_beneficiary_files')
    .select(
      `id, consecutive, file_name, status, created_at, confirmed_at,
       creador:profiles!bank_beneficiary_files_created_by_fkey ( full_name ),
       bank_beneficiary_file_items ( action )`
    )
    .order('created_at', { ascending: false })
    .limit(50);

  const porInscribir = llaves.filter((l) => l.status === 'por_inscribir');
  return {
    porInscribir: porInscribir.filter((l) => l.keyType),
    sinTipo: porInscribir.filter((l) => !l.keyType),
    porRetirar: llaves.filter((l) => l.status === 'por_retirar'),
    enviadas: llaves.filter((l) => l.status === 'enviada'),
    inscritas: llaves.filter((l) => l.status === 'inscrita').length,
    archivos: (archivos ?? []).map((a: any) => ({
      id: a.id,
      consecutive: a.consecutive,
      fileName: a.file_name,
      status: a.status,
      createdAt: a.created_at,
      createdByName: a.creador?.full_name ?? null,
      confirmedAt: a.confirmed_at,
      altas: (a.bank_beneficiary_file_items ?? []).filter((i: any) => i.action === 'activo').length,
      bajas: (a.bank_beneficiary_file_items ?? []).filter((i: any) => i.action === 'inactivo').length,
    })),
  };
}

function aBeneficiario(l: LlaveEnInscripcion, active: boolean): BeneficiarioLlave {
  return {
    documentType: l.documentType,
    documentNumber: l.documentNumber,
    name: l.holderName,
    keyType: l.keyType!,
    key: l.key,
    active,
  };
}

/**
 * Arma el archivo con las altas (por inscribir, con tipo de llave) y las bajas
 * (por retirar), lo guarda y deja cada llave en su estado siguiente.
 */
export async function generarArchivoBeneficiarios(
  service: SupabaseClient<any>,
  userId: string
): Promise<{ id: string; fileName: string; altas: number; bajas: number }> {
  const llaves = await cargarLlaves(service);
  const altas = llaves.filter((l) => l.status === 'por_inscribir' && l.keyType);
  // Una baja sin tipo de llave no se puede escribir; se deduce con la misma regla,
  // y si no encaja se deja por retirar para resolverla a mano.
  const bajas = llaves.filter((l) => l.status === 'por_retirar' && l.keyType);
  if (altas.length + bajas.length === 0) {
    throw new BeneficiariosError('No hay llaves por inscribir ni por retirar.');
  }

  // Primero el contenido: si un dato no cabe, no queda nada a medias.
  const content = construirArchivoBeneficiarios([
    ...altas.map((l) => aBeneficiario(l, true)),
    ...bajas.map((l) => aBeneficiario(l, false)),
  ]);

  const { data: archivo, error } = await service
    .from('bank_beneficiary_files')
    .insert({ file_name: 'pendiente', file_path: 'pendiente', created_by: userId })
    .select('id, consecutive')
    .single();
  if (error || !archivo) throw new Error('No se pudo registrar el archivo de beneficiarios.');

  const fileName = nombreArchivoBeneficiarios(archivo.consecutive);
  const filePath = `beneficiarios/${archivo.id}/${fileName}`;

  const { error: uploadError } = await service.storage
    .from(PAYOUTS_BUCKET)
    .upload(filePath, content, { contentType: 'text/plain', upsert: true });
  if (uploadError) {
    await service.from('bank_beneficiary_files').delete().eq('id', archivo.id);
    throw new Error(`No se pudo guardar el archivo: ${uploadError.message}`);
  }

  await service.from('bank_beneficiary_files').update({ file_name: fileName, file_path: filePath }).eq('id', archivo.id);

  const items = [
    ...altas.map((l) => ({ file_id: archivo.id, bank_account_id: l.bankAccountId, action: 'activo' })),
    ...bajas.map((l) => ({ file_id: archivo.id, bank_account_id: l.bankAccountId, action: 'inactivo' })),
  ];
  const { error: itemsError } = await service.from('bank_beneficiary_file_items').insert(items);
  if (itemsError) throw new Error('No se pudieron registrar las llaves del archivo.');

  await marcar(service, altas.map((l) => l.bankAccountId), 'enviada');
  await marcar(service, bajas.map((l) => l.bankAccountId), 'retirada');

  return { id: archivo.id, fileName, altas: altas.length, bajas: bajas.length };
}

async function marcar(service: SupabaseClient<any>, ids: string[], estado: EstadoInscripcion, desde?: EstadoInscripcion) {
  if (ids.length === 0) return;
  let q = service.from('store_bank_accounts').update({ bank_beneficiary_status: estado }).in('id', ids);
  if (desde) q = q.eq('bank_beneficiary_status', desde);
  const { error } = await q;
  if (error) throw new Error('No se pudo actualizar el estado de las llaves.');
}

/**
 * Lo que respondió el banco a un archivo: inscritas, o rechazado (sus altas
 * vuelven a quedar por inscribir para el siguiente archivo).
 */
export async function confirmarArchivoBeneficiarios(
  service: SupabaseClient<any>,
  fileId: string,
  result: 'inscrito' | 'rechazado',
  userId: string
): Promise<void> {
  const { data: archivo } = await service.from('bank_beneficiary_files').select('id, status').eq('id', fileId).maybeSingle();
  if (!archivo) throw new BeneficiariosError('El archivo no existe.');
  if (archivo.status !== 'enviado') throw new BeneficiariosError('Este archivo ya se confirmó.');

  const { data: items } = await service
    .from('bank_beneficiary_file_items')
    .select('bank_account_id, action')
    .eq('file_id', fileId);
  const de = (action: string) =>
    (items ?? []).filter((i) => i.action === action).map((i) => i.bank_account_id as string);

  // Solo las que siguen enviadas: una que la tienda ya reemplazó pasó a «por retirar».
  await marcar(service, de('activo'), result === 'inscrito' ? 'inscrita' : 'por_inscribir', 'enviada');
  // Si el banco rechazó el archivo, las bajas tampoco se hicieron.
  if (result === 'rechazado') await marcar(service, de('inactivo'), 'por_retirar', 'retirada');

  const { error } = await service
    .from('bank_beneficiary_files')
    .update({ status: result, confirmed_by: userId, confirmed_at: new Date().toISOString() })
    .eq('id', fileId);
  if (error) throw new Error('No se pudo confirmar el archivo.');
}

export async function descargarArchivoBeneficiarios(
  service: SupabaseClient<any>,
  fileId: string
): Promise<{ fileName: string; content: string }> {
  const { data: archivo } = await service
    .from('bank_beneficiary_files')
    .select('file_name, file_path')
    .eq('id', fileId)
    .maybeSingle();
  if (!archivo) throw new BeneficiariosError('El archivo no existe.');
  const { data: blob, error } = await service.storage.from(PAYOUTS_BUCKET).download(archivo.file_path);
  if (error || !blob) throw new Error('No se pudo leer el archivo.');
  return { fileName: archivo.file_name, content: await blob.text() };
}
