import { useGetDocumentOverviewQuery } from '@/api/adminApi';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { StatusBadge } from '@/components/ui/Badge';
import { AlertTriangle, CheckCircle, XCircle, FileText } from 'lucide-react';
import { timeAgo } from '@/lib/utils';

interface DocItem {
  id: string;
  name: string;
  status: string;
  createdAt: string;
}

export function DocumentsAdminPage() {
  const { data, isLoading } = useGetDocumentOverviewQuery();

  if (isLoading) return <SkeletonCard />;

  const recent = (data?.recentlyUploaded as DocItem[]) ?? [];
  const quarantined = (data?.quarantined as DocItem[]) ?? [];
  const failed = (data?.failed as DocItem[]) ?? [];

  return (
    <div className="space-y-6">
      {/* Quarantined — Critical section */}
      {quarantined.length > 0 && (
        <div className="glass-card p-5 border-red-500/20 border">
          <div className="flex items-center gap-3 mb-4">
            <AlertTriangle size={20} className="text-red-400" />
            <h3 className="font-semibold text-red-300">
              {quarantined.length} Quarantined file{quarantined.length !== 1 ? 's' : ''}
            </h3>
            <span className="text-xs text-surface-500">Viruses detected — review required</span>
          </div>
          <div className="space-y-2">
            {quarantined.map((doc) => (
              <div key={doc.id} className="flex items-center gap-3 p-3 bg-red-500/10 rounded-lg">
                <FileText size={16} className="text-red-400 shrink-0" />
                <p className="text-sm text-surface-100 flex-1 truncate">{doc.name}</p>
                <span className="text-xs text-surface-500">{timeAgo(doc.createdAt)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Failed */}
      {failed.length > 0 && (
        <div className="glass-card p-5">
          <div className="flex items-center gap-3 mb-4">
            <XCircle size={20} className="text-surface-500" />
            <h3 className="font-semibold text-surface-100">
              {failed.length} Failed upload{failed.length !== 1 ? 's' : ''}
            </h3>
          </div>
          <div className="space-y-2">
            {failed.map((doc) => (
              <div key={doc.id} className="flex items-center gap-3 p-3 bg-surface-800 rounded-lg">
                <FileText size={16} className="text-surface-500 shrink-0" />
                <p className="text-sm text-surface-300 flex-1 truncate">{doc.name}</p>
                <StatusBadge status="FAILED" />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recently Uploaded */}
      <div className="glass-card overflow-hidden">
        <div className="px-5 py-4 border-b border-surface-700 flex items-center gap-2">
          <CheckCircle size={16} className="text-emerald-400" />
          <h3 className="font-semibold text-surface-100">Recently uploaded</h3>
        </div>
        {recent.length === 0 ? (
          <p className="p-5 text-surface-500 text-sm">No recently uploaded files.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-surface-800">
                <th className="text-left px-5 py-3 text-xs font-medium text-surface-500 uppercase tracking-wider">
                  File
                </th>
                <th className="text-left px-5 py-3 text-xs font-medium text-surface-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="text-right px-5 py-3 text-xs font-medium text-surface-500 uppercase tracking-wider">
                  Uploaded
                </th>
              </tr>
            </thead>
            <tbody>
              {recent.map((doc) => (
                <tr key={doc.id} className="border-b border-surface-800 last:border-0">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      <FileText size={15} className="text-surface-500 shrink-0" />
                      <p className="text-surface-100 truncate max-w-xs">{doc.name}</p>
                    </div>
                  </td>
                  <td className="px-5 py-3">
                    <StatusBadge status={doc.status as Parameters<typeof StatusBadge>[0]['status']} />
                  </td>
                  <td className="px-5 py-3 text-right text-surface-500 text-xs">
                    {timeAgo(doc.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
