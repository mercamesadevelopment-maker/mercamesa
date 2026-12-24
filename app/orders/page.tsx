'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ClipboardList, LifeBuoy } from 'lucide-react';
import { useOrders } from './hooks/useOrders';
import { OrderStats } from './components/OrderStats';
import { OrderFilters } from './components/OrderFilters';
import { OrderCard } from './components/OrderCard';
import { Pagination } from './components/Pagination';
import { RatingModal } from '@/features/stores/components/RatingModal';
import { useStoreReviews } from '@/features/stores/hooks/use-store-reviews';
import { OrderStatus } from './types/order.types';
import { Button } from '@/components/ui/button';

export default function OrdersPage() {
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [storeId, setStoreId] = useState<string | null>(null);
  const [status, setStatus] = useState<OrderStatus | null>(null);
  const [search, setSearch] = useState('');

  const { orders, meta, loading, error, stats, fetchOrders } = useOrders({
    page,
    limit: 5,
    storeId,
    status,
    q: search,
  });

  const [ratingStoreId, setRatingStoreId] = useState<string | null>(null);
  const [isRatingModalOpen, setIsRatingModalOpen] = useState(false);
  const { submitReview } = useStoreReviews();

  // Reset page when filters change
  useEffect(() => {
    setPage(1);
  }, [storeId, status, search]);

  const handleOpenRating = (storeId: string) => {
    setRatingStoreId(storeId);
    setIsRatingModalOpen(true);
  };

  const handleClearFilters = () => {
    setStoreId(null);
    setStatus(null);
    setSearch('');
  };

  if (error) {
    return <div className="p-10 text-center text-r">Error: {error}</div>;
  }

  return (
    <div className="p-4 sm:p-6 lg:p-10 max-w-5xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-6 sm:mb-10">
        <div>
          <h1 className="text-3xl sm:text-4xl font-display text-mm-g mb-1 sm:mb-2">Mis pedidos</h1>
          <p className="text-sm sm:text-base text-mm-txs">Sigue el estado de tus compras en tiempo real.</p>
        </div>

        {/* Para reportar un problema con un pedido puntual, el botón está en la
            tarjeta de ese pedido; este lleva a los casos ya radicados. */}
        <Button data-tour="ordenes-pqrs" variant="outline" size="md" className="shrink-0 self-start md:self-auto" onClick={() => router.push('/pqrs')}>
          <LifeBuoy className="w-4 h-4" /> Mis PQRSF
        </Button>
      </div>

      <OrderStats stats={stats} />

      <div data-tour="ordenes-filtros">
      <OrderFilters
        selectedStoreId={storeId}
        onStoreChange={setStoreId}
        selectedStatus={status}
        onStatusChange={setStatus}
        onClear={handleClearFilters}
        search={search}
        onSearch={setSearch}
      />
      </div>

      <div className="space-y-4 sm:space-y-6 min-h-[400px] relative">
        {loading ? (
          <div className="absolute inset-0 flex items-center justify-center bg-white/50 z-10 rounded-3xl sm:rounded-[32px]">
            <p className="text-mm-txs font-bold animate-pulse">Cargando...</p>
          </div>
        ) : null}

        {orders.length === 0 && !loading ? (
          <div className="bg-white p-8 sm:p-12 rounded-3xl sm:rounded-[32px] border border-mm-crd text-center opacity-40 flex flex-col items-center">
            <ClipboardList className="w-14 h-14 sm:w-20 sm:h-20 text-mm-txw mb-4" />
            <p className="text-lg sm:text-xl font-display">
              {search
                ? `No encontramos un pedido con «${search}»`
                : 'No se encontraron pedidos con los filtros seleccionados'}
            </p>
          </div>
        ) : (
          orders.map(order => (
            <OrderCard
              // La vista trae una fila por tienda: en un pedido con varias, el
              // id del pedido se repite. El código de la parte (MM-…-1) no.
              key={order.order_code ?? order.order_id}
              order={order}
              onRate={handleOpenRating}
              onChanged={fetchOrders}
            />
          ))
        )}
      </div>

      {meta && (
        <Pagination
          currentPage={page}
          totalPages={meta.totalPages}
          onPageChange={setPage}
        />
      )}

      <RatingModal
        isOpen={isRatingModalOpen}
        storeId={ratingStoreId}
        storeName={orders.find(o => o.store_id === ratingStoreId)?.store_name || undefined}
        onClose={() => setIsRatingModalOpen(false)}
        onSave={(data) => {
          if (ratingStoreId) submitReview(ratingStoreId, data);
        }}
      />
    </div>
  );
}
