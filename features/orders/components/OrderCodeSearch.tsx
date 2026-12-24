'use client';

import React from 'react';
import { Search, X } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

interface OrderCodeSearchProps {
  value: string;
  /** Se llama 300 ms después de dejar de escribir, o al borrar. */
  onSearch: (term: string) => void;
  className?: string;
  /** `filled`: fondo gris sin borde, como los filtros de «Mis pedidos». Default: con borde. */
  tone?: 'outline' | 'filled';
}

/**
 * Buscador por número de pedido («1113», «MM-2026-001113-2»). Lo usan «Mis
 * pedidos» del comprador y la lista de pedidos del admin y del comercio. Solo
 * espera a que la persona deje de escribir; filtrar lo hace quien lo usa.
 */
export function OrderCodeSearch({ value, onSearch, className, tone = 'outline' }: OrderCodeSearchProps) {
  const [texto, setTexto] = React.useState(value);

  // Si quien lo usa lo limpia («Limpiar filtros»), el campo también.
  React.useEffect(() => setTexto(value), [value]);

  React.useEffect(() => {
    if (texto === value) return;
    const t = setTimeout(() => onSearch(texto.trim()), 300);
    return () => clearTimeout(t);
  }, [texto, value, onSearch]);

  return (
    <div className={cn('relative min-w-0', className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mm-txw" aria-hidden />
      <input
        type="search"
        inputMode="text"
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        placeholder="Número de pedido"
        aria-label="Buscar por número de pedido"
        // text-base en móvil: iOS hace zoom al enfocar campos de menos de 16px.
        className={cn(
          'w-full rounded-xl py-2.5 pl-9 pr-9 text-base text-mm-g outline-none transition-all placeholder:text-mm-txw focus:ring-2 focus:ring-mm-g/20 sm:py-2 sm:text-sm [&::-webkit-search-cancel-button]:hidden',
          tone === 'filled' ? 'border-none bg-mm-gbg/50' : 'border border-mm-crd bg-white shadow-sm'
        )}
      />
      {texto && (
        <button
          type="button"
          onClick={() => {
            setTexto('');
            onSearch('');
          }}
          aria-label="Borrar búsqueda"
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-mm-txw hover:bg-mm-gbg hover:text-mm-g"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
