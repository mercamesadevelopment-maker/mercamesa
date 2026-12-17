import { Skeleton, SkeletonRegion } from '@/components/ui/skeleton';
import { TableSkeleton } from '@/components/ui/table/components/TableSkeleton';

/** Los filtros y la tabla de comercios del onboarding mientras cargan. */
export function OnboardingSkeleton() {
  return (
    <SkeletonRegion label="Cargando tus comercios…" className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-white p-4 rounded-2xl border border-mm-crd shadow-sm">
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
      </div>
      <TableSkeleton rows={5} columns={4} />
    </SkeletonRegion>
  );
}
