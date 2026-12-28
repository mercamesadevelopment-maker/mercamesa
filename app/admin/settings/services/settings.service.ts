import {
  CategoryRow, CategoryInsert, CategoryUpdate,
  MeasurementUnitRow, MeasurementUnitInsert, MeasurementUnitUpdate,
  ModuleRow, ModuleUpdate, RoleOption,
  DocumentTypeRow, DocumentTypeInsert, DocumentTypeUpdate,
  StoreCategoryRow, StoreCategoryInsert, StoreCategoryUpdate,
  OrderMinPriceHistoryRow, OrderMinPriceHistoryInsert,
  PricingSettingsRow, PricingSettingsInsert, EnsureSiigoProductResult,
  PersonTypeRow, PersonTypeInsert, PersonTypeUpdate,
  IdentificationTypeRow, IdentificationTypeInsert, IdentificationTypeUpdate,
} from '../types/settings.types';
import type { CategoryBatchRow, CategoryErrors } from '@/lib/categories/batch';

async function handleResponse<T>(res: Response): Promise<T> {
  const result = await res.json();
  if (!res.ok) {
    throw new Error(result.error || 'Error en la petición');
  }
  return result.data ?? result;
}

// ── Categories ─────────────────────────────────────────────────────────────
export async function getCategoriesService(): Promise<CategoryRow[]> {
  const res = await fetch('/api/admin/categories');
  return handleResponse<CategoryRow[]>(res);
}

export async function saveCategoryService(id: string | null, payload: CategoryInsert | CategoryUpdate): Promise<CategoryRow> {
  const url = id ? `/api/admin/categories/${id}` : '/api/admin/categories';
  const method = id ? 'PUT' : 'POST';
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleResponse<CategoryRow>(res);
}

/** El servidor rechazó el lote; si fue por celdas, trae cuáles. */
export class CategoryBatchError extends Error {
  constructor(message: string, public errors?: CategoryErrors) {
    super(message);
  }
}

/** Guarda de una vez lo editado en la tabla (`PATCH /api/admin/categories/batch`). */
export async function saveCategoriesBatchService(rows: CategoryBatchRow[]): Promise<{ saved: number }> {
  const res = await fetch('/api/admin/categories/batch', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rows }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new CategoryBatchError(json.error || 'No se pudieron guardar las categorías.', json.errors);
  return { saved: Number(json.saved ?? 0) };
}

export async function deleteCategoryService(id: string): Promise<void> {
  const res = await fetch(`/api/admin/categories/${id}`, { method: 'DELETE' });
  await handleResponse(res);
}

// ── Measurement Units ───────────────────────────────────────────────────────
export async function getMeasurementUnitsService(): Promise<MeasurementUnitRow[]> {
  const res = await fetch('/api/admin/measurement-units');
  return handleResponse<MeasurementUnitRow[]>(res);
}

export async function saveMeasurementUnitService(id: string | null, payload: MeasurementUnitInsert | MeasurementUnitUpdate): Promise<MeasurementUnitRow> {
  const url = id ? `/api/admin/measurement-units/${id}` : '/api/admin/measurement-units';
  const method = id ? 'PUT' : 'POST';
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleResponse<MeasurementUnitRow>(res);
}

export async function deleteMeasurementUnitService(id: string): Promise<void> {
  const res = await fetch(`/api/admin/measurement-units/${id}`, { method: 'DELETE' });
  await handleResponse(res);
}

// ── Modules ─────────────────────────────────────────────────────────────────
/** No pasa por `handleResponse`: esa devuelve solo `data`, y aquí también hacen
 *  falta los roles para las casillas de «Quién lo ve». */
export async function getModulesService(): Promise<{ modules: ModuleRow[]; roles: RoleOption[] }> {
  const res = await fetch('/api/admin/modules');
  const result = await res.json();
  if (!res.ok) throw new Error(result.error || 'Error en la petición');
  return { modules: result.data ?? [], roles: result.roles ?? [] };
}

export async function updateModuleService(id: string, payload: ModuleUpdate): Promise<ModuleRow> {
  const res = await fetch(`/api/admin/modules/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleResponse<ModuleRow>(res);
}

/** Lista completa de roles que pueden ver el módulo; el servidor aplica la diferencia. */
export async function saveModuleReadRolesService(id: string, roleIds: string[]): Promise<void> {
  const res = await fetch(`/api/admin/modules/${id}/read-roles`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role_ids: roleIds }),
  });
  await handleResponse(res);
}

// ── Document Types ──────────────────────────────────────────────────────────
export async function getDocumentTypesService(): Promise<DocumentTypeRow[]> {
  const res = await fetch('/api/admin/document-types');
  return handleResponse<DocumentTypeRow[]>(res);
}

export async function saveDocumentTypeService(id: string | null, payload: DocumentTypeInsert | DocumentTypeUpdate): Promise<DocumentTypeRow> {
  const url = id ? `/api/admin/document-types/${id}` : '/api/admin/document-types';
  const method = id ? 'PUT' : 'POST';
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleResponse<DocumentTypeRow>(res);
}

export async function deleteDocumentTypeService(id: string): Promise<void> {
  const res = await fetch(`/api/admin/document-types/${id}`, { method: 'DELETE' });
  await handleResponse(res);
}

// ── Store Categories ────────────────────────────────────────────────────────
export async function getStoreCategoriesService(): Promise<StoreCategoryRow[]> {
  const res = await fetch('/api/admin/store-categories');
  return handleResponse<StoreCategoryRow[]>(res);
}

export async function saveStoreCategoryService(id: string | null, payload: StoreCategoryInsert | StoreCategoryUpdate): Promise<StoreCategoryRow> {
  const url = id ? `/api/admin/store-categories/${id}` : '/api/admin/store-categories';
  const method = id ? 'PUT' : 'POST';
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleResponse<StoreCategoryRow>(res);
}

export async function deleteStoreCategoryService(id: string): Promise<void> {
  const res = await fetch(`/api/admin/store-categories/${id}`, { method: 'DELETE' });
  await handleResponse(res);
}

// ── Order Min Price ─────────────────────────────────────────────────────────
export async function getOrderMinPriceHistoryService(): Promise<OrderMinPriceHistoryRow[]> {
  const res = await fetch('/api/admin/order-min-price');
  return handleResponse<OrderMinPriceHistoryRow[]>(res);
}

export async function addOrderMinPriceAdjustmentService(payload: OrderMinPriceHistoryInsert): Promise<OrderMinPriceHistoryRow> {
  const res = await fetch('/api/admin/order-min-price', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleResponse<OrderMinPriceHistoryRow>(res);
}

// ── Pricing Settings ────────────────────────────────────────────────────────
export async function getPricingSettingsService(): Promise<PricingSettingsRow[]> {
  const res = await fetch('/api/admin/pricing-settings');
  return handleResponse<PricingSettingsRow[]>(res);
}

export async function addPricingSettingsService(payload: PricingSettingsInsert): Promise<PricingSettingsRow> {
  const res = await fetch('/api/admin/pricing-settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleResponse<PricingSettingsRow>(res);
}

/** Crea o verifica en Siigo los productos con los que se factura cada concepto. */
export async function ensureSiigoServiceProductsService(): Promise<{
  results: EnsureSiigoProductResult[];
  ok: boolean;
}> {
  const res = await fetch('/api/admin/pricing-settings/ensure-siigo-products', { method: 'POST' });
  return handleResponse<{ results: EnsureSiigoProductResult[]; ok: boolean }>(res);
}

// ── Person Types ────────────────────────────────────────────────────────────
export async function getPersonTypesService(): Promise<PersonTypeRow[]> {
  const res = await fetch('/api/admin/person-types');
  return handleResponse<PersonTypeRow[]>(res);
}

export async function savePersonTypeService(id: string | null, payload: PersonTypeInsert | PersonTypeUpdate): Promise<PersonTypeRow> {
  const url = id ? `/api/admin/person-types/${id}` : '/api/admin/person-types';
  const method = id ? 'PUT' : 'POST';
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleResponse<PersonTypeRow>(res);
}

export async function deletePersonTypeService(id: string): Promise<void> {
  const res = await fetch(`/api/admin/person-types/${id}`, { method: 'DELETE' });
  await handleResponse(res);
}

// ── Identification Types ────────────────────────────────────────────────────
export async function getIdentificationTypesService(): Promise<IdentificationTypeRow[]> {
  const res = await fetch('/api/admin/identification-types');
  return handleResponse<IdentificationTypeRow[]>(res);
}

export async function saveIdentificationTypeService(id: string | null, payload: IdentificationTypeInsert | IdentificationTypeUpdate): Promise<IdentificationTypeRow> {
  const url = id ? `/api/admin/identification-types/${id}` : '/api/admin/identification-types';
  const method = id ? 'PUT' : 'POST';
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleResponse<IdentificationTypeRow>(res);
}

export async function deleteIdentificationTypeService(id: string): Promise<void> {
  const res = await fetch(`/api/admin/identification-types/${id}`, { method: 'DELETE' });
  await handleResponse(res);
}

// ── Documentos legales ──────────────────────────────────────────────────────
export interface LegalDocumentRow {
  id: string;
  kind: 'terms' | 'privacy';
  version: number;
  fileName: string;
  url: string | null;
  notes: string | null;
  publishedAt: string;
  publishedBy: string | null;
  notifiedAt: string | null;
  notifiedCount: number | null;
  notifyFailed: number | null;
}

export interface PublishLegalDocumentPayload {
  kind: 'terms' | 'privacy';
  file_path: string;
  file_name: string;
  notes: string;
  /** Reemplaza el archivo de la versión vigente sin avisar ni invalidar aceptaciones. */
  minor_fix: boolean;
}

export async function getLegalDocumentsService(): Promise<{
  documents: LegalDocumentRow[];
  activeUsers: number;
}> {
  const res = await fetch('/api/admin/legal-documents');
  return handleResponse<{ documents: LegalDocumentRow[]; activeUsers: number }>(res);
}

export async function publishLegalDocumentService(
  payload: PublishLegalDocumentPayload
): Promise<{ notified: { enviados: number; fallidos: number } | null }> {
  const res = await fetch('/api/admin/legal-documents', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const result = await res.json();
  if (!res.ok) throw new Error(result.error || 'Error en la petición');
  return { notified: result.notified ?? null };
}

// ── Máximo de comercios por pedido ─────────────────────────────────────────
export interface OrderStoreLimitRow {
  id: string;
  maxStores: number;
  notes: string | null;
  createdAt: string;
  changedByName: string | null;
}

export async function getOrderStoreLimitService(): Promise<OrderStoreLimitRow[]> {
  return handleResponse<OrderStoreLimitRow[]>(await fetch('/api/admin/order-store-limit'));
}

export async function addOrderStoreLimitService(payload: { maxStores: number; notes: string }): Promise<OrderStoreLimitRow> {
  const res = await fetch('/api/admin/order-store-limit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleResponse<OrderStoreLimitRow>(res);
}
