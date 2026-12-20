import { useState } from 'react';
import { useGetActivityLogQuery } from '@/api/adminApi';
import { SkeletonTable } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { Button } from '@/components/ui/Button';
import { formatDateTime } from '@/lib/utils';
import { Activity } from 'lucide-react';

const ACTION_COLORS: Record<string, string> = {
  UPLOAD: 'text-primary-400 bg-primary-500/10',
  DOWNLOAD: 'text-emerald-400 bg-emerald-500/10',
  DELETE: 'text-red-400 bg-red-500/10',
  MOVE: 'text-amber-400 bg-amber-500/10',
  RENAME: 'text-blue-400 bg-blue-500/10',
  VIEW: 'text-surface-400 bg-surface-700',
  PERMISSION_CHANGE: 'text-violet-400 bg-violet-500/10',
  RESTORE: 'text-teal-400 bg-teal-500/10',
};

export function ActivityLogPage() {
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [filters, setFilters] = useState({
    actorId: '',
    action: '',
    targetType: '',
    from: '',
    to: '',
  });

  const { data, isLoading, isFetching } = useGetActivityLogQuery({
    actorId: filters.actorId || undefined,
    action: filters.action || undefined,
    targetType: filters.targetType || undefined,
    from: filters.from || undefined,
    to: filters.to || undefined,
    cursor,
    limit: 50,
  });

  const items = (data?.items as Array<{
    id: string;
    action: string;
    targetType: string;
    targetId: string;
    createdAt: string;
    actor?: { id: string; name: string; email: string };
    metadata?: Record<string, unknown>;
  }>)  ?? [];

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="glass-card p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div>
          <label className="block text-xs text-surface-500 mb-1">Action</label>
          <select
            id="activity-action-filter"
            value={filters.action}
            onChange={(e) => setFilters((f) => ({ ...f, action: e.target.value }))}
            className="input-base text-sm"
          >
            <option value="">All actions</option>
            {['UPLOAD', 'DOWNLOAD', 'DELETE', 'MOVE', 'RENAME', 'VIEW', 'PERMISSION_CHANGE', 'RESTORE'].map((a) => (
              <option key={a} value={a}>{a}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs text-surface-500 mb-1">Target type</label>
          <select
            id="activity-target-filter"
            value={filters.targetType}
            onChange={(e) => setFilters((f) => ({ ...f, targetType: e.target.value }))}
            className="input-base text-sm"
          >
            <option value="">All types</option>
            {['DOCUMENT', 'FOLDER', 'USER'].map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs text-surface-500 mb-1">From</label>
          <input
            id="activity-from-filter"
            type="date"
            value={filters.from}
            onChange={(e) => setFilters((f) => ({ ...f, from: e.target.value }))}
            className="input-base text-sm"
          />
        </div>
        <div>
          <label className="block text-xs text-surface-500 mb-1">To</label>
          <input
            id="activity-to-filter"
            type="date"
            value={filters.to}
            onChange={(e) => setFilters((f) => ({ ...f, to: e.target.value }))}
            className="input-base text-sm"
          />
        </div>
      </div>

      {/* Table */}
      {isLoading ? (
        <SkeletonTable rows={10} />
      ) : items.length === 0 ? (
        <EmptyState
          variant="custom"
          title="No activity found"
          description="There are no activity log entries matching your filters."
        />
      ) : (
        <div className="glass-card overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-surface-700">
                {['Actor', 'Action', 'Target', 'Date'].map((h) => (
                  <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-surface-500 uppercase tracking-wider">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className="border-b border-surface-800 hover:bg-surface-800/40">
                  <td className="px-4 py-3">
                    <div>
                      <p className="font-medium text-surface-100">{item.actor?.name ?? 'System'}</p>
                      <p className="text-xs text-surface-500">{item.actor?.email}</p>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`status-badge ${ACTION_COLORS[item.action] ?? 'bg-surface-700 text-surface-400'}`}>
                      {item.action}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div>
                      <p className="text-surface-300">{item.targetType}</p>
                      <p className="text-xs text-surface-600 font-mono">{item.targetId.slice(0, 12)}...</p>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-surface-500 text-xs">
                    {formatDateTime(item.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {data?.hasNextPage && (
            <div className="p-4 border-t border-surface-700 text-center">
              <Button
                variant="secondary"
                size="sm"
                loading={isFetching}
                onClick={() => setCursor(data.nextCursor ?? undefined)}
                id="activity-load-more"
              >
                Load more
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
