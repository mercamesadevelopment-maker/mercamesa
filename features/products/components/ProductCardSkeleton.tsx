import { Skeleton } from '@/components/ui/skeleton';

/** `ProductCard` mientras carga, con sus mismas medidas. */
export function ProductCardSkeleton() {
  return (
    <div className="flex flex-col overflow-hidden rounded-[28px] bg-white shadow-[0_10px_30px_-18px_rgba(14,59,47,0.35)]">
      <Skeleton className="m-2 mb-0 aspect-[5/4] rounded-[22px]" />
      <div className="flex flex-grow flex-col items-center px-3 pt-3 pb-3 gap-1.5">
        <Skeleton className="h-4 w-4/5" />
        <Skeleton className="h-2.5 w-1/3" />
        <Skeleton className="h-2.5 w-1/2" />
        <Skeleton className="h-2 w-2/5" />
        <Skeleton className="mt-2 h-5 w-2/5" />
        <Skeleton className="mt-2 h-9 w-full rounded-full" />
      </div>
    </div>
  );
}
