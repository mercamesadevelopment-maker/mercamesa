'use client';

import { OrderMinPriceSection } from './order-min-price-section';
import { OrderStoreLimitSection } from './order-store-limit-section';

/** Reglas del pedido: el valor mínimo y cuántos comercios caben. Cada una con su historial. */
export function OrderRulesTab() {
  return (
    <div className="space-y-10">
      <OrderMinPriceSection />
      <div className="border-t border-mm-crd/40" />
      <OrderStoreLimitSection />
    </div>
  );
}
