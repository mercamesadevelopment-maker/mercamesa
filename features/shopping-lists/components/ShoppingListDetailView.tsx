'use client';

import { useState } from 'react';
import { ArrowLeft, Check, Link2, Link2Off, Loader2, Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/form-fields';
import { useShareLink } from '@/features/products/hooks/use-share-link';
import { useShoppingList } from '../hooks/use-shopping-list';
import { sharedListUrl } from '../services/shopping-lists.service';
import { ShoppingListItems } from './ShoppingListItems';
import { AddListToCartButton } from './AddListToCartButton';

interface Props {
  listId: string;
  onBack: () => void;
  onRename: (name: string) => Promise<void>;
}

/** Una lista del usuario: sus renglones, pasar a la canasta, renombrar y compartir. */
export function ShoppingListDetailView({ listId, onBack, onRename }: Props) {
  const { list, loading, error, setItemQty, removeItem, share, unshare, refresh } = useShoppingList(listId);
  const { copied, share: shareLink } = useShareLink();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [renameError, setRenameError] = useState<string | null>(null);

  if (!list) {
    return (
      <div className="flex items-center justify-center py-12">
        {error ? <p className="text-sm text-r">{error}</p> : <Loader2 className="h-8 w-8 animate-spin text-mm-txw" />}
      </div>
    );
  }

  const compartir = async () => {
    const token = list.shareToken ?? (await share());
    if (token) await shareLink(sharedListUrl(token), list.name);
  };

  const guardarNombre = async () => {
    setRenameError(null);
    try {
      await onRename(name);
      await refresh();
      setEditing(false);
    } catch (e) {
      setRenameError((e as Error).message);
    }
  };

  return (
    <div className="space-y-5">
      <button type="button" onClick={onBack} className="flex items-center gap-1 text-sm font-semibold text-mm-txs hover:text-mm-g">
        <ArrowLeft className="h-4 w-4" /> Mis listas
      </button>

      {editing ? (
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-0 flex-1">
            <Input label="Nombre" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus />
          </div>
          <Button onClick={guardarNombre}>Guardar</Button>
          <Button variant="ghost" onClick={() => setEditing(false)}>
            Cancelar
          </Button>
          {renameError && <p className="w-full text-sm text-r">{renameError}</p>}
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <h2 className="min-w-0 truncate font-display text-2xl text-mm-g sm:text-3xl">{list.name}</h2>
          <button
            type="button"
            onClick={() => {
              setName(list.name);
              setEditing(true);
            }}
            aria-label="Cambiar el nombre"
            className="rounded-full p-2 text-mm-txw hover:bg-mm-gbg hover:text-mm-g"
          >
            <Pencil className="h-4 w-4" />
          </button>
        </div>
      )}

      {error && <p className="rounded-2xl bg-rl px-4 py-3 text-sm text-r">{error}</p>}

      <div className="flex flex-wrap items-start gap-3">
        <AddListToCartButton items={list.items} />
        <Button variant="outline" onClick={compartir} disabled={loading}>
          {copied ? <Check className="h-4 w-4" /> : <Link2 className="h-4 w-4" />}
          {copied ? 'Link copiado' : 'Compartir'}
        </Button>
        {list.shareToken && (
          <Button variant="ghost" onClick={() => unshare()}>
            <Link2Off className="h-4 w-4" /> Dejar de compartir
          </Button>
        )}
      </div>
      {list.shareToken && (
        <p className="text-xs text-mm-txs">
          Compartida: quien tenga el link y una cuenta de MercaMesa puede verla, guardarse una copia y agregarla a su
          canasta. Solo tú la cambias.
        </p>
      )}

      <ShoppingListItems items={list.items} onQtyChange={setItemQty} onRemove={removeItem} />
    </div>
  );
}
