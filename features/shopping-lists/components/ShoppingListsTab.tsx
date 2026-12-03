'use client';

import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ChevronRight, Link2, ListChecks, Loader2, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/form-fields';
import { ConfirmModal } from '@/components/ui/confirm-modal/ConfirmModal';
import { useShoppingLists } from '../hooks/use-shopping-lists';
import { ShoppingListDetailView } from './ShoppingListDetailView';
import type { ShoppingListSummary } from '../types/shopping-list.types';

/** La pestaña «Mis listas» del perfil. `initialListId` abre una lista de una vez. */
export function ShoppingListsTab({ initialListId = null }: { initialListId?: string | null }) {
  const { lists, loading, error, create, rename, remove, refresh } = useShoppingLists();
  const [openId, setOpenId] = useState<string | null>(initialListId);
  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<ShoppingListSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => setOpenId(initialListId), [initialListId]);

  const crear = async () => {
    setCreating(true);
    setCreateError(null);
    try {
      const id = await create(newName);
      setNewName('');
      setOpenId(id);
    } catch (e) {
      setCreateError((e as Error).message);
    } finally {
      setCreating(false);
    }
  };

  const borrar = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await remove(toDelete.id);
    } finally {
      setDeleting(false);
      setToDelete(null);
    }
  };

  return (
    <motion.div
      key="lists"
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className="space-y-5"
    >
      {openId ? (
        <ShoppingListDetailView
          listId={openId}
          onBack={() => {
            setOpenId(null);
            refresh();
          }}
          onRename={(name) => rename(openId, name)}
        />
      ) : (
        <>
          <h2 className="font-display text-2xl text-mm-g sm:text-3xl">Mis listas</h2>
          <p className="text-sm text-mm-txs">
            Guarda lo que compras seguido y pásalo a la canasta de una vez. Agrega productos con el botón de lista de
            cada tarjeta, o guarda un pedido anterior desde su detalle.
          </p>

          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              crear();
            }}
          >
            <div className="min-w-0 flex-1">
              <Input
                label="Nueva lista"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Mercado de la semana"
                maxLength={80}
              />
            </div>
            <Button type="submit" loading={creating} disabled={newName.trim().length === 0}>
              <Plus className="h-4 w-4" /> Crear
            </Button>
          </form>
          {(createError || error) && (
            <p className="rounded-2xl bg-rl px-4 py-3 text-sm text-r">{createError || error}</p>
          )}

          {loading && lists.length === 0 ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-mm-txw" />
            </div>
          ) : lists.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-mm-crd bg-white py-12 text-center">
              <ListChecks className="mx-auto mb-2 h-8 w-8 text-mm-txw" />
              <p className="text-mm-txw">Aún no tienes listas.</p>
            </div>
          ) : (
            <ul className="space-y-2">
              {lists.map((l) => (
                <li
                  key={l.id}
                  className="flex items-center gap-2 rounded-2xl border border-mm-crd bg-white p-2 pl-4 transition-colors hover:border-mm-g"
                >
                  <button type="button" onClick={() => setOpenId(l.id)} className="flex min-w-0 flex-1 items-center gap-3 py-2 text-left">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-tinta">{l.name}</p>
                      <p className="font-mono text-[11px] text-mm-txw">
                        {l.itemCount} {l.itemCount === 1 ? 'producto' : 'productos'}
                        {l.shareToken && (
                          <span className="ml-2 inline-flex items-center gap-1 text-mm-g">
                            <Link2 className="h-3 w-3" /> compartida
                          </span>
                        )}
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-mm-txw" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setToDelete(l)}
                    aria-label={`Borrar ${l.name}`}
                    className="shrink-0 rounded-full p-2 text-mm-txw transition-colors hover:bg-rl hover:text-r"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <ConfirmModal
        isOpen={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={borrar}
        title="Borrar lista"
        message={
          <>
            ¿Borrar «{toDelete?.name}»? {toDelete?.shareToken && 'El link que compartiste dejará de funcionar. '}No se
            puede deshacer.
          </>
        }
        confirmText="Borrar"
        variant="danger"
        isLoading={deleting}
      />
    </motion.div>
  );
}
