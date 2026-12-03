'use client';

import React, { useState, useMemo } from 'react';
import { Plus, Edit2, Trash2, Search, X, Store } from 'lucide-react';
import { useStoreCategories } from '../hooks/use-store-categories';
import { StoreCategoryRow } from '../types/settings.types';
import { Table } from '@/components/ui/table/components/Table';
import { ConfirmModal } from '@/components/ui/confirm-modal/ConfirmModal';
import { useDeleteConfirm } from '@/components/ui/confirm-modal/hooks/use-delete-confirm';
import { useTable } from '@/components/ui/table/hooks/useTable';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/form-fields';
import { motion, AnimatePresence } from 'motion/react';

export function StoreCategoriesTab() {
  const { categories, loading, error, saveCategory, deleteCategory } = useStoreCategories();
  const borrado = useDeleteConfirm<StoreCategoryRow>((item) => deleteCategory(item.id));
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<StoreCategoryRow | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    name: '',
    slug: '',
    description: '',
    sort_order: 0,
    is_active: true,
  });

  const filteredCategories = useMemo(() => {
    return categories.filter((cat) =>
      cat.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      cat.slug.toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [categories, searchTerm]);

  const {
    page, setPage, rowsPerPage, setRowsPerPage, sortKey, sortOrder, handleSort, paginatedData, totalPages
  } = useTable({ initialData: filteredCategories });

  const handleOpenAdd = () => {
    setEditingCategory(null);
    setFormData({
      name: '',
      slug: '',
      description: '',
      sort_order: 0,
      is_active: true,
    });
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (item: StoreCategoryRow) => {
    setEditingCategory(item);
    setFormData({
      name: item.name,
      slug: item.slug,
      description: item.description || '',
      sort_order: item.sort_order ?? 0,
      is_active: item.is_active,
    });
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    const autoSlug = val.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');
    setFormData((prev) => ({
      ...prev,
      name: val,
      slug: editingCategory ? prev.slug : autoSlug,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsSubmitting(true);
      setFormError(null);
      await saveCategory(editingCategory ? editingCategory.id : null, {
        name: formData.name,
        slug: formData.slug,
        description: formData.description || null,
        sort_order: Number(formData.sort_order),
        is_active: formData.is_active,
      });
      setIsModalOpen(false);
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Error al guardar');
    } finally {
      setIsSubmitting(false);
    }
  };

  const columns = [
    {
      key: 'name',
      label: 'Nombre',
      sortable: true,
      render: (item: StoreCategoryRow) => (
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-mm-gbg rounded-lg flex items-center justify-center text-mm-g font-bold shrink-0">
            <Store className="w-5 h-5 text-mm-g" />
          </div>
          <div>
            <span className="font-bold text-mm-g block">{item.name}</span>
            <span className="text-[10px] text-mm-txw uppercase font-mono">{item.slug}</span>
          </div>
        </div>
      ),
    },
    {
      key: 'sort_order',
      label: 'Orden',
      sortable: true,
      render: (item: StoreCategoryRow) => <span className="text-sm text-mm-g font-mono">{item.sort_order}</span>,
    },
    {
      key: 'store_count',
      label: 'En uso',
      sortable: true,
      render: (item: StoreCategoryRow) => {
        const tiendas = item.store_count ?? 0;
        return tiendas === 0 ? (
          <span className="text-xs text-mm-txw italic">Sin usar</span>
        ) : (
          <span className="text-xs text-mm-txs">{tiendas} comercio(s)</span>
        );
      },
    },
    {
      key: 'is_active',
      label: 'Estado',
      sortable: true,
      render: (item: StoreCategoryRow) => (
        <Badge variant={item.is_active ? 'success' : 'warning'}>
          {item.is_active ? 'Activa' : 'Inactiva'}
        </Badge>
      ),
    },
  ];

  if (loading) return <div className="p-8 text-center text-mm-txs">Cargando categorías de comercio...</div>;
  if (error) return <div className="p-8 text-center text-r">Error: {error}</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="relative flex-1 w-full sm:w-auto max-w-md">
          <Search className="w-4 h-4 text-mm-txw absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Buscar por nombre o slug..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-11 pr-4 py-2.5 rounded-xl border border-mm-crd bg-white focus:border-mm-g outline-none text-sm text-mm-g placeholder:text-mm-txw"
          />
        </div>
        <Button size="sm" onClick={handleOpenAdd}>
          <Plus className="w-4 h-4 mr-2" /> Nueva Categoría
        </Button>
      </div>

      <Table
        data={paginatedData}
        columns={columns}
        sortKey={sortKey}
        sortOrder={sortOrder}
        onSort={handleSort}
        page={page}
        totalPages={totalPages}
        onPageChange={setPage}
        rowsPerPage={rowsPerPage}
        onRowsPerPageChange={setRowsPerPage}
        actions={(item: StoreCategoryRow) => (
          <div className="flex gap-2">
            <button
              onClick={() => handleOpenEdit(item)}
              className="p-2 hover:bg-mm-gbg rounded-full text-mm-txw hover:text-mm-g transition-colors"
              title="Editar"
            >
              <Edit2 className="w-4 h-4" />
            </button>
            <button
              onClick={() => borrado.ask(item)}
              disabled={(item.store_count ?? 0) > 0}
              title={
                (item.store_count ?? 0) > 0
                  ? `No se puede eliminar. La usan ${item.store_count} comercio(s). Puedes desactivarla.`
                  : 'Eliminar'
              }
              className="p-2 hover:bg-mm-gbg rounded-full text-mm-txw hover:text-r transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-mm-txw"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        )}
      />

      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-[150] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsModalOpen(false)}
              className="absolute inset-0 bg-mm-g/40 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative bg-white rounded-[32px] shadow-2xl overflow-hidden max-w-lg w-full p-8 z-10"
            >
              <button
                onClick={() => setIsModalOpen(false)}
                className="absolute top-6 right-6 p-2 hover:bg-mm-gbg rounded-full transition-colors text-mm-txs"
              >
                <X className="w-5 h-5" />
              </button>

              <h3 className="text-2xl font-display text-mm-g mb-6">
                {editingCategory ? 'Editar Categoría de Comercio' : 'Nueva Categoría de Comercio'}
              </h3>

              {formError && (
                <div className="p-3 mb-4 text-xs bg-rl/20 text-r border border-r/20 rounded-xl font-bold">
                  {formError}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <Input
                  label="Nombre de la categoría"
                  value={formData.name}
                  onChange={handleNameChange}
                  placeholder="Ej: Frutería"
                  required
                />

                <Input
                  label="Slug"
                  value={formData.slug}
                  onChange={(e) => setFormData({ ...formData, slug: e.target.value })}
                  placeholder="ej: fruteria"
                  required
                />

                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium text-mm-txs ml-1">Descripción</label>
                  <textarea
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    placeholder="Descripción opcional de la categoría..."
                    className="px-4 py-2.5 rounded-xl border border-mm-crd bg-white focus:border-mm-g outline-none text-sm text-mm-g min-h-[80px]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <Input
                    label="Orden de clasificación"
                    type="number"
                    value={formData.sort_order}
                    onChange={(e) => setFormData({ ...formData, sort_order: Number(e.target.value) })}
                  />

                  <div className="flex flex-col justify-end">
                    <label className="flex items-center gap-3 cursor-pointer py-3">
                      <input
                        type="checkbox"
                        checked={formData.is_active}
                        onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                        className="w-4 h-4 accent-mm-g rounded cursor-pointer"
                      />
                      <span className="text-sm font-bold text-mm-g">Categoría Activa</span>
                    </label>
                  </div>
                </div>

                <div className="pt-4 flex gap-3">
                  <Button type="button" variant="outline" className="flex-1" onClick={() => setIsModalOpen(false)}>
                    Cancelar
                  </Button>
                  <Button type="submit" className="flex-1" disabled={isSubmitting}>
                    {isSubmitting ? 'Guardando...' : 'Guardar'}
                  </Button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ConfirmModal
        isOpen={!!borrado.target}
        onClose={borrado.cancel}
        onConfirm={borrado.confirm}
        title="Eliminar categoría de comercio"
        message={
          <>
            ¿Eliminar <span className="font-bold text-mm-g">{borrado.target?.name}</span>? Esta acción
            no se puede deshacer. Si la vas a necesitar más adelante, desactívala en vez de borrarla.
          </>
        }
        variant="danger"
        confirmText="Eliminar"
        isLoading={borrado.isDeleting}
      />

      <ConfirmModal
        isOpen={!!borrado.error}
        onClose={borrado.dismissError}
        onConfirm={borrado.dismissError}
        title="No se puede eliminar"
        message={borrado.error || ''}
        variant="warning"
        confirmText="Entendido"
        hideCancel
      />
    </div>
  );
}
