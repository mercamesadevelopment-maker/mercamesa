'use client';

import React from 'react';
import { Bike } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { OWN_DELIVERY_FEE_MAX, type StoreDeliveryCollection } from '@/lib/delivery/own-delivery';

export interface StoreOwnDeliveryValues {
  own_delivery: boolean;
  /** Texto del campo; se convierte a número al guardar. */
  own_delivery_fee: string;
  own_delivery_collection: StoreDeliveryCollection;
}

export const EMPTY_OWN_DELIVERY: StoreOwnDeliveryValues = {
  own_delivery: false,
  own_delivery_fee: '0',
  own_delivery_collection: 'outside',
};

/** Lo guardado en el comercio, como lo usa el formulario. */
export function ownDeliveryFrom(store: Record<string, unknown> | null | undefined): StoreOwnDeliveryValues {
  if (!store) return EMPTY_OWN_DELIVERY;
  return {
    own_delivery: Boolean(store.own_delivery),
    own_delivery_fee: String(Math.round(Number(store.own_delivery_fee ?? 0)) || 0),
    own_delivery_collection: store.own_delivery_collection === 'mercamesa' ? 'mercamesa' : 'outside',
  };
}

/** Lo que se manda a `PUT /api/stores/[id]`. */
export function ownDeliveryPayload(values: StoreOwnDeliveryValues) {
  return {
    own_delivery: values.own_delivery,
    own_delivery_fee: values.own_delivery_fee.trim() === '' ? 0 : Number(values.own_delivery_fee),
    own_delivery_collection: values.own_delivery_collection,
  };
}

interface StoreOwnDeliveryFieldsProps {
  values: StoreOwnDeliveryValues;
  onChange: (values: StoreOwnDeliveryValues) => void;
  /** La ciudad donde entregaría: la del comercio o la de su plaza. */
  deliveryCity: string | null;
  disabled?: boolean;
  className?: string;
}

/**
 * Si el comercio entrega con su propio domiciliario, cuánto vale y quién lo
 * cobra. Compartido por el formulario del admin (`StoreModal`) y la pestaña
 * «Domicilios» del comerciante, igual que `StoreSalesTypeFields`.
 */
export function StoreOwnDeliveryFields({ values, onChange, deliveryCity, disabled, className }: StoreOwnDeliveryFieldsProps) {
  const set = (patch: Partial<StoreOwnDeliveryValues>) => onChange({ ...values, ...patch });

  return (
    <div className={cn('flex flex-col gap-3 rounded-2xl border border-mm-crd p-4', className)}>
      <label className="flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          checked={values.own_delivery}
          disabled={disabled}
          onChange={(e) => set({ own_delivery: e.target.checked })}
          className="mt-0.5 h-4 w-4 rounded border-mm-crd text-mm-g focus:ring-mm-g"
        />
        <span>
          <span className="flex items-center gap-1.5 text-sm font-medium text-mm-g">
            <Bike className="h-4 w-4" /> Domiciliario propio
          </span>
          <span className="block text-xs text-mm-txw">
            El comercio entrega sus pedidos con su propio domiciliario. MercaMesa no pide mensajero de Pibox.
          </span>
        </span>
      </label>

      {values.own_delivery && (
        <div className="space-y-4 pl-7">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="own_delivery_fee" className="ml-1 text-sm font-medium text-mm-txs">
              Valor del domicilio
            </label>
            <div className="flex items-center gap-2">
              <span className="text-sm text-mm-txw">$</span>
              <input
                id="own_delivery_fee"
                type="number"
                inputMode="numeric"
                min={0}
                max={OWN_DELIVERY_FEE_MAX}
                step={100}
                value={values.own_delivery_fee}
                disabled={disabled}
                onChange={(e) => set({ own_delivery_fee: e.target.value })}
                className="w-40 rounded-xl border border-mm-crd bg-white px-4 py-2.5 text-sm outline-none transition-all focus:border-mm-g"
              />
            </div>
            <p className="ml-1 text-xs text-mm-txw">El mismo para todos los pedidos. Con 0, el domicilio es gratis.</p>
          </div>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 ml-1 text-sm font-medium text-mm-txs">¿Quién cobra el domicilio?</legend>
            <label className="flex cursor-pointer items-start gap-2">
              <input
                type="radio"
                name="own_delivery_collection"
                checked={values.own_delivery_collection === 'mercamesa'}
                disabled={disabled}
                onChange={() => set({ own_delivery_collection: 'mercamesa' })}
                className="mt-0.5"
              />
              <span className="text-sm text-mm-txs">
                A través de MercaMesa
                <span className="block text-xs text-mm-txw">
                  El comprador lo paga con su pedido y se le paga completo al comercio en la liquidación, sin comisión.
                </span>
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2">
              <input
                type="radio"
                name="own_delivery_collection"
                checked={values.own_delivery_collection === 'outside'}
                disabled={disabled}
                onChange={() => set({ own_delivery_collection: 'outside' })}
                className="mt-0.5"
              />
              <span className="text-sm text-mm-txs">
                El comercio lo cobra al entregar
                <span className="block text-xs text-mm-txw">No entra al total del pedido: el comprador lo paga al recibir.</span>
              </span>
            </label>
          </fieldset>

          <div className="rounded-xl bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900">
            {deliveryCity ? (
              <>Solo se entrega en <span className="font-bold">{deliveryCity}</span>. </>
            ) : (
              <>Falta la ciudad del comercio (o la de su plaza): sin ella los compradores no pueden pedir. </>
            )}
            Los pedidos de este comercio no se juntan con los de otros comercios. El comercio los marca «En camino» y
            «Entregado»; el domiciliario no necesita cuenta en MercaMesa.
          </div>
        </div>
      )}
    </div>
  );
}
