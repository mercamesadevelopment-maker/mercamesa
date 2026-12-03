'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ListPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { shoppingListsService } from '../services/shopping-lists.service';

/** «Guardar como lista» en el detalle de un pedido del comprador. */
export function SaveOrderAsListButton({ orderId }: { orderId: string }) {
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<{ id: string; name: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const guardar = async () => {
    setSaving(true);
    setError(null);
    try {
      setSaved(await shoppingListsService.fromOrder(orderId));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  if (saved) {
    return (
      <p role="status" className="text-sm text-mm-g">
        Quedó guardado en «{saved.name}».{' '}
        <Link href={`/profile?tab=lists&list=${saved.id}`} className="font-semibold underline">
          Ver la lista
        </Link>
      </p>
    );
  }

  return (
    <div className="space-y-1">
      <Button variant="outline" size="sm" onClick={guardar} loading={saving}>
        <ListPlus className="h-4 w-4" /> Guardar como lista
      </Button>
      {error && <p className="text-sm text-r">{error}</p>}
    </div>
  );
}
