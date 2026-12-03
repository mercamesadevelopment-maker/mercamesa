'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StoreOwnDeliveryFields } from '@/features/stores/components/StoreOwnDeliveryFields';
import { useStoreDelivery } from '../hooks/use-store-delivery';

interface StoreDeliveryTabProps {
  storeId: string | null;
}

/** Ajustes → Domicilios: si el comercio entrega con su propio domiciliario. */
export function StoreDeliveryTab({ storeId }: StoreDeliveryTabProps) {
  const { values, setValues, deliveryCity, loading, saving, error, fetchDelivery, saveDelivery } = useStoreDelivery(storeId);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (storeId) fetchDelivery();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId]);

  const handleSave = async () => {
    setSaved(false);
    try {
      await saveDelivery();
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
          <CheckCircle2 className="w-4 h-4" /> Domicilios guardados.
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 animate-spin text-mm-txw" />
        </div>
      ) : (
        <>
          <p className="text-sm text-mm-txs">
            Por defecto MercaMesa pide un domiciliario de Pibox para cada pedido. Si tienes tu propio domiciliario,
            actívalo acá: tú entregas los pedidos y los marcas como entregados.
          </p>
          <StoreOwnDeliveryFields
            values={values}
            onChange={(v) => {
              setValues(v);
              setSaved(false);
            }}
            deliveryCity={deliveryCity}
          />
          <div className="flex justify-end">
            <Button onClick={handleSave} loading={saving}>
              Guardar domicilios
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
