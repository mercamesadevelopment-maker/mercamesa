'use client';

import React, { useState, useMemo } from 'react';
import { Edit2, Search, X, LayoutGrid } from 'lucide-react';
import { useModules } from '../hooks/use-modules';
import { ModuleRow } from '../types/settings.types';
import { ModuleReadRolesField } from './module-read-roles-field';
import { Table } from '@/components/ui/table/components/Table';
import { useTable } from '@/components/ui/table/hooks/useTable';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/form-fields';
import { motion, AnimatePresence } from 'motion/react';

/** Con más, la fila se desborda; el resto va en el `title` del contador. */
const MAX_ROLES_VISIBLES = 3;

/** Se resaltan porque son los que administran la plataforma entera. */
const ROLES_DE_PLATAFORMA = ['admin', 'superadmin'];

/** Configuración no puede quedarse sin su superadmin: nadie podría devolvérselo. */
const MODULO_DE_CONFIGURACION = 'system-settings';

/**
 * Módulos del sistema. Se crean y se borran por código —cada uno es una página
 * y `proxy.ts` lo busca por su ruta—, así que aquí solo se edita lo visible y
 * quién puede verlos.
 */
export function ModulesTab() {
  const { modules, roles, loading, error, saveModule } = useModules();
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingModule, setEditingModule] = useState<ModuleRow | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    key: '',
    label: '',
    description: '',
    icon: '',
    path: '',
    parent_id: '',
    sort_order: 0,
    is_active: true,
  });
  const [readRoleIds, setReadRoleIds] = useState<string[]>([]);

  const filteredModules = useMemo(() => {
    return modules.filter((m) =>
      m.label.toLowerCase().includes(searchTerm.toLowerCase()) ||
      m.key.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (m.path && m.path.toLowerCase().includes(searchTerm.toLowerCase()))
    );
  }, [modules, searchTerm]);

  const {
    page, setPage, rowsPerPage, setRowsPerPage, sortKey, sortOrder, handleSort, paginatedData, totalPages
  } = useTable({ initialData: filteredModules });

  const handleOpenEdit = (item: ModuleRow) => {
    setEditingModule(item);
    setFormData({
      key: item.key,
      label: item.label,
      description: item.description || '',
      icon: item.icon || '',
      path: item.path || '',
      parent_id: item.parent_id || '',
      sort_order: item.sort_order ?? 0,
      is_active: item.is_active,
    });
    setReadRoleIds((item.read_roles ?? []).map((r) => r.id));
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingModule) return;

    // Los permisos solo se tocan si cambiaron: guardar la etiqueta no debe
    // reescribir `role_permissions`.
    const antes = (editingModule.read_roles ?? []).map((r) => r.id).sort();
    const ahora = [...readRoleIds].sort();
    const cambiaronRoles = antes.length !== ahora.length || antes.some((id, i) => id !== ahora[i]);

    try {
      setIsSubmitting(true);
      setFormError(null);
      await saveModule(
        editingModule.id,
        {
          label: formData.label,
          description: formData.description || null,
          icon: formData.icon || null,
          parent_id: formData.parent_id || null,
          sort_order: Number(formData.sort_order),
          is_active: formData.is_active,
        },
        cambiaronRoles ? readRoleIds : null
      );
      setIsModalOpen(false);
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Error al guardar');
    } finally {
      setIsSubmitting(false);
    }
  };

  const columns = [
    {
      key: 'label',
      label: 'Módulo',
      sortable: true,
      render: (item: ModuleRow) => (
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-mm-gbg rounded-lg flex items-center justify-center text-mm-g font-bold shrink-0">
            <LayoutGrid className="w-5 h-5 text-mm-g" />
          </div>
          <div>
            <span className="font-bold text-mm-g block">{item.label}</span>
            <span className="text-[10px] text-mm-txw uppercase font-mono">{item.key}</span>
          </div>
        </div>
      ),
    },
    {
      key: 'path',
      label: 'Ruta (Path)',
      sortable: true,
      render: (item: ModuleRow) => (
        <span className="text-xs text-mm-txs font-mono bg-mm-gbg/50 px-2 py-1 rounded">
          {item.path || 'N/A'}
        </span>
      ),
    },
    {
      key: 'parent',
      label: 'Módulo Padre',
      sortable: false,
      render: (item: ModuleRow) => (
        <span className="text-sm text-mm-txs">
          {item.parent?.label ? (
            <Badge variant="oro">{item.parent.label}</Badge>
          ) : (
            <span className="text-mm-txw italic">Principal</span>
          )}
        </span>
      ),
    },
    {
      // Qué roles ven el módulo. Antes no había forma de saberlo sin consultar
      // `role_permissions` a mano contra la base.
      key: 'read_roles',
      label: 'Quién lo ve',
      sortable: false,
      render: (item: ModuleRow) => {
        const roles = item.read_roles ?? [];

        // Un módulo que no ve nadie es un módulo huérfano: está en la tabla,
        // puede estar activo, y no aparece en el menú de ningún rol. Decirlo es
        // media razón de ser de esta columna.
        if (roles.length === 0) {
          return <span className="text-xs text-amber-700 italic">Nadie</span>;
        }

        const visibles = roles.slice(0, MAX_ROLES_VISIBLES);
        const resto = roles.length - visibles.length;

        return (
          <div className="flex flex-wrap items-center gap-1">
            {visibles.map((r) => (
              <Badge key={r.id} variant={ROLES_DE_PLATAFORMA.includes(r.name) ? 'oro' : 'default'}>
                {r.label}
              </Badge>
            ))}
            {resto > 0 && (
              <span
                className="text-xs text-mm-txw"
                title={roles.slice(MAX_ROLES_VISIBLES).map((r) => r.label).join(', ')}
              >
                +{resto}
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: 'sort_order',
      label: 'Orden',
      sortable: true,
      render: (item: ModuleRow) => <span className="text-sm text-mm-g font-mono">{item.sort_order}</span>,
    },
    {
      key: 'child_count',
      label: 'Sub-módulos',
      sortable: true,
      render: (item: ModuleRow) => {
        const hijos = item.child_count ?? 0;
        return hijos === 0 ? (
          <span className="text-xs text-mm-txw italic">Ninguno</span>
        ) : (
          <span className="text-xs text-mm-txs">{hijos}</span>
        );
      },
    },
    {
      key: 'is_active',
      label: 'Estado',
      sortable: true,
      render: (item: ModuleRow) => (
        <Badge variant={item.is_active ? 'success' : 'warning'}>
          {item.is_active ? 'Activo' : 'Inactivo'}
        </Badge>
      ),
    },
  ];

  if (loading) return <div className="p-8 text-center text-mm-txs">Cargando módulos...</div>;
  if (error) return <div className="p-8 text-center text-r">Error: {error}</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="relative flex-1 w-full sm:w-auto max-w-md">
          <Search className="w-4 h-4 text-mm-txw absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Buscar por etiqueta, key o ruta..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-11 pr-4 py-2.5 rounded-xl border border-mm-crd bg-white focus:border-mm-g outline-none text-sm text-mm-g placeholder:text-mm-txw"
          />
        </div>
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
        actions={(item: ModuleRow) => (
          <button
            onClick={() => handleOpenEdit(item)}
            className="p-2 hover:bg-mm-gbg rounded-full text-mm-txw hover:text-mm-g transition-colors"
            title="Editar"
          >
            <Edit2 className="w-4 h-4" />
          </button>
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
                Editar Módulo
              </h3>

              {formError && (
                <div className="p-3 mb-4 text-xs bg-rl/20 text-r border border-r/20 rounded-xl font-bold">
                  {formError}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <Input
                    label="Etiqueta (Label)"
                    value={formData.label}
                    onChange={(e) => setFormData({ ...formData, label: e.target.value })}
                    placeholder="Ej: Comercios"
                    required
                  />
                  {/* Clave y ruta se definen en código: `has_permission` busca el
                      módulo por clave y `proxy.ts` por ruta. */}
                  <Input
                    label="Clave Única (Key)"
                    value={formData.key}
                    disabled
                    readOnly
                    title="Se define en código"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <Input
                    label="Ruta (Path)"
                    value={formData.path}
                    disabled
                    readOnly
                    title="Se define en código"
                  />
                  <Input
                    label="Ícono (Lucide)"
                    value={formData.icon}
                    onChange={(e) => setFormData({ ...formData, icon: e.target.value })}
                    placeholder="Ej: Store"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium text-mm-txs ml-1">Módulo Padre (opcional)</label>
                  <select
                    value={formData.parent_id}
                    onChange={(e) => setFormData({ ...formData, parent_id: e.target.value })}
                    className="px-4 py-2.5 rounded-xl border border-mm-crd bg-white focus:border-mm-g outline-none text-sm text-mm-g"
                  >
                    <option value="">Ninguno (Módulo principal)</option>
                    {modules
                      .filter((m) => m.id !== editingModule?.id)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label} ({m.key})
                        </option>
                      ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium text-mm-txs ml-1">Descripción</label>
                  <textarea
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    placeholder="Descripción opcional..."
                    className="px-4 py-2.5 rounded-xl border border-mm-crd bg-white focus:border-mm-g outline-none text-sm text-mm-g min-h-[70px]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <Input
                    label="Orden"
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
                      <span className="text-sm font-bold text-mm-g">Módulo Activo</span>
                    </label>
                  </div>
                </div>

                <ModuleReadRolesField
                  roles={roles}
                  selected={readRoleIds}
                  onChange={setReadRoleIds}
                  lockedRoleName={editingModule?.key === MODULO_DE_CONFIGURACION ? 'superadmin' : null}
                />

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
    </div>
  );
}
