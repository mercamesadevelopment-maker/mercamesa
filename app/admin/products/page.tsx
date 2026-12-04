'use client';

import React, { useEffect, useState } from 'react';
import { Plus, Edit2, Trash2, Search, Upload, Check, Merge, Clock, ImagePlus } from 'lucide-react';
import { Database } from '../../../types/database_generated';
import { useProducts } from './hooks/useProducts';
import { ProductModal } from './components/ProductModal';
import { BulkImportModal } from './components/BulkImportModal';
import { BulkIvaAction } from './components/BulkIvaAction';
import { ImageBulkUploadModal } from '@/features/catalog-images/components/ImageBulkUploadModal';
import { MergeProductModal } from './components/MergeProductModal';
import { usePendingReview } from './hooks/usePendingReview';
import { MasterCatalogGrid } from './components/MasterCatalogGrid';
import { useMasterGrid } from './hooks/use-master-grid';
import { masterSortField, type MasterOptions } from '@/lib/catalog/master-grid';
import { PHOTO_FILTERS, PHOTO_FILTER_LABELS, isPhotoFilter, type PhotoFilter } from '@/lib/catalog/photo-filter';
import { leafCategoryOptions, categoryFilterOptions, categoryWithDescendants } from '@/lib/categories/picker';
import { nextSort, type SortState } from '@/lib/utils/sort-rows';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils/cn';
import { normalizeText } from '@/lib/utils/text';
import { ConfirmModal } from '../../../components/ui/confirm-modal/ConfirmModal';

type Product = Database['public']['Tables']['catalog_products']['Row'] & {
  imageSignedUrl?: string | null;
  categories?: { name: string } | null;
  measurement_units?: { abbreviation: string } | null;
  proposed_by?: { name: string } | null;
};

interface StoreGroup {
  id: string;
  name: string;
}

/** Valor del filtro para "los que no son exclusivos de nadie". */
const PUBLIC_FILTER = '__public__';

export default function ProductsAdmin() {
  const { products, total, loading, error, fetchProducts, deleteProduct, saveProduct } =
    useProducts();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isBulkImportOpen, setIsBulkImportOpen] = useState(false);
  const [isImagesOpen, setIsImagesOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  /**
   * Paginación, búsqueda, filtros y orden viven ahora en el servidor.
   *
   * Antes esta pantalla se traía las 3.588 filas del catálogo —2,78 MB— y
   * filtraba en memoria, clonando el arreglo entero con cada tecla y con cada
   * ordenamiento. Ahora pide de a una página: unos 17 kB.
   */
  /** Para no volver a mostrar la pantalla de carga completa tras la primera vez. */
  const yaCargoUnaVez = React.useRef(false);

  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  // El orden de la tabla, por columna; lo hace el servidor (`masterSortField`).
  const [sort, setSort] = useState<SortState>({ key: null, order: 'asc' });

  // States for search and filtering
  const [searchQuery, setSearchQuery] = useState('');
  // El término con rebote: sin esto cada tecla sería una consulta a la base.
  const [searchAplicada, setSearchAplicada] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [categories, setCategories] = useState<Database['public']['Tables']['categories']['Row'][]>([]);

  // Exclusividad por grupo de tiendas
  const [storeGroups, setStoreGroups] = useState<StoreGroup[]>([]);
  const [selectedGroupFilter, setSelectedGroupFilter] = useState('');
  // Productos que propusieron los tenderos desde la carga masiva.
  const [reviewFilter, setReviewFilter] = useState<'' | 'pending'>('');
  // Los que necesitan una foto real: sin foto (la cajita) o con la imagen blanca.
  const [photoFilter, setPhotoFilter] = useState<'' | PhotoFilter>('');
  const review = usePendingReview();
  const [mergeTarget, setMergeTarget] = useState<Product | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string | number>>(new Set());
  const [bulkGroupId, setBulkGroupId] = useState('');
  const [isApplyingGroup, setIsApplyingGroup] = useState(false);
  const [isGroupConfirmOpen, setIsGroupConfirmOpen] = useState(false);
  const [groupError, setGroupError] = useState<string | null>(null);

  // Rebote del buscador: 350 ms sin teclear antes de ir al servidor.
  useEffect(() => {
    const t = setTimeout(() => setSearchAplicada(normalizeText(searchQuery)), 350);
    return () => clearTimeout(t);
  }, [searchQuery]);

  useEffect(() => {
    fetch('/api/admin/store-groups')
      .then((res) => res.json())
      .then((data) => {
        if (data.data) setStoreGroups(data.data);
      })
      .catch((err) => console.error('Error fetching store groups:', err));
  }, []);

  const groupNameById = React.useMemo(
    () => new Map(storeGroups.map((group) => [group.id, group.name])),
    [storeGroups]
  );

  // Unidades de medida, para la columna «Unidad» de la tabla.
  const [units, setUnits] = useState<MasterOptions['units']>([]);
  useEffect(() => {
    fetch('/api/measurement-units')
      .then((res) => res.json())
      .then((data) => {
        if (data.data) setUnits(data.data);
      })
      .catch((err) => console.error('Error fetching units:', err));
  }, []);

  // Fetch categories for filtering dropdown
  useEffect(() => {
    fetch('/api/categories')
      .then((res) => res.json())
      .then((data) => {
        if (data.data) setCategories(data.data);
      })
      .catch((err) => console.error('Error fetching categories:', err));
  }, []);

  // La categoría elegida y sus subcategorías, y las opciones «Madre > Sub».
  const selectedCategoryIds = React.useMemo(
    () => categoryWithDescendants(categories, selectedCategory),
    [selectedCategory, categories]
  );
  const sortedCategories = React.useMemo(() => categoryFilterOptions(categories), [categories]);

  const totalPages = Math.max(1, Math.ceil(total / rowsPerPage));

  // Vuelve a la primera página cuando cambia lo que se está filtrando: quedarse
  // en la página 7 de un resultado que ahora tiene dos es quedarse en blanco.
  useEffect(() => {
    setPage(1);
  }, [searchAplicada, selectedCategory, selectedGroupFilter, reviewFilter, photoFilter, rowsPerPage, sort]);

  /**
   * La única consulta al servidor. Se vuelve a lanzar cuando cambia cualquier
   * cosa que la define, y `fetchProducts` descarta las respuestas que lleguen
   * fuera de orden.
   */
  const recargar = React.useCallback(() => {
    fetchProducts({
      page,
      pageSize: rowsPerPage,
      search: searchAplicada,
      categoryIds: selectedCategoryIds,
      group: selectedGroupFilter,
      review: reviewFilter,
      photo: photoFilter,
      sort: masterSortField(sort.key),
      dir: sort.order,
    });
    review.refreshCount();
  }, [
    fetchProducts, page, rowsPerPage, searchAplicada,
    selectedCategoryIds, selectedGroupFilter, reviewFilter, photoFilter, sort, review.refreshCount,
  ]);

  useEffect(() => {
    recargar();
  }, [recargar]);

  useEffect(() => {
    if (!loading) yaCargoUnaVez.current = true;
  }, [loading]);

  const bulkGroupName = bulkGroupId ? groupNameById.get(bulkGroupId) : null;

  const bulkGroupMessage = bulkGroupName
    ? `Se marcarán ${selectedIds.size} producto(s) como exclusivos de "${bulkGroupName}". Solo los comercios de ese grupo podrán publicarlos.`
    : `Se volverán públicos ${selectedIds.size} producto(s). Cualquier comercio podrá publicarlos con sus imágenes.`;

  const handleApplyGroup = async () => {
    if (selectedIds.size === 0) return;

    setIsApplyingGroup(true);
    try {
      const res = await fetch('/api/products/bulk-group', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product_ids: Array.from(selectedIds),
          owner_group_id: bulkGroupId || null,
        }),
      });

      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || 'Error al aplicar el grupo');
      }

      setSelectedIds(new Set());
      setIsGroupConfirmOpen(false);
      recargar();
    } catch (err: unknown) {
      setIsGroupConfirmOpen(false);
      setGroupError(err instanceof Error ? err.message : 'Error al aplicar el grupo');
    } finally {
      setIsApplyingGroup(false);
    }
  };

  /**
   * La tabla tipo Excel. Las opciones de categoría son las que pueden tener
   * productos: las subcategorías activas («Madre › Sub») y las madres sin hijas.
   */
  const gridOptions = React.useMemo<MasterOptions>(() => {
    return { categories: leafCategoryOptions(categories), units, groups: storeGroups };
  }, [categories, units, storeGroups]);

  const recargarAsync = React.useCallback(async () => recargar(), [recargar]);
  const grid = useMasterGrid(products, gridOptions, recargarAsync);

  const selection = React.useMemo(
    () => ({
      selected: selectedIds,
      toggle: (id: string) =>
        setSelectedIds((prev) => {
          const next = new Set(prev);
          if (next.has(id)) next.delete(id);
          else next.add(id);
          return next;
        }),
    }),
    [selectedIds]
  );

  const rowActions = (item: Product) => (
    <div className="flex gap-1">
      {item.review_status === 'pending' && (
        <>
          <button
            onClick={() => review.approve(item.id, item.name).then(recargar)}
            title="Aprobar: pasa al catálogo de todos los comercios"
            className="p-1.5 hover:bg-mm-gbg rounded-full text-mm-txw hover:text-ok transition-colors"
          >
            <Check className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setMergeTarget(item)}
            title="Unir con un producto que ya existe"
            className="p-1.5 hover:bg-mm-gbg rounded-full text-mm-txw hover:text-mm-g transition-colors"
          >
            <Merge className="w-3.5 h-3.5" />
          </button>
        </>
      )}
      <button
        onClick={() => { setEditingProduct(item); setIsModalOpen(true); }}
        title="Editar (foto y banderas)"
        className="p-1.5 hover:bg-mm-gbg rounded-full text-mm-txw hover:text-mm-g transition-colors"
      >
        <Edit2 className="w-3.5 h-3.5" />
      </button>
      <button
        onClick={() => setDeleteTarget(item)}
        title="Eliminar"
        className="p-1.5 hover:bg-mm-gbg rounded-full text-mm-txw hover:text-r transition-colors"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  );

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await deleteProduct(deleteTarget.id);
      recargar();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error eliminando el producto';
      setDeleteError(msg);
    } finally {
      setIsDeleting(false);
      setDeleteTarget(null);
    }
  };

  /**
   * La pantalla completa de carga es solo para la PRIMERA vez.
   *
   * Ahora cada tecla del buscador lanza una consulta; si `loading` siguiera
   * reemplazando toda la página, el campo de búsqueda desaparecería y perdería
   * el foco a media palabra. Después de la primera carga, el estado de espera se
   * muestra sin desmontar nada.
   */
  if (loading && !yaCargoUnaVez.current) {
    return <div className="p-8 text-center text-mm-txs">Cargando catálogo...</div>;
  }
  if (error && products.length === 0) {
    return <div className="p-8 text-center text-r">Error: {error}</div>;
  }

  return (
    <div className="p-4 sm:p-8 space-y-6 animate-fade-up">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-display text-mm-g">Catálogo Maestro</h2>
          <p className="text-sm text-mm-txs mt-1">Productos preestablecidos disponibles para los comercios.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button size="sm" variant="outline" onClick={() => setIsBulkImportOpen(true)}>
            <Upload className="w-4 h-4 mr-2" /> Carga masiva
          </Button>
          <Button size="sm" variant="outline" onClick={() => setIsImagesOpen(true)}>
            <ImagePlus className="w-4 h-4 mr-2" /> Cargar imágenes
          </Button>
          <Button size="sm" onClick={() => { setEditingProduct(null); setIsModalOpen(true); }}>
            <Plus className="w-4 h-4 mr-2" /> Nuevo Item
          </Button>
        </div>
      </div>

      {/* Lo que propusieron los tenderos: solo se ofrece si hay algo que revisar
          o si el filtro ya está puesto. */}
      {(review.count > 0 || reviewFilter) && (
        <button
          type="button"
          onClick={() => setReviewFilter((f) => (f ? '' : 'pending'))}
          className={cn(
            'flex items-center gap-2 px-4 py-2 rounded-2xl border text-sm font-bold transition-colors',
            reviewFilter
              ? 'bg-mm-g text-white border-mm-g'
              : 'bg-lima-clara text-tinta border-lima hover:bg-lima'
          )}
        >
          <Clock className="w-4 h-4" />
          {reviewFilter
            ? 'Ver todo el catálogo'
            : `${review.count} producto${review.count === 1 ? '' : 's'} nuevo${review.count === 1 ? '' : 's'} de comerciantes por revisar`}
        </button>
      )}

      {/* Filtros de Búsqueda y Categoría */}
      <div className="flex flex-col sm:flex-row gap-4 bg-white p-4 rounded-2xl border border-mm-crd shadow-sm">
        <div className="flex-1 relative flex items-center">
          <Search className="w-4 h-4 text-mm-txw absolute left-4 pointer-events-none" />
          <input
            type="text"
            placeholder="Buscar por nombre o descripción..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-11 pr-4 py-2.5 rounded-xl border border-mm-crd bg-white focus:border-mm-g outline-none transition-all text-sm text-mm-g placeholder:text-mm-txw"
          />
        </div>
        <div className="w-full sm:w-64">
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="w-full px-4 py-2.5 rounded-xl border border-mm-crd bg-white focus:border-mm-g outline-none transition-all text-sm text-mm-g cursor-pointer"
          >
            <option value="" className="text-mm-txw">Todas las categorías</option>
            {sortedCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.displayName}
              </option>
            ))}
          </select>
        </div>
        <div className="w-full sm:w-56">
          <select
            value={selectedGroupFilter}
            onChange={(e) => setSelectedGroupFilter(e.target.value)}
            className="w-full px-4 py-2.5 rounded-xl border border-mm-crd bg-white focus:border-mm-g outline-none transition-all text-sm text-mm-g cursor-pointer"
          >
            <option value="">Exclusividad: todas</option>
            <option value={PUBLIC_FILTER}>Solo públicos</option>
            {storeGroups.map((group) => (
              <option key={group.id} value={group.id}>{group.name}</option>
            ))}
          </select>
        </div>
        <div className="w-full sm:w-48">
          <select
            value={photoFilter}
            onChange={(e) => setPhotoFilter(isPhotoFilter(e.target.value) ? e.target.value : '')}
            className="w-full px-4 py-2.5 rounded-xl border border-mm-crd bg-white focus:border-mm-g outline-none transition-all text-sm text-mm-g cursor-pointer"
          >
            <option value="">Foto: todas</option>
            {PHOTO_FILTERS.map((f) => (
              <option key={f} value={f}>{PHOTO_FILTER_LABELS[f]}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Acción masiva: aparece solo con filas seleccionadas */}
      {selectedIds.size > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 bg-mm-gbg/40 p-4 rounded-2xl border border-mm-crd">
          <span className="text-sm font-bold text-mm-g">
            {selectedIds.size} producto(s) seleccionado(s)
          </span>
          <select
            value={bulkGroupId}
            onChange={(e) => setBulkGroupId(e.target.value)}
            className="px-4 py-2 rounded-xl border border-mm-crd bg-white focus:border-mm-g outline-none text-sm text-mm-g cursor-pointer"
          >
            <option value="">Público (cualquier comercio)</option>
            {storeGroups.map((group) => (
              <option key={group.id} value={group.id}>Exclusivo de {group.name}</option>
            ))}
          </select>
          <Button size="sm" onClick={() => setIsGroupConfirmOpen(true)} disabled={isApplyingGroup}>
            {isApplyingGroup ? 'Aplicando...' : 'Aplicar'}
          </Button>
          <BulkIvaAction
            selectedIds={Array.from(selectedIds, String)}
            onApplied={() => {
              setSelectedIds(new Set());
              recargar();
            }}
          />
          <Button size="sm" variant="outline" onClick={() => setSelectedIds(new Set())}>
            Quitar selección
          </Button>
        </div>
      )}

      {/* Con datos ya en pantalla, el error y la espera se muestran sin desmontar
          la tabla ni el buscador. */}
      {error && products.length > 0 && (
        <div className="rounded-2xl bg-rl px-4 py-3 text-sm font-medium text-r">{error}</div>
      )}

      <div className={loading ? 'pointer-events-none opacity-60 transition-opacity' : 'transition-opacity'}>
      <MasterCatalogGrid
        products={products}
        grid={grid}
        options={gridOptions}
        rowActions={rowActions}
        selection={selection}
        page={page}
        totalPages={totalPages}
        onPageChange={setPage}
        rowsPerPage={rowsPerPage}
        onRowsPerPageChange={setRowsPerPage}
        total={total}
        sortKey={sort.key}
        sortOrder={sort.order}
        onSort={(key) => setSort((actual) => nextSort(actual, key))}
      />
      </div>

      {isModalOpen && (
        <ProductModal
          isOpen={isModalOpen}
          onClose={() => { setIsModalOpen(false); setEditingProduct(null); }}
          onSave={async (id, data) => {
            await saveProduct(id, data);
            recargar();
          }}
          initialData={editingProduct}
        />
      )}

      <MergeProductModal
        product={mergeTarget}
        onClose={() => setMergeTarget(null)}
        onMerged={recargar}
      />

      <ConfirmModal
        isOpen={!!review.error}
        onClose={review.clearError}
        onConfirm={review.clearError}
        title="No se pudo aprobar"
        message={review.error || ''}
        variant="danger"
        confirmText="Entendido"
        hideCancel
      />

      <BulkImportModal
        isOpen={isBulkImportOpen}
        onClose={() => setIsBulkImportOpen(false)}
        onImported={recargar}
      />

      <ImageBulkUploadModal
        isOpen={isImagesOpen}
        onClose={() => setIsImagesOpen(false)}
        onUploaded={recargar}
      />

      <ConfirmModal
        isOpen={isGroupConfirmOpen}
        onClose={() => setIsGroupConfirmOpen(false)}
        onConfirm={handleApplyGroup}
        title={bulkGroupName ? 'Marcar como exclusivos' : 'Volver públicos'}
        message={bulkGroupMessage}
        variant={bulkGroupName ? 'warning' : 'info'}
        confirmText="Aplicar"
        isLoading={isApplyingGroup}
      />

      <ConfirmModal
        isOpen={!!groupError}
        onClose={() => setGroupError(null)}
        onConfirm={() => setGroupError(null)}
        title="No se pudo aplicar el grupo"
        message={groupError || ''}
        variant="danger"
        confirmText="Entendido"
        hideCancel
      />

      <ConfirmModal
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Eliminar producto"
        message={`¿Estás seguro de eliminar "${deleteTarget?.name}" del catálogo? Esta acción no se puede deshacer.`}
        variant="danger"
        confirmText="Eliminar"
        isLoading={isDeleting}
      />

      <ConfirmModal
        isOpen={!!deleteError}
        onClose={() => setDeleteError(null)}
        onConfirm={() => setDeleteError(null)}
        title="No se puede eliminar"
        message={deleteError || ''}
        variant="warning"
        confirmText="Entendido"
        hideCancel
      />
    </div>
  );
}
