import React, { useState, useEffect, useMemo } from 'react';
import { Modal } from '@/components/ui/modal/modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/form-fields';
import { Database } from '../../../../types/database_generated';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { PRODUCT_CODE_MAX_LENGTH } from '@/lib/products/product-code';
import { resolveCategory, splitCategory, type CategoryChoice, type PickerCategory } from '@/lib/categories/picker';
import { CategoryPicker } from './CategoryPicker';
import { updateCatalogCategory } from '../services/catalog-category';

type StoreProduct = Database['public']['Tables']['store_products']['Row'];
type CatalogProduct = Database['public']['Tables']['catalog_products']['Row'];
type Store = Database['public']['Tables']['stores']['Row'];
type Unit = Database['public']['Tables']['measurement_units']['Row'];

interface StoreProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (id: string | null, data: Partial<StoreProduct>) => Promise<boolean>;
  initialData: StoreProduct | null;
}

export function StoreProductModal({ isOpen, onClose, onSave, initialData }: StoreProductModalProps) {
  const [loading, setLoading] = useState(false);
  const [catalogProducts, setCatalogProducts] = useState<CatalogProduct[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [categories, setCategories] = useState<PickerCategory[]>([]);
  // La categoría es del producto del catálogo, no de la tienda: se elige acá y,
  // si cambia, se guarda en el catálogo maestro (vale para todas las tiendas).
  const [categoria, setCategoria] = useState<CategoryChoice>({ parentId: '', subId: '' });
  const [categoriaError, setCategoriaError] = useState<string | undefined>();
  
  const [formData, setFormData] = useState({
    catalog_product_id: '',
    store_id: '',
    code: '',
    unit_id: '',
    price_per_unit: '',
    stock: '',
    min_order_qty: '1',
    wholesale_price: '',
    wholesale_min_qty: '',
    is_active: true,
    is_featured: false,
  });

  useEffect(() => {
    fetch('/api/products').then(res => res.json()).then(data => { if (data.data) setCatalogProducts(data.data); });
    fetch('/api/stores').then(res => res.json()).then(data => { if (data.data) setStores(data.data); });
    fetch('/api/measurement-units').then(res => res.json()).then(data => { if (data.data) setUnits(data.data); });
    fetch('/api/categories').then(res => res.json()).then(data => { if (data.data) setCategories(data.data); });
  }, []);

  // La categoría guardada del producto elegido.
  const productoElegido = catalogProducts.find((p) => p.id === formData.catalog_product_id);
  const categoriaGuardada = productoElegido?.category_id ?? null;
  useEffect(() => {
    setCategoria(splitCategory(categories, categoriaGuardada));
    setCategoriaError(undefined);
  }, [categories, categoriaGuardada, formData.catalog_product_id]);

  useEffect(() => {
    if (initialData) {
      setFormData({
        catalog_product_id: initialData.catalog_product_id,
        store_id: initialData.store_id,
        code: initialData.code || '',
        unit_id: initialData.unit_id,
        price_per_unit: initialData.price_per_unit.toString(),
        stock: initialData.stock.toString(),
        min_order_qty: initialData.min_order_qty.toString(),
        wholesale_price: initialData.wholesale_price?.toString() || '',
        wholesale_min_qty: initialData.wholesale_min_qty?.toString() || '',
        is_active: initialData.is_active,
        is_featured: (initialData as any).is_featured || false,
      });
    } else {
      setFormData({
        catalog_product_id: '', store_id: '', code: '', unit_id: '',
        price_per_unit: '', stock: '0', min_order_qty: '1',
        wholesale_price: '', wholesale_min_qty: '', is_active: true,
        is_featured: false,
      });
    }
  }, [initialData]);

  // Los productos exclusivos de un grupo solo los puede publicar ese grupo, así
  // que al elegir la tienda el catálogo se recorta a lo que ella puede recibir.
  // El servidor lo rechaza igual con 403; esto evita ofrecer lo imposible.
  const eligibleCatalogProducts = useMemo(() => {
    if (!formData.store_id) return catalogProducts;
    const store = stores.find((s) => s.id === formData.store_id);
    const storeGroupId = store?.store_group_id ?? null;
    return catalogProducts.filter(
      (product) => !product.owner_group_id || product.owner_group_id === storeGroupId
    );
  }, [catalogProducts, stores, formData.store_id]);

  useEffect(() => {
    if (initialData) return;
    if (
      formData.catalog_product_id &&
      !eligibleCatalogProducts.some((product) => product.id === formData.catalog_product_id)
    ) {
      setFormData((prev) => ({ ...prev, catalog_product_id: '' }));
    }
  }, [eligibleCatalogProducts, formData.catalog_product_id, initialData]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target as HTMLInputElement;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? (e.target as HTMLInputElement).checked : value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      // Primero la categoría del catálogo, si cambió: si falla, no se guarda nada más.
      if (productoElegido) {
        const nueva = resolveCategory(categories, categoria);
        if (nueva !== categoriaGuardada) {
          if (!nueva) {
            setCategoriaError('Elige la subcategoría.');
            return;
          }
          try {
            await updateCatalogCategory(productoElegido.id, nueva);
          } catch (err) {
            setCategoriaError(err instanceof Error ? err.message : 'No se pudo cambiar la categoría.');
            return;
          }
          setCatalogProducts((prev) => prev.map((p) => (p.id === productoElegido.id ? { ...p, category_id: nueva } : p)));
        }
      }
      const success = await onSave(initialData?.id || null, formData as unknown as Partial<StoreProduct>);
      if (success) onClose();
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={initialData ? 'Editar Producto de Comercio' : 'Asignar Producto a Comercio'} maxWidth="max-w-2xl">
      <form onSubmit={handleSubmit} className="p-6 space-y-6">
        
        {/* Producto y Tienda */}
        <div className="grid sm:grid-cols-2 gap-4">
          <SearchableSelect
            label="Producto del Catálogo"
            required
            disabled={!!initialData}
            value={formData.catalog_product_id}
            onChange={(val) => setFormData(prev => ({ ...prev, catalog_product_id: val }))}
            placeholder="Selecciona un producto"
            options={eligibleCatalogProducts.map((p) => ({
              value: p.id,
              label: p.name,
              group: (p as any).categories?.name || undefined,
            }))}
          />
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-mm-txs ml-1">Comercio</label>
            <select name="store_id" value={formData.store_id} onChange={handleChange} required disabled={!!initialData}
              className="px-4 py-2.5 rounded-xl border border-mm-crd bg-white focus:border-mm-g outline-none transition-all text-sm disabled:opacity-50">
              <option value="">Selecciona un comercio</option>
              {stores.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
        </div>

        {productoElegido && (
          <div className="space-y-1.5">
            <CategoryPicker
              categories={categories}
              value={categoria}
              onChange={(v) => {
                setCategoria(v);
                setCategoriaError(undefined);
              }}
              error={categoriaError}
            />
            <p className="text-xs text-mm-txw ml-1">
              La categoría es del producto en el catálogo maestro: si la cambias, cambia en todos los comercios que
              lo venden.
            </p>
          </div>
        )}

        <div className="space-y-1.5">
          <Input
            label="Código del producto"
            name="code"
            value={formData.code}
            onChange={handleChange}
            maxLength={PRODUCT_CODE_MAX_LENGTH}
            placeholder="Opcional: se genera si lo dejas vacío"
          />
          <p className="text-xs text-mm-txw ml-1">
            Código propio del comercio para este producto. Único dentro de ese comercio. Si lo
            dejas vacío, MercaMesa le asigna uno (por ejemplo MM-000123).
          </p>
        </div>

        {/* Unidad, Precio y Stock */}
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-mm-txs ml-1">Unidad de Medida</label>
            <select name="unit_id" value={formData.unit_id} onChange={handleChange} required
              className="px-4 py-2.5 rounded-xl border border-mm-crd bg-white focus:border-mm-g outline-none transition-all text-sm">
              <option value="">Selecciona unidad</option>
              {units.map(u => <option key={u.id} value={u.id}>{u.name} ({u.abbreviation})</option>)}
            </select>
          </div>
          <Input label="Precio por Unidad" name="price_per_unit" type="number" value={formData.price_per_unit} onChange={handleChange} required placeholder="Ej: 2500" />
          <Input label="Stock Disponible" name="stock" type="number" value={formData.stock} onChange={handleChange} required placeholder="Ej: 100" />
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <Input label="Cantidad mínima por pedido" hint="El comprador no puede llevar menos, en la unidad del producto. 1 = sin mínimo." name="min_order_qty" type="number" value={formData.min_order_qty} onChange={handleChange} required placeholder="Ej: 1" />
          <Input label="Precio Mayorista" name="wholesale_price" type="number" value={formData.wholesale_price} onChange={handleChange} placeholder="Opcional" />
          <Input label="Cant. Mínima Mayorista" name="wholesale_min_qty" type="number" value={formData.wholesale_min_qty} onChange={handleChange} placeholder="Opcional" />
        </div>

        <div className="flex items-center gap-2 px-1">
          <input type="checkbox" id="is_active" name="is_active" checked={formData.is_active} onChange={handleChange} className="w-4 h-4 rounded border-mm-crd text-mm-g focus:ring-mm-g" />
          <label htmlFor="is_active" className="text-sm font-medium text-mm-txs">Disponible para la venta</label>
        </div>

        <div className="flex items-center gap-2 px-1">
          <input type="checkbox" id="is_featured" name="is_featured" checked={formData.is_featured} onChange={handleChange} className="w-4 h-4 rounded border-mm-crd text-mm-g focus:ring-mm-g" />
          <label htmlFor="is_featured" className="text-sm font-medium text-mm-txs">
            Destacar producto <span className="text-mm-txw">(máx. 5 por comercio)</span>
          </label>
        </div>

        <div className="pt-2 flex gap-3 pb-2">
          <Button type="button" variant="outline" className="flex-1" onClick={onClose} disabled={loading}>Cancelar</Button>
          <Button type="submit" className="flex-1" loading={loading}>
            {initialData ? 'Guardar Cambios' : 'Asignar a Comercio'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
