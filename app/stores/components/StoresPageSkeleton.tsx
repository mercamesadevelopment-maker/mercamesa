import { Skeleton, SkeletonRegion, repeatSkeleton } from '@/components/ui/skeleton';
import { StoreCardSkeleton } from './StoreCardSkeleton';

/** Los filtros y la rejilla de Comercios mientras cargan. */
export function StoresPageSkeleton() {
  return (
    <SkeletonRegion label="Cargando comercios…" className="space-y-6 sm:space-y-8">
      <div className="space-y-3 sm:space-y-4">
        <div className="flex flex-col lg:flex-row gap-3 sm:gap-4">
          <Skeleton className="h-11 flex-grow rounded-full" />
          <Skeleton className="h-11 w-full lg:w-56 rounded-full" />
          <Skeleton className="h-11 w-full lg:w-44 rounded-full" />
        </div>
        <div className="flex gap-2 overflow-hidden">
          {repeatSkeleton(6, () => (
            <Skeleton className="h-9 w-24 shrink-0 rounded-full" />
          ))}
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6">
        {repeatSkeleton(8, () => <StoreCardSkeleton />)}
      </div>
    </SkeletonRegion>
  );
}
