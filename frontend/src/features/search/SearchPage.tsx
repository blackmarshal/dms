import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, Filter, File, Clock, Folder as FolderIcon } from 'lucide-react';
import { useSearchQuery } from '@/api/searchApi';
import { StatusBadge } from '@/components/ui/Badge';
import { SkeletonTable } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { Button } from '@/components/ui/Button';
import { timeAgo } from '@/lib/utils';

export function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.get('q') ?? '';
  const mimeType = searchParams.get('mimeType') ?? '';
  const from = searchParams.get('from') ?? '';
  const to = searchParams.get('to') ?? '';
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [showFilters, setShowFilters] = useState(false);

  const updateParam = (key: string, value: string) => {
    setCursor(undefined);
    setSearchParams((prev) => {
      if (value) prev.set(key, value);
      else prev.delete(key);
      return prev;
    });
  };

  const buildParams = () => ({
    q: query || undefined,
    mimeType: mimeType || undefined,
    from: from || undefined,
    to: to || undefined,
    cursor,
    limit: 20,
  });

  const { data, isLoading, isFetching } = useSearchQuery(buildParams(), {
    skip: !query && !mimeType && !from && !to,
    refetchOnMountOrArgChange: true,
  });

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
  };

  return (
    <div className="space-y-6 max-w-4xl animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-surface-100 mb-2">Search</h1>
        <p className="text-surface-500 text-sm">
          Search documents by name, type, or date range
        </p>
      </div>

      {/* Search form */}
      <form onSubmit={handleSearch} className="space-y-4">
        <div className="flex gap-3">
          <div className="relative flex-1">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-surface-500"
            />
            <input
              id="search-input"
              type="search"
              value={query}
              onChange={(e) => updateParam('q', e.target.value)}
              placeholder="Search by filename..."
              className="input-base pl-10"
            />
          </div>
          <Button type="submit" id="search-submit">
            Search
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => setShowFilters((v) => !v)}
            icon={<Filter size={15} />}
            id="toggle-filters"
          >
            Filters
          </Button>
        </div>

        {/* Filters */}
        {showFilters && (
          <div className="glass-card p-4 grid grid-cols-1 sm:grid-cols-3 gap-4 animate-slide-up">
            <div>
              <label className="block text-xs font-medium text-surface-400 mb-1.5">
                File type
              </label>
              <input
                id="filter-mime-type"
                type="text"
                value={mimeType}
                onChange={(e) => updateParam('mimeType', e.target.value)}
                className="input-base text-sm"
                placeholder="e.g. image/png, application/pdf"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-surface-400 mb-1.5">
                From date
              </label>
              <input
                id="filter-from-date"
                type="date"
                value={from}
                onChange={(e) => updateParam('from', e.target.value)}
                className="input-base text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-surface-400 mb-1.5">
                To date
              </label>
              <input
                id="filter-to-date"
                type="date"
                value={to}
                onChange={(e) => updateParam('to', e.target.value)}
                className="input-base text-sm"
              />
            </div>
          </div>
        )}
      </form>

      {/* Results */}
      {isLoading ? (
        <SkeletonTable rows={5} />
      ) : !data ? null : data.items.length === 0 ? (
        <EmptyState variant="no-search-results" />
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-surface-500">
            {data.total} result{data.total !== 1 ? 's' : ''} found
          </p>

          <div className="space-y-2">
            {data.items.map((result) => (
              <div
                key={result.id}
                className="flex items-center gap-4 p-4 glass-card hover:border-primary-500/20 transition-all duration-150 cursor-pointer group"
              >
                <div className="w-9 h-9 rounded-lg bg-surface-700 flex items-center justify-center shrink-0">
                  <File size={18} className="text-surface-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-surface-100 truncate">
                    {result.name}
                  </p>
                  <div className="flex items-center gap-3 mt-0.5">
                    <span className="text-xs text-surface-500 flex items-center gap-1">
                      <Clock size={11} />
                      {timeAgo(result.createdAt)}
                    </span>
                    <span className="text-xs text-surface-600">
                      ID: {result.folderId.slice(0, 8)}...
                    </span>
                  </div>
                </div>
                <StatusBadge status={result.status as Parameters<typeof StatusBadge>[0]['status']} />
              </div>
            ))}
          </div>

          {data.hasNextPage && (
            <Button
              variant="secondary"
              className="w-full"
              loading={isFetching}
              onClick={() => setCursor(data.nextCursor ?? undefined)}
              id="search-load-more"
            >
              Load more results
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
