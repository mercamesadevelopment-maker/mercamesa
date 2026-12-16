import { Skeleton, SkeletonRegion, repeatSkeleton } from '@/components/ui/skeleton';
import { OfferCardSkeleton } from '@/app/marketplaces/components/OfferCardSkeleton';

/** El filtro y la rejilla de Promociones mientras cargan. */
export function PromotionsPageSkeleton() {
  return (
    <SkeletonRegion label="Cargando promociones…" className="space-y-6 sm:space-y-8">
      <div className="flex flex-col lg:flex-row gap-4">
        <Skeleton className="h-11 flex-grow rounded-full" />
        <Skeleton className="h-11 w-full lg:w-56 rounded-full" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-6">
        {repeatSkeleton(8, () => <OfferCardSkeleton />)}
      </div>
    </SkeletonRegion>
  );
}
