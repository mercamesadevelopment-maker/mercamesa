import React from 'react';
import { cn } from '@/lib/utils/cn';

/**
 * Un bloque gris con la forma de lo que va a llegar. El tamaño y el radio van en
 * `className`. Pulsa solo si el sistema no pide reducir movimiento.
 */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('rounded-xl bg-mm-gbg motion-safe:animate-pulse', className)} />;
}

/**
 * El contenedor de un estado de carga: lo anuncia a los lectores de pantalla con
 * `label` («Cargando comercios…»), que no se ve.
 */
export function SkeletonRegion({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div role="status" aria-busy="true" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

/** Una cantidad fija de copias de un esqueleto, con clave estable. */
export function repeatSkeleton(count: number, render: (i: number) => React.ReactNode) {
  return Array.from({ length: count }, (_, i) => <React.Fragment key={i}>{render(i)}</React.Fragment>);
}
