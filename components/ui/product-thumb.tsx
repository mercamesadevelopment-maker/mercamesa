'use client';

import { useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';

interface ProductThumbProps {
  src: string | null | undefined;
  alt?: string;
  /** Lo que sale si no hay foto o no carga. Por defecto, la caja. */
  fallback?: ReactNode;
  /** Tamaño, borde y fondo: `h-12 w-12 rounded-xl`, por ejemplo. */
  className?: string;
}

/**
 * La miniatura de un producto en un renglón (pedido, lista de compras). Si no
 * hay foto, o la foto no carga, sale la reserva en vez del ícono de imagen rota.
 */
export function ProductThumb({ src, alt = '', fallback = '📦', className }: ProductThumbProps) {
  const [rota, setRota] = useState(false);
  return (
    <div className={cn('flex shrink-0 items-center justify-center overflow-hidden', className)}>
      {src && !rota ? (
        <img src={src} alt={alt} loading="lazy" className="h-full w-full object-cover" onError={() => setRota(true)} />
      ) : (
        fallback
      )}
    </div>
  );
}
