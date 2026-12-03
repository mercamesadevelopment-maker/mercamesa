'use client';

import React, { useState } from 'react';
import { ListPlus } from 'lucide-react';
import { useSession } from '@/features/auth/session-context';
import { AddToListModal } from './AddToListModal';

interface AddToListButtonProps {
  storeProductId: string;
  productName: string;
  unit?: string | null;
  className?: string;
  iconClassName?: string;
}

/**
 * «Agregar a una lista» de las tarjetas. Las listas son del comprador: a otros
 * roles no se les muestra, y a quien no tiene sesión se le pide iniciarla,
 * igual que la canasta.
 */
export function AddToListButton({
  storeProductId,
  productName,
  unit,
  className,
  iconClassName = 'w-4 h-4',
}: AddToListButtonProps) {
  const session = useSession();
  const [open, setOpen] = useState(false);

  const esComprador = session.role === 'retail' || session.role === 'wholesale';
  if (session.isLoggedIn && !esComprador) return null;

  const handleClick = (e: React.MouseEvent) => {
    // Las tarjetas navegan al hacer clic; esto no debe abrirlas.
    e.stopPropagation();
    e.preventDefault();
    if (!session.isLoggedIn) {
      alert('Debes iniciar sesión para guardar productos en tus listas');
      return;
    }
    setOpen(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label="Agregar a una lista"
        title="Agregar a una lista"
        className={className}
      >
        <ListPlus className={iconClassName} />
      </button>
      <AddToListModal
        isOpen={open}
        onClose={() => setOpen(false)}
        storeProductId={storeProductId}
        productName={productName}
        unit={unit}
      />
    </>
  );
}
