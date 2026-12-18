import React from 'react';
import { Search, Plus, Edit2, Trash2, AlertCircle, CheckCircle2, Zap, History, Upload, ImagePlus, FileDown, FileUp, X, CircleDollarSign } from 'lucide-react';
import { useProducts } from '../hooks/use-products';
import { usePriceGrid } from '@/features/store-products/hooks/usePriceGrid';
import { PriceGrid } from '@/features/store-products/components/PriceGrid';
import { PriceHistoryModal } from '@/features/store-products/components/PriceHistoryModal';
import { toPriceGridRow } from '../utils/price-grid-row';
import { usePriceWorkbook } from '../hooks/use-price-workbook';
import { StockChart } from './stock-chart';
import { ProductModal } from './product-modal';
import { StockHistoryModal } from './StockHistoryModal';
import { StockMovementModal } from './StockMovementModal';
import { BulkImportModal } from './bulk-import-modal';
import { ImageBulkUploadModal } from '@/features/catalog-images/components/ImageBulkUploadModal';
import { useHasImageTargets } from '@/features/catalog-images/hooks/use-has-image-targets';
import { ConfirmModal } from '@/components/ui/confirm-modal/ConfirmModal';
import { useDeleteConfirm } from '@/components/ui/confirm-modal/hooks/use-delete-confirm';
import type { Product } from '@/features/products/types/product.types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils/cn';

export function ProductsView() {
  const {
    allProducts,
    filteredProducts,
    outOfStockProducts,
    lowestStockProducts,
    lowestStockItem,
    search,
    setSearch,
    selectedStore,
    setSelectedStore,
    selectedCategory,
    setSelectedCategory,
    categories,
    categoryOptions,
    isModalOpen,
    setIsModalOpen,
    editingProduct,
    newProduct,
    setNewProduct,
    catalog,
    units,
    handleOpenAdd,
    handleOpenEdit,
    handleAddProduct,
    handleDeleteProduct,
    toggleProductActive,
    fetchStoreProducts,
    stores,
    storeId,
    storeName,
    selectStore,
  } = useProducts();

  const [isBulkImportOpen, setIsBulkImportOpen] = React.useState(false);
  const [isImagesOpen, setIsImagesOpen] = React.useState(false);
  // Solo las tiendas de un grupo (o con productos propuestos) tienen fotos propias.
  const puedeCargarImagenes = useHasImageTargets(storeId || undefined);
  const [selectedProductForHistory, setSelectedProductForHistory] = React.useState<any | null>(null);
  const [isHistoryOpen, setIsHistoryOpen] = React.useState(false);
  const [selectedProductForMovement, setSelectedProductForMovement] = React.useState<any | null>(null);
  const [isMovementOpen, setIsMovementOpen] = React.useState(false);
  const [priceHistoryFor, setPriceHistoryFor] = React.useState<{ id: string; name: string } | null>(null);

  // La tabla tipo Excel trabaja sobre todos los productos (un filtro no borra
  // los cambios) y pinta los filtrados.
  const gridRows = React.useMemo(() => allProducts.map((p) => toPriceGridRow(p, categories)), [allProducts, categories]);
  const visibleRows = React.useMemo(
    () => filteredProducts.map((p) => toPriceGridRow(p, categories)),
    [filteredProducts, categories]
  );
  const productById = React.useMemo(() => new Map(allProducts.map((p) => [String(p.id), p])), [allProducts]);
  const grid = usePriceGrid(gridRows, units, fetchStoreProducts);

  // Exportar e importar Excel: todos los productos, no solo los filtrados.
  const storeNameById = React.useMemo(() => new Map(stores.map((s) => [String(s.id), s.name])), [stores]);
  const unitAbbr = React.useMemo(() => new Map(units.map((u) => [u.id, u.abbreviation || u.name])), [units]);
  const excel = usePriceWorkbook({
    grid,
    targets: gridRows,
    units,
    storeLabel: stores.length > 1 ? 'mis comercios' : storeName || 'mi comercio',
    withStore: stores.length > 1,
    products: () =>
      gridRows.map((r) => ({
        id: r.id,
        code: r.code,
        name: r.name,
        storeName: storeNameById.get(String(productById.get(r.id)?.storeId ?? '')) ?? '',
        categoryLabel: r.categoryLabel,
        unit: unitAbbr.get(r.values.unitId ?? '') ?? '',
        price: r.values.price,
        wsPrice: r.values.wsPrice,
        wsMin: r.values.wsMin,
        stock: r.values.stock,
        ivaRate: r.ivaRate,
        isActive: r.values.isActive,
      })),
    onImported: () => {
      setSearch('');
      setSelectedCategory('');
      setSelectedStore('');
    },
  });

  /**
   * La papelera hace una de dos cosas según el producto.
   *
   * Si ya aparece en algún pedido no se puede borrar —`order_items` lo impide en
   * la base— y lo razonable es desactivarlo: deja de verse en la tienda y el
   * historial de ventas queda intacto. Si no tiene pedidos, se borra de verdad,
   * pero antes se avisa de lo que se va en cascada, que hoy nadie ve venir.
   */
  const conPedidos = (item: Product) => (item.orderCount ?? 0) > 0;

  const borrado = useDeleteConfirm<Product>((item) =>
    conPedidos(item)
      ? toggleProductActive(item.id, false)
      : handleDeleteProduct(item.id)
  );

  const actions = (item: Product) => (
    <div className="flex gap-2">
      <button 
        className="p-2 hover:bg-mm-gbg rounded-full text-mm-txw hover:text-mm-g transition-colors"
        onClick={() => {
          setSelectedProductForMovement(item);
          setIsMovementOpen(true);
        }}
        title="Registrar Movimiento de Inventario"
      >
        <Plus className="w-4 h-4" />
      </button>
      <button 
        className="p-2 hover:bg-mm-gbg rounded-full text-mm-txw hover:text-mm-g transition-colors"
        onClick={() => {
          setSelectedProductForHistory(item);
          setIsHistoryOpen(true);
        }}
        title="Ver Bitácora de Inventario"
      >
        <History className="w-4 h-4" />
      </button>
      <button
        className="p-2 hover:bg-mm-gbg rounded-full text-mm-txw hover:text-mm-g transition-colors"
        onClick={() => setPriceHistoryFor({ id: String(item.id), name: item.name })}
        title="Historial de precios"
      >
        <CircleDollarSign className="w-4 h-4" />
      </button>
      <button 
        className="p-2 hover:bg-mm-gbg rounded-full text-mm-txw hover:text-mm-g transition-colors"
        onClick={() => handleOpenEdit(item)}
      >
        <Edit2 className="w-4 h-4" />
      </button>
      <button 
        className="p-2 hover:bg-mm-gbg rounded-full text-mm-txw hover:text-r transition-colors"
        onClick={() => borrado.ask(item)}
        title="Eliminar"
      >
        <Trash2 className="w-4 h-4" />
      </button>
    </div>
  );

  return (
    <div className="p-6 lg:p-10 space-y-10">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h1 className="text-4xl font-display text-mm-g mb-2">Productos</h1>
          <p className="text-mm-txs">Gestiona tus productos, precios y existencias.</p>
        </div>
        <div data-tour="productos-excel" className="flex flex-wrap gap-3">
          <Button variant="outline" onClick={() => setIsBulkImportOpen(true)} disabled={!storeId}>
            <Upload className="w-5 h-5 mr-1" /> Carga masiva
          </Button>
          <Button variant="outline" onClick={excel.exportar} loading={excel.exporting} disabled={gridRows.length === 0}>
            <FileDown className="w-5 h-5 mr-1" /> Exportar Excel
          </Button>
          <Button variant="outline" onClick={excel.pedirArchivo} loading={excel.importing} disabled={gridRows.length === 0}>
            <FileUp className="w-5 h-5 mr-1" /> Importar Excel
          </Button>
          <input
            ref={excel.fileInput}
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="hidden"
            onChange={(e) => excel.importar(e.target.files?.[0])}
          />
          {puedeCargarImagenes && (
            <Button variant="outline" onClick={() => setIsImagesOpen(true)}>
              <ImagePlus className="w-5 h-5 mr-1" /> Cargar imágenes
            </Button>
          )}
          <Button onClick={handleOpenAdd} className="shadow-lg shadow-mm-g/10">
            <Plus className="w-5 h-5 mr-1" /> Agregar
          </Button>
        </div>
      </div>

      {/* Analytics Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 min-w-0">
          <StockChart products={filteredProducts} />
        </div>

        {/* Stock Info Cards */}
        <div className="space-y-6">
          <div className="bg-mm-g p-8 rounded-[40px] text-white shadow-xl shadow-mm-g/20 relative overflow-hidden group">
            <div className="absolute top-0 right-0 p-8 opacity-10 group-hover:scale-110 transition-transform">
              <Zap className="w-24 h-24" />
            </div>
            <div className="relative z-10">
              <p className="text-[10px] font-black uppercase opacity-60 tracking-widest mb-1">Stock más Bajo</p>
              {lowestStockItem ? (
                <>
                  <h4 className="text-2xl font-display mb-4 truncate pr-12">
                    {lowestStockItem.name}
                  </h4>
                  <div className="flex items-end gap-2">
                    <span className="text-5xl font-bold font-display tabular-nums">
                      {lowestStockItem.stock}
                    </span>
                    <span className="text-sm font-bold opacity-80 mb-2 uppercase tracking-widest">
                      {lowestStockItem.unit}s
                    </span>
                  </div>
                </>
              ) : (
                <p className="text-sm opacity-60">Sin productos registrados</p>
              )}
            </div>
          </div>
          
          <div className="bg-white p-8 rounded-[40px] border border-mm-crd shadow-sm">
            <div className="flex items-center gap-4 mb-8">
              <div className={cn(
                "w-12 h-12 rounded-2xl flex items-center justify-center shrink-0",
                outOfStockProducts.length > 0 ? "bg-rl text-r" : "bg-okl text-ok"
              )}>
                {outOfStockProducts.length > 0 ? <AlertCircle className="w-6 h-6" /> : <CheckCircle2 className="w-6 h-6" />}
              </div>
              <div>
                <p className="text-[10px] font-black uppercase text-mm-txw tracking-widest leading-none mb-1">Menor stock</p>
                <p className="font-bold text-mm-g leading-tight">
                  {outOfStockProducts.length === 0
                    ? 'Ningún producto agotado'
                    : `${outOfStockProducts.length} ${outOfStockProducts.length === 1 ? 'producto agotado' : 'productos agotados'}`}
                </p>
              </div>
            </div>
            <div className="space-y-4">
              {lowestStockProducts.slice(0, 3).map(p => (
                <div key={p.id} className="flex items-center justify-between group p-3 hover:bg-mm-gbg/30 rounded-2xl transition-all">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-mm-gbg flex items-center justify-center text-xl overflow-hidden border border-mm-crd shadow-sm">
                      {p.image ? <img src={p.image} className="w-full h-full object-cover" /> : p.emoji}
                    </div>
                    <div>
                      <p className="text-xs font-bold text-mm-g">{p.name}</p>
                      <p className="text-[9px] text-mm-txw font-black uppercase">{p.unit}</p>
                    </div>
                  </div>
                  <Badge variant={p.stock <= 0 ? 'error' : 'default'} className="py-1 px-2 text-[10px]">
                    {p.stock <= 0 ? 'Agotado' : `${p.stock} ${p.unit}`}
                  </Badge>
                </div>
              ))}
              {lowestStockProducts.length === 0 && (
                <div className="text-center py-6">
                  <CheckCircle2 className="w-10 h-10 text-ok/20 mx-auto mb-2" />
                  <p className="text-xs text-mm-txw font-bold italic">Sin productos publicados</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* La tabla con sus filtros encima: búsqueda, tienda y categoría */}
      <section className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-white p-4 rounded-2xl border border-mm-crd shadow-sm animate-fade-up">
          {/* Buscador */}
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-mm-txw absolute left-4 pointer-events-none" />
            <input
              type="text"
              placeholder="Buscar por producto, código o descripción..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-11 pr-4 py-2.5 rounded-xl border border-mm-crd bg-white focus:border-mm-g outline-none transition-all text-sm text-mm-g placeholder:text-mm-txw"
            />
          </div>

          {/* Tienda */}
          <div>
            <select
              value={selectedStore}
              onChange={(e) => {
                const val = e.target.value;
                setSelectedStore(val);
                if (val) selectStore(val);
              }}
              className="w-full px-4 py-2.5 rounded-xl border border-mm-crd bg-white focus:border-mm-g outline-none transition-all text-sm text-mm-g cursor-pointer"
            >
              <option value="" className="text-mm-txw">Todos los comercios</option>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          {/* Categoría */}
          <div>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-mm-crd bg-white focus:border-mm-g outline-none transition-all text-sm text-mm-g cursor-pointer"
            >
              <option value="" className="text-mm-txw">Todas las categorías</option>
              {categoryOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.displayName}
                </option>
              ))}
            </select>
          </div>
        </div>

        {excel.summary && (
          <div
            role="status"
            className={cn(
              'flex items-start justify-between gap-4 rounded-2xl border px-4 py-3 text-sm',
              excel.summary.tone === 'ok' ? 'border-salvia/30 bg-okl text-tinta' : 'border-r/30 bg-rl text-r'
            )}
          >
            <div className="space-y-1">
              <p className="font-semibold">{excel.summary.title}</p>
              {excel.summary.notes.map((n) => (
                <p key={n} className="text-xs">{n}</p>
              ))}
            </div>
            <button
              type="button"
              onClick={excel.dismissSummary}
              aria-label="Cerrar aviso"
              className="rounded-full p-1 hover:bg-black/5"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* La tabla se edita como Excel: precio, mayorista, stock y publicado. */}
        <PriceGrid
          rows={visibleRows}
          grid={grid}
          units={units}
          showCategory
          rowActions={(row) => {
            const p = productById.get(row.id);
            return p ? actions(p) : null;
          }}
        />
      </section>

      {/* Product Modal */}
      <ProductModal 
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        editingProduct={editingProduct}
        catalog={catalog}
        units={units}
        newProduct={newProduct}
        setNewOfferProduct={setNewProduct}
        onSubmit={handleAddProduct}
      />

      <ConfirmModal
        isOpen={excel.confirmOpen}
        onClose={excel.cancelar}
        onConfirm={excel.confirmar}
        title="Tienes cambios sin guardar"
        message="Lo que traiga el archivo se suma a los cambios que ya tienes en la tabla. Si prefieres empezar de cero, cancela y dale «Descartar» primero."
        confirmText="Importar de todas formas"
        variant="warning"
      />

      {/* Bulk Import Modal */}
      <BulkImportModal
        isOpen={isBulkImportOpen}
        onClose={() => setIsBulkImportOpen(false)}
        storeId={storeId}
        storeName={storeName}
        onImported={fetchStoreProducts}
      />

      <ImageBulkUploadModal
        isOpen={isImagesOpen}
        onClose={() => setIsImagesOpen(false)}
        onUploaded={fetchStoreProducts}
        storeId={storeId || undefined}
      />

      <PriceHistoryModal
        product={priceHistoryFor}
        onClose={() => setPriceHistoryFor(null)}
        onReverted={fetchStoreProducts}
      />

      {/* Stock History Modal */}
      <StockHistoryModal 
        isOpen={isHistoryOpen}
        onClose={() => {
          setIsHistoryOpen(false);
          setSelectedProductForHistory(null);
        }}
        product={selectedProductForHistory}
      />

      {/* Stock Movement Modal */}
      <StockMovementModal 
        isOpen={isMovementOpen}
        onClose={() => {
          setIsMovementOpen(false);
          setSelectedProductForMovement(null);
        }}
        onSuccess={fetchStoreProducts}
        product={selectedProductForMovement}
      />

      <ConfirmModal
        isOpen={!!borrado.target}
        onClose={borrado.cancel}
        onConfirm={borrado.confirm}
        isLoading={borrado.isDeleting}
        variant={borrado.target && conPedidos(borrado.target) ? 'warning' : 'danger'}
        confirmText={
          borrado.target && conPedidos(borrado.target) ? 'Sí, desactivar' : 'Sí, eliminar'
        }
        title={
          borrado.target && conPedidos(borrado.target)
            ? 'Este producto no se puede eliminar'
            : 'Eliminar producto'
        }
        message={
          borrado.target && conPedidos(borrado.target) ? (
            <>
              <span className="font-bold text-mm-g">{borrado.target.name}</span> aparece en{' '}
              <span className="font-bold text-mm-g">
                {borrado.target.orderCount}{' '}
                {borrado.target.orderCount === 1 ? 'pedido' : 'pedidos'}
              </span>
              . Eliminarlo se llevaría por delante ese historial de ventas, así que la base no
              lo permite.
              {'\n\n'}
              Lo que sí puedes hacer es <span className="font-bold">desactivarlo</span>: deja de
              mostrarse en tu comercio de inmediato y los pedidos viejos siguen completos. Puedes
              volver a publicarlo cuando quieras.
            </>
          ) : (
            <>
              ¿Eliminar <span className="font-bold text-mm-g">{borrado.target?.name}</span> de tu
              inventario?
              {'\n\n'}
              Se borrarán también sus ofertas y su bitácora de movimientos de inventario. No se
              puede deshacer.
              {'\n\n'}
              Si solo quieres dejar de venderlo, desactívalo con el ojo en vez de eliminarlo.
            </>
          )
        }
      />

      <ConfirmModal
        isOpen={!!borrado.error}
        onClose={borrado.dismissError}
        onConfirm={borrado.dismissError}
        title="No se pudo completar"
        message={borrado.error || ''}
        variant="warning"
        confirmText="Entendido"
        hideCancel
      />
    </div>
  );
}
