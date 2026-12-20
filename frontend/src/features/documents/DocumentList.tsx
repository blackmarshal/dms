import { useRef, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  type SortingState,
  type ColumnDef,
  flexRender,
} from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  File,
  FileImage,
  FileVideo,
  FileSpreadsheet,
  FileText as FilePdf,
  Download,
  MoreHorizontal,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Trash2,
  Edit2,
  FolderInput,
  Clock,
} from 'lucide-react';
import { useListDocumentsQuery, useGetDownloadUrlMutation, useDeleteDocumentMutation, useUpdateDocumentMutation, type Document } from '@/api/documentsApi';
import { StatusBadge } from '@/components/ui/Badge';
import { SkeletonTable } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { formatBytes, timeAgo, getMimeColor } from '@/lib/utils';
import { UploadPanel } from './UploadPanel';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';

function getMimeIcon(mimeType: string = '') {
  if (mimeType.startsWith('image/')) return <FileImage size={18} />;
  if (mimeType.startsWith('video/')) return <FileVideo size={18} />;
  if (mimeType.includes('pdf')) return <FilePdf size={18} />;
  if (mimeType.includes('sheet')) return <FileSpreadsheet size={18} />;
  return <File size={18} />;
}

interface DocumentListProps {
  folderId: string;
}

export function DocumentList({ folderId }: DocumentListProps) {
  // ─── URL Search Params for shareable sort/filter state (§10.4) ────────────
  const [searchParams, setSearchParams] = useSearchParams();
  const sort = (searchParams.get('sort') as 'name' | 'createdAt' | 'sizeBytes') ?? 'createdAt';
  const order = (searchParams.get('order') as 'asc' | 'desc') ?? 'desc';
  const mimeFilter = searchParams.get('mimeType') ?? undefined;

  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [allItems, setAllItems] = useState<Document[]>([]);
  const [showUpload, setShowUpload] = useState(false);

  const { data, isLoading, isFetching } = useListDocumentsQuery(
    { folderId, cursor, limit: 50, sort, order, mimeType: mimeFilter },
    { refetchOnMountOrArgChange: true }
  );

  // Accumulate items for virtual scroll
  const items = data?.items ?? [];
  const [getDownloadUrl] = useGetDownloadUrlMutation();
  const [deleteDocument] = useDeleteDocumentMutation();
  const [updateDocument] = useUpdateDocumentMutation();

  const [editingDoc, setEditingDoc] = useState<Document | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [isRenaming, setIsRenaming] = useState(false);

  const handleStartRename = (doc: Document) => {
    setEditingDoc(doc);
    setRenameValue(doc.name);
  };

  const handleSaveRename = async () => {
    if (!editingDoc || !renameValue.trim()) return;
    setIsRenaming(true);
    try {
      await updateDocument({ id: editingDoc.id, name: renameValue.trim() }).unwrap();
      setEditingDoc(null);
    } catch {
      console.error('Rename failed');
    } finally {
      setIsRenaming(false);
    }
  };

  // ─── Sorting via URL params (§10.4 — shareable/bookmarkable) ────────────
  const [sorting, setSorting] = useState<SortingState>([{ id: sort, desc: order === 'desc' }]);

  const handleSortingChange = (updater: SortingState | ((prev: SortingState) => SortingState)) => {
    const newSorting = typeof updater === 'function' ? updater(sorting) : updater;
    setSorting(newSorting);
    if (newSorting.length > 0) {
      const { id, desc } = newSorting[0];
      setSearchParams((prev) => {
        prev.set('sort', id);
        prev.set('order', desc ? 'desc' : 'asc');
        return prev;
      });
      setCursor(undefined);
    }
  };

  const handleDownload = async (doc: Document) => {
    if (doc.status !== 'AVAILABLE') return;
    try {
      const result = await getDownloadUrl(doc.id).unwrap();
      window.open(result.downloadUrl, '_blank', 'noopener,noreferrer');
    } catch {
      console.error('Download failed');
    }
  };

  // ─── TanStack Table Columns ──────────────────────────────────────────────
  const columns: ColumnDef<Document>[] = [
    {
      id: 'icon',
      size: 40,
      cell: ({ row }) => (
        <span className={getMimeColor(row.original.currentVersion?.mimeType ?? '')}>
          {getMimeIcon(row.original.currentVersion?.mimeType ?? '')}
        </span>
      ),
    },
    {
      accessorKey: 'name',
      header: ({ column }) => (
        <SortHeader
          label="Name"
          sorted={column.getIsSorted()}
          onClick={() => column.toggleSorting()}
        />
      ),
      cell: ({ row }) => (
        <span className="font-medium text-surface-100 truncate max-w-xs block">
          {row.original.name}
        </span>
      ),
    },
    {
      id: 'sizeBytes',
      header: 'Size',
      cell: ({ row }) =>
        row.original.currentVersion ? (
          <span className="text-surface-400 text-sm">
            {formatBytes(row.original.currentVersion.sizeBytes)}
          </span>
        ) : (
          <span className="text-surface-600 text-sm">—</span>
        ),
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      id: 'uploadedBy',
      header: 'Uploaded by',
      cell: ({ row }) => (
        <span className="text-surface-400 text-sm">
          {row.original.currentVersion?.uploadedBy?.name ?? '—'}
        </span>
      ),
    },
    {
      accessorKey: 'createdAt',
      header: ({ column }) => (
        <SortHeader
          label="Date"
          sorted={column.getIsSorted()}
          onClick={() => column.toggleSorting()}
        />
      ),
      cell: ({ row }) => (
        <div className="flex items-center gap-1.5 text-surface-500 text-sm">
          <Clock size={12} />
          {timeAgo(row.original.createdAt)}
        </div>
      ),
    },
    {
      id: 'actions',
      size: 100,
      cell: ({ row }) => (
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          <button
            onClick={() => handleDownload(row.original)}
            disabled={row.original.status !== 'AVAILABLE'}
            className="btn-ghost p-1.5 text-surface-400 hover:text-primary-400 disabled:opacity-30"
            title="Download"
          >
            <Download size={15} />
          </button>
          <button
            onClick={() => handleStartRename(row.original)}
            className="btn-ghost p-1.5 text-surface-400 hover:text-surface-200"
            title="Rename"
          >
            <Edit2 size={15} />
          </button>
          <button
            onClick={() => deleteDocument(row.original.id)}
            className="btn-ghost p-1.5 text-surface-400 hover:text-red-400"
            title="Delete"
          >
            <Trash2 size={15} />
          </button>
        </div>
      ),
    },
  ];

  // ─── TanStack Table ───────────────────────────────────────────────────────
  const table = useReactTable({
    data: items,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    state: { sorting },
    onSortingChange: handleSortingChange,
    manualSorting: true, // Server-side sorting
    manualPagination: true,
  });

  // ─── TanStack Virtual ─────────────────────────────────────────────────────
  // Manages only DOM nodes for fetched window of data (§10.4)
  const parentRef = useRef<HTMLDivElement>(null);
  const rowVirtualizer = useVirtualizer({
    count: table.getRowModel().rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 56,
    overscan: 5,
  });

  const virtualItems = rowVirtualizer.getVirtualItems();
  const totalSize = rowVirtualizer.getTotalSize();

  return (
    <div className="space-y-4">
      {/* Header actions */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-semibold text-surface-100">Documents</h2>
          {items.length > 0 && (
            <span className="text-sm text-surface-500">{items.length} files</span>
          )}
        </div>
        <Button
          onClick={() => setShowUpload((v) => !v)}
          size="sm"
          id="upload-button"
        >
          Upload
        </Button>
      </div>

      {/* Upload panel */}
      {showUpload && (
        <div className="glass-card p-4">
          <UploadPanel folderId={folderId} onUploadComplete={() => {}} />
        </div>
      )}

      {/* Table */}
      {isLoading ? (
        <SkeletonTable rows={8} />
      ) : items.length === 0 ? (
        <EmptyState
          variant="empty-folder"
          action={
            <Button onClick={() => setShowUpload(true)} id="upload-first-file">
              Upload your first file
            </Button>
          }
        />
      ) : (
        <div className="glass-card overflow-hidden">
          {/* Table header */}
          <div className="border-b border-surface-700">
            {table.getHeaderGroups().map((headerGroup) => (
              <div
                key={headerGroup.id}
                className="flex items-center px-4 py-3 text-xs font-semibold text-surface-500 uppercase tracking-wider"
              >
                {headerGroup.headers.map((header) => (
                  <div
                    key={header.id}
                    style={{ width: header.getSize() !== 150 ? header.getSize() : undefined }}
                    className={header.id === 'name' ? 'flex-1' : 'shrink-0 mr-6'}
                  >
                    {flexRender(header.column.columnDef.header, header.getContext())}
                  </div>
                ))}
              </div>
            ))}
          </div>

          {/* Table rows */}
          <div className="max-h-[600px] overflow-y-auto divide-y divide-surface-800">
            {table.getRowModel().rows.map((row) => (
              <div
                key={row.id}
                className="group flex items-center px-4 py-3 table-row-hover min-h-[52px]"
              >
                {row.getVisibleCells().map((cell) => (
                  <div
                    key={cell.id}
                    style={{ width: cell.column.getSize() !== 150 ? cell.column.getSize() : undefined }}
                    className={cell.column.id === 'name' ? 'flex-1 min-w-0 mr-6' : 'shrink-0 mr-6'}
                  >
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </div>
                ))}
              </div>
            ))}
          </div>

          {/* Load more */}
          {data?.hasNextPage && (
            <div className="p-4 border-t border-surface-700 text-center">
              <Button
                variant="secondary"
                size="sm"
                loading={isFetching}
                onClick={() => setCursor(data.nextCursor ?? undefined)}
                id="load-more-documents"
              >
                Load more
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Rename File Modal */}
      <Modal
        isOpen={Boolean(editingDoc)}
        onClose={() => setEditingDoc(null)}
        title="Rename file"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditingDoc(null)}>
              Cancel
            </Button>
            <Button loading={isRenaming} onClick={handleSaveRename} id="confirm-rename-file">
              Save changes
            </Button>
          </>
        }
      >
        <div>
          <label
            htmlFor="rename-file-input"
            className="block text-sm font-medium text-surface-300 mb-1.5"
          >
            File name
          </label>
          <input
            id="rename-file-input"
            type="text"
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSaveRename()}
            className="input-base"
            autoFocus
          />
        </div>
      </Modal>
    </div>
  );
}

function SortHeader({
  label,
  sorted,
  onClick,
}: {
  label: string;
  sorted: false | 'asc' | 'desc';
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-1 text-xs font-semibold text-surface-500 uppercase tracking-wider hover:text-surface-300 transition-colors"
    >
      {label}
      {sorted === false && <ArrowUpDown size={12} className="opacity-40" />}
      {sorted === 'asc' && <ArrowUp size={12} className="text-primary-400" />}
      {sorted === 'desc' && <ArrowDown size={12} className="text-primary-400" />}
    </button>
  );
}
