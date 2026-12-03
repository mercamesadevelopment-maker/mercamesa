import React from 'react';
import { Bike } from 'lucide-react';
import { formatCOP } from '@/lib/utils/format';

interface OwnDeliveryCardProps {
  fee: number;
  collection: 'mercamesa' | 'outside' | null | undefined;
}

/**
 * La entrega de un pedido que lleva el domiciliario propio del comercio. Va en
 * lugar del seguimiento de Pibox: no hay reserva, conductor ni códigos.
 */
export function OwnDeliveryCard({ fee, collection }: OwnDeliveryCardProps) {
  const cobroPorFuera = collection === 'outside' && fee > 0;
  return (
    <div className="bg-white rounded-3xl border border-mm-crd p-6 shadow-sm">
      <div className="flex items-center gap-2.5 mb-4 border-b border-mm-crd/65 pb-4">
        <div className="w-9 h-9 bg-mm-gbg/45 rounded-xl flex items-center justify-center text-mm-g">
          <Bike className="w-5 h-5" />
        </div>
        <div>
          <h3 className="font-bold text-mm-g text-base">Entrega del comercio</h3>
          <p className="text-[10px] text-mm-txw font-black uppercase tracking-wider">Domiciliario propio</p>
        </div>
      </div>
      <div className="space-y-2 text-sm text-mm-txs">
        <p>
          Este pedido lo entrega el domiciliario del comercio. MercaMesa no pide mensajero: márcalo «En camino» cuando
          salga y «Entregado» cuando llegue.
        </p>
        {cobroPorFuera ? (
          <p className="rounded-xl bg-amber-50 border border-amber-100 px-3 py-2 text-amber-900 font-semibold">
            Cóbrale {formatCOP(fee)} del domicilio al entregar: no va en el pago del pedido.
          </p>
        ) : fee > 0 ? (
          <p className="rounded-xl bg-mm-gbg/40 px-3 py-2">
            Domicilio {formatCOP(fee)}, pagado con el pedido: te llega completo en la liquidación.
          </p>
        ) : (
          <p className="rounded-xl bg-mm-gbg/40 px-3 py-2">Domicilio gratis.</p>
        )}
      </div>
    </div>
  );
}
