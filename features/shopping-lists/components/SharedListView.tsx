'use client';

import Link from 'next/link';
import { Copy, ListChecks, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSession } from '@/features/auth/session-context';
import { useSharedList } from '../hooks/use-shared-list';
import { ShoppingListItems } from './ShoppingListItems';
import { AddListToCartButton } from './AddListToCartButton';

/** La página de una lista compartida: solo lectura, guardarse una copia o pasarla a la canasta. */
export function SharedListView({ token }: { token: string }) {
  const session = useSession();
  const { list, loading, notFound, error, copying, copy, saveCopy } = useSharedList(token);
  const esComprador = session.role === 'retail' || session.role === 'wholesale';

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-8 w-8 animate-spin text-mm-txw" />
      </div>
    );
  }

  if (notFound || !list) {
    return (
      <div className="mx-auto max-w-xl p-6 lg:p-10">
        <div className="rounded-3xl border border-mm-crd bg-white p-8 text-center">
          <ListChecks className="mx-auto mb-4 h-10 w-10 text-mm-txw" />
          <h1 className="mb-2 font-display text-2xl text-mm-g">Esta lista ya no está compartida</h1>
          <p className="text-sm text-mm-txs">
            {error || 'Quien te la mandó dejó de compartirla o la borró. Pídele un link nuevo.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5 p-4 sm:p-6 lg:p-10">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-widest text-mm-txw">
          {list.isOwner ? 'Tu lista compartida' : `Compartida por ${list.ownerName ?? 'un usuario de MercaMesa'}`}
        </p>
        <h1 className="font-display text-3xl text-mm-g">{list.name}</h1>
      </div>

      {list.isOwner ? (
        <p className="rounded-2xl bg-mm-gbg px-4 py-3 text-sm text-mm-g">
          Así la ven quienes tienen el link.{' '}
          <Link href={`/profile?tab=lists&list=${list.id}`} className="font-semibold underline">
            Editarla en Mis listas
          </Link>
        </p>
      ) : (
        esComprador && (
          <div className="flex flex-wrap items-start gap-3">
            <AddListToCartButton items={list.items} label="Agregar a mi canasta" />
            {copy ? (
              <p role="status" className="py-2 text-sm text-mm-g">
                Quedó en tus listas como «{copy.name}».{' '}
                <Link href={`/profile?tab=lists&list=${copy.id}`} className="font-semibold underline">
                  Verla
                </Link>
              </p>
            ) : (
              <Button variant="outline" onClick={saveCopy} loading={copying}>
                <Copy className="h-4 w-4" /> Guardar en mis listas
              </Button>
            )}
          </div>
        )
      )}

      {error && <p className="rounded-2xl bg-rl px-4 py-3 text-sm text-r">{error}</p>}

      <ShoppingListItems items={list.items} />
    </div>
  );
}
