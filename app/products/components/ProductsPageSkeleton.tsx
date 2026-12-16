import { Skeleton, SkeletonRegion, repeatSkeleton } from '@/components/ui/skeleton';
import { ProductCardSkeleton } from '@/features/products/components/ProductCardSkeleton';

/** Los filtros y la rejilla de Productos en la primera carga. */
export function ProductsPageSkeleton() {
  return (
    <SkeletonRegion label="Cargando productos…" className="space-y-8">
      <div className="space-y-6">
        <div className="flex flex-col lg:flex-row gap-6">
          <Skeleton className="h-11 flex-grow rounded-full" />
          <Skeleton className="h-12 w-full lg:w-72 rounded-full" />
          <Skeleton className="h-12 w-full lg:w-64 rounded-full" />
        </div>
        <div className="flex gap-2 overflow-hidden">
          {repeatSkeleton(6, () => (
            <Skeleton className="h-9 w-24 shrink-0 rounded-full" />
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 sm:gap-6">
        {repeatSkeleton(10, () => <ProductCardSkeleton />)}
      </div>
    </SkeletonRegion>
  );
}
