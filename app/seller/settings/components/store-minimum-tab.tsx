'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StoreMinimumOrderFields } from '@/features/stores/components/StoreMinimumOrderFields';
import { useMercaMesaMinimum } from '@/features/stores/hooks/use-mercamesa-minimum';
import { useStoreMinimum } from '../hooks/use-store-minimum';

interface StoreMinimumTabProps {
  storeId: string | null;
}

/** Ajustes → Pedido mínimo: el valor y el peso que tiene que llevar un pedido del comercio. */
export function StoreMinimumTab({ storeId }: StoreMinimumTabProps) {
  const { values, setValues, loading, saving, error, fetchMinimum, saveMinimum } = useStoreMinimum(storeId);
  const mercaMesa = useMercaMesaMinimum();
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (storeId) fetchMinimum();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId]);

  const handleSave = async () => {
    setSaved(false);
    try {
      await saveMinimum();
      setSaved(true);
    } catch {
      // el error ya se muestra en el banner
    }
  };

  return (
    <div className="space-y-6">
      {error && <div className="bg-rl text-r text-sm font-medium px-4 py-3 rounded-2xl">{error}</div>}

      {saved && !error && (
        <div className="bg-okl text-ok text-sm font-medium px-4 py-3 rounded-2xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> Pedido mínimo guardado.
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 animate-spin text-mm-txw" />
        </div>
      ) : (
        <>
          <StoreMinimumOrderFields
            values={values}
            onChange={(v) => {
              setValues(v);
              setSaved(false);
            }}
            fallback={mercaMesa}
          />
          <div className="flex justify-end">
            <Button onClick={handleSave} loading={saving}>
              Guardar pedido mínimo
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
