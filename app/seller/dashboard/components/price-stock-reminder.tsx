'use client';

import Link from 'next/link';
import { BellRing, X } from 'lucide-react';

interface PriceStockReminderProps {
  onDismiss: () => void;
}

/** Recordatorio al tendero de tener sus precios e inventario al día. */
export function PriceStockReminder({ onDismiss }: PriceStockReminderProps) {
  return (
    <div role="status" className="relative flex flex-col gap-4 rounded-3xl bg-lima p-5 pr-12 text-tinta sm:flex-row sm:items-center sm:p-6 sm:pr-14">
      <BellRing className="h-8 w-8 shrink-0" aria-hidden />
      <div className="flex-1">
        <p className="font-display text-lg font-extrabold">Mantén tus precios e inventarios al día</p>
        <p className="text-sm text-tinta/80">
          Así tus clientes compran lo que de verdad tienes y al precio correcto.
        </p>
      </div>
      <Link
        href="/seller/products"
        className="inline-flex shrink-0 items-center justify-center rounded-full bg-tinta px-5 py-2.5 text-sm font-bold text-lima hover:bg-tinta-media"
      >
        Revisar mis productos
      </Link>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Cerrar recordatorio"
        className="absolute right-3 top-3 rounded-full p-1.5 hover:bg-tinta/10"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
