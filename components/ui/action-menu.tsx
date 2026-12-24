'use client';

import React from 'react';
import { MoreHorizontal } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

export interface ActionMenuItem {
  label: string;
  onSelect: () => void;
  icon?: React.ComponentType<{ className?: string }>;
  /** En rojo: una acción que no se deshace (cancelar). */
  danger?: boolean;
}

interface ActionMenuProps {
  items: ActionMenuItem[];
  /** Texto del botón. Default: «Más». */
  label?: string;
  /** Hacia dónde se abre la lista. Default: hacia arriba, porque vive en pies de tarjeta. */
  placement?: 'top' | 'bottom';
  className?: string;
}

/**
 * Botón «⋯ Más» que abre una lista de acciones secundarias. Se cierra con
 * Escape, al hacer clic fuera o al elegir. Sin acciones, no se pinta.
 */
export function ActionMenu({ items, label = 'Más', placement = 'top', className }: ActionMenuProps) {
  const [abierto, setAbierto] = React.useState(false);
  const raiz = React.useRef<HTMLDivElement>(null);
  const boton = React.useRef<HTMLButtonElement>(null);
  const id = React.useId();

  React.useEffect(() => {
    if (!abierto) return;
    const alClic = (e: MouseEvent) => {
      if (raiz.current && !raiz.current.contains(e.target as Node)) setAbierto(false);
    };
    const alTecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAbierto(false);
        boton.current?.focus();
      }
    };
    document.addEventListener('mousedown', alClic);
    document.addEventListener('keydown', alTecla);
    return () => {
      document.removeEventListener('mousedown', alClic);
      document.removeEventListener('keydown', alTecla);
    };
  }, [abierto]);

  // Al abrir, el foco va a la primera acción para poder seguir con el teclado.
  React.useEffect(() => {
    if (abierto) raiz.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
  }, [abierto]);

  if (items.length === 0) return null;

  const moverFoco = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const opciones = Array.from(raiz.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []);
    const actual = opciones.indexOf(document.activeElement as HTMLButtonElement);
    const siguiente = e.key === 'ArrowDown' ? actual + 1 : actual - 1;
    opciones[(siguiente + opciones.length) % opciones.length]?.focus();
  };

  return (
    <div ref={raiz} className={cn('relative', className)}>
      <button
        ref={boton}
        type="button"
        aria-haspopup="menu"
        aria-expanded={abierto}
        aria-controls={abierto ? id : undefined}
        onClick={() => setAbierto((v) => !v)}
        // Las mismas clases de `Button` outline sm, para que se vea a la par.
        className="flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-full border-1.5 border-mm-g px-3 py-1.5 text-sm font-semibold text-mm-g transition-all hover:bg-mm-gbg active:scale-95"
      >
        <MoreHorizontal className="h-4 w-4" aria-hidden />
        {label}
      </button>

      {abierto && (
        <div
          id={id}
          role="menu"
          onKeyDown={moverFoco}
          className={cn(
            'absolute right-0 z-30 min-w-[13rem] overflow-hidden rounded-2xl border border-mm-crd bg-white py-1.5 shadow-xl',
            placement === 'top' ? 'bottom-full mb-2' : 'top-full mt-2'
          )}
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              onClick={() => {
                setAbierto(false);
                item.onSelect();
              }}
              className={cn(
                'flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm font-medium outline-none transition-colors focus:bg-mm-gbg hover:bg-mm-gbg',
                item.danger ? 'text-r' : 'text-mm-g'
              )}
            >
              {item.icon && <item.icon className="h-4 w-4 shrink-0" />}
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
