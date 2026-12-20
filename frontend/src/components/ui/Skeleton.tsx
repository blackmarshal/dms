import { cn } from './cn';

interface SkeletonProps {
  className?: string;
  lines?: number;
  height?: string;
}

export function Skeleton({ className, height = 'h-4' }: SkeletonProps) {
  return (
    <div
      className={cn(
        'skeleton rounded',
        height,
        className
      )}
      aria-hidden="true"
    />
  );
}

export function SkeletonTable({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2" aria-busy="true" aria-label="Loading...">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 p-4 rounded-lg bg-surface-800/50">
          <Skeleton className="w-8 h-8 rounded-lg shrink-0" height="h-8" />
          <div className="flex-1 space-y-2">
            <Skeleton className="w-2/5" />
            <Skeleton className="w-1/4 h-3" height="h-3" />
          </div>
          <Skeleton className="w-16 h-6 rounded-full" height="h-6" />
          <Skeleton className="w-20" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonCard() {
  return (
    <div className="glass-card p-6 space-y-4">
      <Skeleton className="w-1/3 h-5" height="h-5" />
      <Skeleton className="w-full" />
      <Skeleton className="w-4/5" />
    </div>
  );
}
