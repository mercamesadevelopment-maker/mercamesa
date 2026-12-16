import { Skeleton } from '@/components/ui/skeleton';

/** `StoreCard` mientras carga, con sus mismas medidas. */
export function StoreCardSkeleton() {
  return (
    <div className="bg-white rounded-3xl sm:rounded-[32px] border border-mm-crd shadow-sm p-4 sm:p-6 flex flex-col">
      <div className="flex items-start justify-between gap-3 mb-3">
        <Skeleton className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl" />
        <Skeleton className="w-8 h-8 rounded-full" />
      </div>
      <Skeleton className="h-2.5 w-1/3 mb-2" />
      <Skeleton className="h-4 w-4/5 mb-1.5" />
      <Skeleton className="h-4 w-1/2 mb-3" />
      <Skeleton className="h-3 w-full mb-3 sm:mb-4" />
      <div className="pt-3 sm:pt-4 border-t border-mm-gbg flex items-center justify-between gap-2">
        <Skeleton className="h-3 w-1/3" />
        <Skeleton className="h-3 w-1/4" />
      </div>
    </div>
  );
}
