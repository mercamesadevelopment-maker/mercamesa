import { Skeleton, repeatSkeleton } from '@/components/ui/skeleton';

/** La tabla compartida mientras carga: encabezado y `rows` filas de `columns` barras. */
export function TableSkeleton({ rows = 5, columns = 4 }: { rows?: number; columns?: number }) {
  return (
    <div className="bg-white rounded-3xl border border-mm-crd shadow-sm overflow-hidden">
      <div className="flex gap-6 bg-mm-gbg/50 border-b border-mm-crd px-3 sm:px-6 py-4">
        {repeatSkeleton(columns, () => (
          <Skeleton className="h-3 flex-1 bg-mm-crd/60" />
        ))}
      </div>
      {repeatSkeleton(rows, () => (
        <div className="flex items-center gap-6 border-b border-mm-gbg px-3 sm:px-6 py-5 last:border-b-0">
          {repeatSkeleton(columns, (c) => (
            <Skeleton className={c === columns - 1 ? 'h-8 flex-1 rounded-full' : 'h-4 flex-1'} />
          ))}
        </div>
      ))}
    </div>
  );
}
