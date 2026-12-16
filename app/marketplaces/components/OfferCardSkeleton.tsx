import { Skeleton } from '@/components/ui/skeleton';

/** `OfferCard` mientras carga, con sus mismas medidas. */
export function OfferCardSkeleton() {
  return (
    <div className="relative flex min-h-64 w-full min-w-0 flex-col overflow-hidden rounded-[28px] bg-mm-gbg/60 sm:min-h-80">
      <div className="space-y-2 p-4 sm:p-5">
        <Skeleton className="h-3 w-1/2 bg-mm-crd/60" />
        <Skeleton className="h-8 w-2/3 bg-mm-crd/60 sm:h-12" />
        <Skeleton className="h-3 w-4/5 bg-mm-crd/60" />
      </div>
      <div className="mt-auto flex h-28 items-end justify-center pb-3 sm:h-40">
        <Skeleton className="h-24 w-24 rounded-full bg-mm-crd/60 sm:h-32 sm:w-32" />
      </div>
    </div>
  );
}
