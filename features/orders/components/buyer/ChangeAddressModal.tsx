'use client';

import { Loader2, Info } from 'lucide-react';
import { Modal } from '@/components/ui/modal/modal';
import { Button } from '@/components/ui/button';
import { DeliveryAddressSelector } from '@/features/cart/components/DeliveryAddressSelector';
import { useAddressChange } from '@/features/orders/hooks/use-address-change';
import { tiempoRestanteLabel } from '@/lib/orders/address-change-rules';
import { formatCOP } from '@/lib/utils/format';

interface ChangeAddressModalProps {
  isOpen: boolean;
  onClose: () => void;
  orderId: string | null;
  /** Al terminar sin pasarela, con el mensaje para el comprador. */
  onChanged: (mensaje: string) => void;
}

/**
 * Elegir otra dirección para un pedido pagado. Cotiza el domicilio y, según la
 * diferencia, cambia de una vez, abona saldo o lleva a pagar la diferencia.
 */
export function ChangeAddressModal({ isOpen, onClose, orderId, onChanged }: ChangeAddressModalProps) {
  const c = useAddressChange(orderId, isOpen, (mensaje) => {
    onChanged(mensaje);
    onClose();
  });

  const decision = c.estado?.decision;
  const dif = c.cotizacion?.diferencia;
  const textoBoton = !dif
    ? 'Cambiar dirección'
    : dif.tipo === 'cobrar'
    ? `Pagar ${formatCOP(dif.monto)} y cambiar`
    : dif.tipo === 'devolver'
    ? `Cambiar y recibir ${formatCOP(dif.monto)} de saldo`
    : 'Cambiar dirección';

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Cambiar la dirección de entrega" maxWidth="max-w-lg">
      <div className="space-y-5 p-5 sm:p-6">
        {c.cargando || !c.estado ? (
          c.error ? (
            <p className="rounded-2xl bg-rl px-4 py-3 text-sm font-medium text-r">{c.error}</p>
          ) : (
            <div className="flex justify-center py-10">
              <Loader2 className="h-7 w-7 animate-spin text-mm-txw" />
            </div>
          )
        ) : decision && 'mensaje' in decision ? (
          <p className="rounded-2xl bg-mm-gbg/40 px-4 py-3 text-sm text-mm-txs">{decision.mensaje}</p>
        ) : (
          <>
            <p className="text-xs text-mm-txs">
              Elige otra de tus direcciones o agrega una nueva. Volvemos a calcular el domicilio
              {decision?.puede && <> ({tiempoRestanteLabel(decision.segundosRestantes)} para cambiarla)</>}.
            </p>

            <DeliveryAddressSelector
              selectedAddressId={c.addressId}
              onSelect={c.elegir}
              onReadyChange={c.setLista}
            />

            {c.cotizando && (
              <div className="flex items-center gap-2 text-xs text-mm-txs">
                <Loader2 className="h-4 w-4 animate-spin" /> Calculando el domicilio…
              </div>
            )}

            {c.cotizacion && (
              <dl className="space-y-1.5 rounded-2xl border border-mm-crd p-4 text-sm">
                <div className="flex justify-between">
                  <dt className="text-mm-txs">Domicilio actual</dt>
                  <dd className="font-mono">{formatCOP(c.cotizacion.domicilioActual)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-mm-txs">Domicilio a la nueva dirección</dt>
                  <dd className="font-mono">{formatCOP(c.cotizacion.domicilioNuevo)}</dd>
                </div>
                <div className="flex justify-between border-t border-mm-crd/60 pt-1.5 font-bold text-tinta">
                  <dt>
                    {dif?.tipo === 'cobrar' ? 'Pagas la diferencia' : dif?.tipo === 'devolver' ? 'Te abonamos como saldo' : 'Diferencia'}
                  </dt>
                  <dd className="font-mono">{formatCOP(dif?.monto ?? 0)}</dd>
                </div>
              </dl>
            )}

            {c.cotizacion?.buscandoDomiciliario && (
              <p className="flex items-start gap-2 text-xs text-mm-txs">
                <Info className="mt-0.5 h-4 w-4 shrink-0" />
                Ya estamos buscando domiciliario: lo pediremos de nuevo a la dirección nueva.
              </p>
            )}
            {dif?.tipo === 'cobrar' && (
              <p className="text-xs text-mm-txs">Hasta que se apruebe el pago, el pedido sigue yendo a la dirección actual.</p>
            )}

            {c.error && <p className="rounded-2xl bg-rl px-4 py-3 text-sm font-medium text-r">{c.error}</p>}

            <div className="flex justify-end gap-3 border-t border-mm-crd/40 pt-4">
              <Button variant="outline" onClick={onClose} disabled={c.enviando}>
                Cancelar
              </Button>
              <Button onClick={c.confirmar} loading={c.enviando} disabled={!c.cotizacion || c.cotizando}>
                {textoBoton}
              </Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
