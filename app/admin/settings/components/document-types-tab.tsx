'use client';

import React, { useState, useMemo } from 'react';
import { Plus, Edit2, Trash2, Search, X, FileCheck } from 'lucide-react';
import { useDocumentTypes } from '../hooks/use-document-types';
import { DocumentTypeRow } from '../types/settings.types';
import { Table } from '@/components/ui/table/components/Table';
import { ConfirmModal } from '@/components/ui/confirm-modal/ConfirmModal';
import { useDeleteConfirm } from '@/components/ui/confirm-modal/hooks/use-delete-confirm';
import { useTable } from '@/components/ui/table/hooks/useTable';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/form-fields';
import { motion, AnimatePresence } from 'motion/react';

export function DocumentTypesTab() {
  const { documentTypes, loading, error, saveDocumentType, deleteDocumentType } = useDocumentTypes();
  const borrado = useDeleteConfirm<DocumentTypeRow>((item) => deleteDocumentType(item.id));
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingType, setEditingType] = useState<DocumentTypeRow | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    name: '',
    slug: '',
    is_required: true,
  });

  const filteredTypes = useMemo(() => {
    return documentTypes.filter((d) =>
      d.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      d.slug.toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [documentTypes, searchTerm]);

  const {
    page, setPage, rowsPerPage, setRowsPerPage, sortKey, sortOrder, handleSort, paginatedData, totalPages
  } = useTable({ initialData: filteredTypes });

  // Si este es el último requerido, cambia la regla de qué tienda está
  // verificada (lib/stores/verification.ts): se avisa antes de guardar.
  const quedanOtrosRequeridos = documentTypes.some((d) => d.is_required && d.id !== editingType?.id);

  const handleOpenAdd = () => {
    setEditingType(null);
    setFormData({
      name: '',
      slug: '',
      is_required: true,
    });
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (item: DocumentTypeRow) => {
    setEditingType(item);
    setFormData({
      name: item.name,
      slug: item.slug,
      is_required: item.is_required,
    });
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    const autoSlug = val.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/(^_|_$)+/g, '');
    setFormData((prev) => ({
      ...prev,
      name: val,
      slug: editingType ? prev.slug : autoSlug,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsSubmitting(true);
      setFormError(null);
      await saveDocumentType(editingType ? editingType.id : null, {
        name: formData.name,
        slug: formData.slug,
        is_required: formData.is_required,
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
      label: 'Tipo de Documento',
      sortable: true,
      render: (item: DocumentTypeRow) => (
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-mm-gbg rounded-lg flex items-center justify-center text-mm-g font-bold shrink-0">
            <FileCheck className="w-5 h-5 text-mm-g" />
          </div>
          <div>
            <span className="font-bold text-mm-g block">{item.name}</span>
            <span className="text-[10px] text-mm-txw uppercase font-mono">{item.slug}</span>
          </div>
        </div>
      ),
    },
    {
      key: 'store_document_count',
      label: 'En uso',
      sortable: true,
      render: (item: DocumentTypeRow) => {
        const usos = item.store_document_count ?? 0;
        return usos === 0 ? (
          <span className="text-xs text-mm-txw italic">Sin usar</span>
        ) : (
          <span className="text-xs text-mm-txs">{usos} documento(s) de comercio</span>
        );
      },
    },
    {
      key: 'is_required',
      label: 'Requerido',
      sortable: true,
      render: (item: DocumentTypeRow) => (
        <Badge variant={item.is_required ? 'error' : 'default'}>
          {item.is_required ? 'Requerido' : 'Opcional'}
        </Badge>
      ),
    },
  ];

  if (loading) return <div className="p-8 text-center text-mm-txs">Cargando tipos de documento...</div>;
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
          <Plus className="w-4 h-4 mr-2" /> Nuevo Tipo de Documento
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
        actions={(item: DocumentTypeRow) => {
          const usos = item.store_document_count ?? 0;
          const bloqueo = usos > 0 ? `Hay ${usos} documento(s) de comercio de este tipo.` : null;

          return (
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
                disabled={!!bloqueo}
                title={bloqueo ? `No se puede eliminar. ${bloqueo}` : 'Eliminar'}
                className="p-2 hover:bg-mm-gbg rounded-full text-mm-txw hover:text-r transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-mm-txw"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          );
        }}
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
              className="relative bg-white rounded-[32px] shadow-2xl overflow-hidden max-w-md w-full p-8 z-10"
            >
              <button
                onClick={() => setIsModalOpen(false)}
                className="absolute top-6 right-6 p-2 hover:bg-mm-gbg rounded-full transition-colors text-mm-txs"
              >
                <X className="w-5 h-5" />
              </button>

              <h3 className="text-2xl font-display text-mm-g mb-6">
                {editingType ? 'Editar Tipo de Documento' : 'Nuevo Tipo de Documento'}
              </h3>

              {formError && (
                <div className="p-3 mb-4 text-xs bg-rl/20 text-r border border-r/20 rounded-xl font-bold">
                  {formError}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <Input
                  label="Nombre del documento"
                  value={formData.name}
                  onChange={handleNameChange}
                  placeholder="Ej: Registro Único Tributario (RUT)"
                  required
                />

                <Input
                  label="Slug o identificador"
                  value={formData.slug}
                  onChange={(e) => setFormData({ ...formData, slug: e.target.value })}
                  placeholder="Ej: rut"
                  required
                />

                <label className="flex items-center gap-3 cursor-pointer py-2">
                  <input
                    type="checkbox"
                    checked={formData.is_required}
                    onChange={(e) => setFormData({ ...formData, is_required: e.target.checked })}
                    className="w-4 h-4 accent-mm-g rounded cursor-pointer"
                  />
                  <span className="text-sm font-bold text-mm-g">Requerido para verificación de comercio</span>
                </label>

                {!formData.is_required && !quedanOtrosRequeridos && (
                  <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900">
                    Ningún documento quedará como requerido. Un comercio contará como verificado
                    cuando tenga aprobado todo lo que subió, sin importar qué documentos sean.
                  </p>
                )}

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
        title="Eliminar tipo de documento"
        message={
          <>
            ¿Eliminar <span className="font-bold text-mm-g">{borrado.target?.name}</span>? Dejará de
            pedirse a los comercios. Esta acción no se puede deshacer.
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
