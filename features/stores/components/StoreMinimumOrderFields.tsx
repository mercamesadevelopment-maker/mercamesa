'use client';

import React from 'react';
import { Scale } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { Input } from '@/components/ui/form-fields';
import { minimumLabel, type StoreMinimum } from '@/lib/orders/minimum-order';

export interface StoreMinimumValues {
  /** Texto de los campos; vacío es «usa el de MercaMesa». */
  min_order_price: string;
  min_order_weight_kg: string;
}

export const EMPTY_STORE_MINIMUM: StoreMinimumValues = { min_order_price: '', min_order_weight_kg: '' };

/** Lo guardado en el comercio, como lo usa el formulario. */
export function storeMinimumFrom(store: Record<string, unknown> | null | undefined): StoreMinimumValues {
  if (!store) return EMPTY_STORE_MINIMUM;
  const texto = (v: unknown) => (v === null || v === undefined || v === '' ? '' : String(Number(v)));
  return { min_order_price: texto(store.min_order_price), min_order_weight_kg: texto(store.min_order_weight_kg) };
}

/** Lo que se manda a `PUT /api/stores/[id]`: vacío va como `null`. El servidor valida. */
export function storeMinimumPayload(values: StoreMinimumValues) {
  const valor = (v: string) => (v.trim() === '' ? null : v.trim());
  return { min_order_price: valor(values.min_order_price), min_order_weight_kg: valor(values.min_order_weight_kg) };
}

interface StoreMinimumOrderFieldsProps {
  values: StoreMinimumValues;
  onChange: (values: StoreMinimumValues) => void;
  /** El de MercaMesa, para decir qué se usa si un campo queda vacío. */
  fallback: StoreMinimum | null;
  disabled?: boolean;
  className?: string;
}

/**
 * El pedido mínimo del comercio, en valor y en peso. Compartido por el formulario
 * del admin (`StoreModal`) y la pestaña «Pedido mínimo» del comerciante.
 */
export function StoreMinimumOrderFields({ values, onChange, fallback, disabled, className }: StoreMinimumOrderFieldsProps) {
  const set = (patch: Partial<StoreMinimumValues>) => onChange({ ...values, ...patch });
  const deMercaMesa = minimumLabel(fallback);

  return (
    <div className={cn('flex flex-col gap-3 rounded-2xl border border-mm-crd p-4', className)}>
      <div>
        <p className="flex items-center gap-1.5 text-sm font-medium text-mm-g">
          <Scale className="h-4 w-4" /> Pedido mínimo
        </p>
        <p className="text-xs text-mm-txw">
          Lo que tiene que llevar un pedido de este comercio para poder hacerse. Si el pedido trae varios comercios, cada
          uno tiene que alcanzar el suyo.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Valor mínimo ($)"
          name="min_order_price"
          type="number"
          min="0"
          step="1"
          inputMode="numeric"
          value={values.min_order_price}
          disabled={disabled}
          onChange={(e) => set({ min_order_price: e.target.value })}
          placeholder="Vacío: el de MercaMesa"
        />
        <Input
          label="Peso mínimo (kg)"
          name="min_order_weight_kg"
          type="number"
          min="0"
          step="0.01"
          inputMode="decimal"
          value={values.min_order_weight_kg}
          disabled={disabled}
          onChange={(e) => set({ min_order_weight_kg: e.target.value })}
          placeholder="Vacío: el de MercaMesa"
        />
      </div>

      <p className="text-[11px] text-mm-txw">
        El peso cuenta solo los productos que se venden por kg o lb. Un campo vacío usa el de MercaMesa
        {deMercaMesa ? (
          <>
            : <span className="font-mono text-mm-txs">{deMercaMesa}</span>
          </>
        ) : null}
        . En 0, este comercio no pide mínimo.
      </p>
    </div>
  );
}
