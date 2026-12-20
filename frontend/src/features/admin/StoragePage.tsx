import { useGetStorageUsageQuery } from '@/api/adminApi';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { formatBytes, timeAgo } from '@/lib/utils';
import { HardDrive, User, Folder } from 'lucide-react';

export function StoragePage() {
  const { data, isLoading } = useGetStorageUsageQuery();

  return (
    <div className="space-y-6">
      {isLoading ? (
        <SkeletonCard />
      ) : data ? (
        <>
          {/* Total */}
          <div className="glass-card p-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-primary-500/15 flex items-center justify-center">
                <HardDrive size={24} className="text-primary-400" />
              </div>
              <div>
                <p className="text-surface-500 text-sm">Total storage used</p>
                <p className="text-3xl font-bold text-surface-100">
                  {formatBytes(data.totalBytes)}
                </p>
                <p className="text-xs text-surface-600 mt-1">
                  Generated {timeAgo(data.generatedAt)}
                </p>
              </div>
            </div>
          </div>

          {/* Per user */}
          <div className="glass-card overflow-hidden">
            <div className="px-6 py-4 border-b border-surface-700">
              <div className="flex items-center gap-2">
                <User size={16} className="text-surface-500" />
                <h3 className="font-semibold text-surface-100">By user</h3>
              </div>
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-surface-800">
                  <th className="text-left px-6 py-3 text-xs font-medium text-surface-500 uppercase tracking-wider">
                    User
                  </th>
                  <th className="text-right px-6 py-3 text-xs font-medium text-surface-500 uppercase tracking-wider">
                    Files
                  </th>
                  <th className="text-right px-6 py-3 text-xs font-medium text-surface-500 uppercase tracking-wider">
                    Storage
                  </th>
                  <th className="px-6 py-3" />
                </tr>
              </thead>
              <tbody>
                {(data.perUser ?? [])
                  .slice()
                  .sort((a, b) => b.totalBytes - a.totalBytes)
                  .map((row, i) => (
                    <tr key={i} className="border-b border-surface-800 last:border-0">
                      <td className="px-6 py-3">
                        <div className="flex items-center gap-3">
                          <div className="w-7 h-7 rounded-full bg-primary-700 flex items-center justify-center text-xs font-bold text-primary-200">
                            {row.user?.name?.charAt(0) ?? '?'}
                          </div>
                          <div>
                            <p className="font-medium text-surface-100">
                              {row.user?.name ?? 'Unknown User'}
                            </p>
                            <p className="text-xs text-surface-500">{row.user?.email ?? '—'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-3 text-right text-surface-400">
                        {row.fileCount}
                      </td>
                      <td className="px-6 py-3 text-right font-medium text-surface-100">
                        {formatBytes(row.totalBytes)}
                      </td>
                      <td className="px-6 py-3">
                        {/* Percentage bar */}
                        <div className="w-24 bg-surface-700 rounded-full h-1.5 ml-auto">
                          <div
                            className="h-1.5 bg-primary-500 rounded-full"
                            style={{
                              width: `${data.totalBytes > 0 ? Math.round((row.totalBytes / data.totalBytes) * 100) : 0}%`,
                            }}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          {/* Per folder */}
          <div className="glass-card overflow-hidden">
            <div className="px-6 py-4 border-b border-surface-700">
              <div className="flex items-center gap-2">
                <Folder size={16} className="text-surface-500" />
                <h3 className="font-semibold text-surface-100">By folder</h3>
              </div>
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-surface-800">
                  <th className="text-left px-6 py-3 text-xs font-medium text-surface-500 uppercase tracking-wider">
                    Folder
                  </th>
                  <th className="text-right px-6 py-3 text-xs font-medium text-surface-500 uppercase tracking-wider">
                    Files
                  </th>
                  <th className="text-right px-6 py-3 text-xs font-medium text-surface-500 uppercase tracking-wider">
                    Storage
                  </th>
                </tr>
              </thead>
              <tbody>
                {(data.perFolder ?? [])
                  .slice()
                  .sort((a, b) => b.totalBytes - a.totalBytes)
                  .slice(0, 20)
                  .map((row) => (
                    <tr key={row.id} className="border-b border-surface-800 last:border-0">
                      <td className="px-6 py-3">
                        <p className="font-medium text-surface-100">{row.name}</p>
                        <p className="text-xs text-surface-600 font-mono">{row.path}</p>
                      </td>
                      <td className="px-6 py-3 text-right text-surface-400">{row.fileCount}</td>
                      <td className="px-6 py-3 text-right font-medium text-surface-100">
                        {formatBytes(row.totalBytes)}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </div>
  );
}
