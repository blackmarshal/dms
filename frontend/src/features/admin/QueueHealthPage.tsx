import { useGetQueueHealthQuery } from '@/api/adminApi';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { Layers, RefreshCw } from 'lucide-react';

const QUEUE_COLORS: Record<string, string> = {
  'email': 'text-blue-400 bg-blue-500/10',
  'virus-scan': 'text-amber-400 bg-amber-500/10',
  'thumbnail': 'text-emerald-400 bg-emerald-500/10',
  'cleanup': 'text-violet-400 bg-violet-500/10',
  'digest': 'text-indigo-400 bg-indigo-500/10',
};

export function QueueHealthPage() {
  // Auto-refresh every 10 seconds per spec §9
  const { data: queues, isLoading, refetch } = useGetQueueHealthQuery(undefined, {
    pollingInterval: 10_000,
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-surface-500 text-sm">Auto-refreshes every 10 seconds</p>
        <button
          onClick={() => refetch()}
          className="btn-ghost text-xs gap-1.5"
          aria-label="Refresh queue health"
        >
          <RefreshCw size={13} />
          Refresh
        </button>
      </div>

      {isLoading ? (
        <SkeletonCard />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {(queues ?? []).map((queue) => (
            <div key={queue.name} className="glass-card p-5">
              {/* Queue name */}
              <div className="flex items-center gap-3 mb-4">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                    QUEUE_COLORS[queue.name] ?? 'text-surface-400 bg-surface-700'
                  }`}
                >
                  <Layers size={18} />
                </div>
                <div>
                  <p className="font-semibold text-surface-100 capitalize">
                    {queue.name.replace('-', ' ')}
                  </p>
                  <p className="text-xs text-surface-500">BullMQ Queue</p>
                </div>
              </div>

              {/* Counts */}
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: 'Waiting', value: queue.waiting, color: 'text-surface-300' },
                  { label: 'Active', value: queue.active, color: queue.active > 0 ? 'text-primary-400' : 'text-surface-300' },
                  { label: 'Completed', value: queue.completed, color: 'text-emerald-400' },
                  { label: 'Failed', value: queue.failed, color: queue.failed > 0 ? 'text-red-400' : 'text-surface-300' },
                ].map((stat) => (
                  <div key={stat.label} className="bg-surface-800/60 rounded-lg p-3">
                    <p className="text-xs text-surface-500 mb-1">{stat.label}</p>
                    <p className={`text-xl font-bold ${stat.color}`}>{stat.value}</p>
                  </div>
                ))}
              </div>

              {/* Delayed */}
              {queue.delayed > 0 && (
                <div className="mt-3 flex items-center justify-between text-xs text-surface-500">
                  <span>Delayed</span>
                  <span className="text-amber-400">{queue.delayed}</span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
