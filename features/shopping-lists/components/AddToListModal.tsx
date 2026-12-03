'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Check, Plus } from 'lucide-react';
import { Modal } from '@/components/ui/modal/modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/form-fields';
import { QuantityStepper } from '@/components/ui/quantity-stepper/QuantityStepper';
import { cn } from '@/lib/utils/cn';
import { LIST_QTY_MAX } from '@/lib/shopping-lists/rules';
import { useShoppingLists } from '../hooks/use-shopping-lists';
import { shoppingListsService } from '../services/shopping-lists.service';

interface AddToListModalProps {
  isOpen: boolean;
  onClose: () => void;
  storeProductId: string;
  productName: string;
  unit?: string | null;
}

/** Elegir una lista (o crear una) y la cantidad para guardar el producto. */
export function AddToListModal({ isOpen, onClose, storeProductId, productName, unit }: AddToListModalProps) {
  const { lists, loading, create } = useShoppingLists(isOpen);
  const [selected, setSelected] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [qty, setQty] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedIn, setSavedIn] = useState<string | null>(null);

  const creating = selected === 'nueva' || (!loading && lists.length === 0);

  const cerrar = () => {
    setSelected(null);
    setNewName('');
    setQty(1);
    setError(null);
    setSavedIn(null);
    onClose();
  };

  const guardar = async () => {
    setSaving(true);
    setError(null);
    try {
      let listId = selected && selected !== 'nueva' ? selected : null;
      let nombre = lists.find((l) => l.id === listId)?.name ?? '';
      if (!listId) {
        listId = await create(newName);
        nombre = newName.trim();
      }
      await shoppingListsService.addItem(listId, storeProductId, qty);
      setSavedIn(nombre);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={cerrar} title="Agregar a una lista" maxWidth="max-w-md">
      {/* Los clics del modal no deben llegar a la tarjeta, que abre el producto. */}
      <div className="space-y-5 overflow-y-auto p-6" onClick={(e) => e.stopPropagation()}>
        {savedIn ? (
          <div className="space-y-4 text-center">
            <p className="flex items-center justify-center gap-2 font-semibold text-mm-g">
              <Check className="h-5 w-5" /> {productName} quedó en «{savedIn}».
            </p>
            <div className="flex justify-center gap-3">
              <Button variant="outline" onClick={cerrar}>
                Seguir comprando
              </Button>
              <Link href="/profile?tab=lists" className="inline-flex">
                <Button>Ver mis listas</Button>
              </Link>
            </div>
          </div>
        ) : (
          <>
            <p className="text-sm text-mm-txs">
              <span className="font-semibold text-tinta">{productName}</span>
            </p>

            {loading && lists.length === 0 ? (
              <p className="text-sm text-mm-txw">Cargando tus listas…</p>
            ) : (
              <div className="space-y-2" role="radiogroup" aria-label="Lista">
                {lists.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    role="radio"
                    aria-checked={selected === l.id}
                    onClick={() => setSelected(l.id)}
                    className={cn(
                      'flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left text-sm transition-colors',
                      selected === l.id ? 'border-mm-g bg-mm-gbg font-semibold text-mm-g' : 'border-mm-crd hover:border-mm-g'
                    )}
                  >
                    <span className="truncate">{l.name}</span>
                    <span className="shrink-0 font-mono text-[11px] text-mm-txw">
                      {l.itemCount} {l.itemCount === 1 ? 'producto' : 'productos'}
                    </span>
                  </button>
                ))}
                {lists.length > 0 && (
                  <button
                    type="button"
                    role="radio"
                    aria-checked={selected === 'nueva'}
                    onClick={() => setSelected('nueva')}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-2xl border border-dashed px-4 py-3 text-sm transition-colors',
                      selected === 'nueva' ? 'border-mm-g bg-mm-gbg font-semibold text-mm-g' : 'border-mm-crd hover:border-mm-g'
                    )}
                  >
                    <Plus className="h-4 w-4" /> Nueva lista
                  </button>
                )}
              </div>
            )}

            {creating && (
              <Input
                label="Nombre de la lista"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Mercado de la semana"
                maxLength={80}
                autoFocus
              />
            )}

            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-semibold text-tinta">Cantidad{unit ? ` (${unit})` : ''}</span>
              <QuantityStepper qty={qty} onChange={setQty} min={1} max={LIST_QTY_MAX} />
            </div>

            {error && <p className="rounded-2xl bg-rl px-4 py-3 text-sm text-r">{error}</p>}

            <Button
              className="w-full"
              loading={saving}
              disabled={creating ? newName.trim().length === 0 : !selected}
              onClick={guardar}
            >
              Guardar en la lista
            </Button>
          </>
        )}
      </div>
    </Modal>
  );
}
