import { useParams, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import {
  Folder,
  FolderPlus,
  ChevronRight,
  Home,
} from 'lucide-react';
import { useGetFolderQuery, useCreateFolderMutation } from '@/api/foldersApi';
import { DocumentList } from '@/features/documents/DocumentList';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { EmptyState } from '@/components/ui/EmptyState';

export function FolderBrowser() {
  const { folderId = 'root' } = useParams();
  const navigate = useNavigate();
  const [showNewFolderModal, setShowNewFolderModal] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  const isRoot = folderId === 'root';
  const { data, isLoading } = useGetFolderQuery(folderId, {
    refetchOnMountOrArgChange: true,
  });
  const [createFolder, { isLoading: isCreating }] = useCreateFolderMutation();

  const folder = data?.folder;
  const children = data?.children ?? [];
  const breadcrumbs = folder?.breadcrumbs ?? [];

  const handleCreateFolder = async () => {
    if (!newFolderName.trim()) return;
    await createFolder({
      name: newFolderName.trim(),
      parentId: isRoot ? undefined : folderId,
    });
    setNewFolderName('');
    setShowNewFolderModal(false);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Breadcrumbs */}
      <nav className="flex items-center gap-1.5 text-sm" aria-label="Breadcrumb">
        <button
          onClick={() => navigate('/browse')}
          className="flex items-center gap-1.5 text-surface-500 hover:text-surface-200 transition-colors"
        >
          <Home size={15} />
          <span>Home</span>
        </button>
        {breadcrumbs.map((crumb) => (
          <span key={crumb.id} className="flex items-center gap-1.5">
            <ChevronRight size={14} className="text-surface-700" />
            <button
              onClick={() => navigate(`/browse/${crumb.id}`)}
              className="text-surface-400 hover:text-surface-200 transition-colors"
            >
              {crumb.name}
            </button>
          </span>
        ))}
      </nav>

      {/* Folder header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary-500/15 flex items-center justify-center">
            <Folder size={22} className="text-primary-400" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-surface-100">
              {folder?.name ?? 'My Drive'}
            </h1>
            {folder && (
              <p className="text-sm text-surface-500">
                {folder._count.children} {folder._count.children === 1 ? 'folder' : 'folders'} · {folder._count.documents} {folder._count.documents === 1 ? 'file' : 'files'}
              </p>
            )}
          </div>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setShowNewFolderModal(true)}
          icon={<FolderPlus size={15} />}
          id="new-folder-button"
        >
          New folder
        </Button>
      </div>

      {isLoading ? (
        <SkeletonCard />
      ) : (
        <>
          {/* Subfolders */}
          {children.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-surface-500 uppercase tracking-wider">
                Folders
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                {children.map((child) => (
                  <button
                    key={child.id}
                    onClick={() => navigate(`/browse/${child.id}`)}
                    className="flex items-center gap-3 p-4 glass-card hover:border-primary-500/30 hover:bg-primary-500/5 transition-all duration-200 text-left group"
                  >
                    <Folder size={20} className="text-primary-400 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-surface-100 truncate">
                        {child.name}
                      </p>
                      <p className="text-xs text-surface-500">
                        {child._count.documents} {child._count.documents === 1 ? 'file' : 'files'}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Documents */}
          <DocumentList folderId={folderId} />

          {isRoot && children.length === 0 && (
            <EmptyState
              variant="empty-folder"
              action={
                <Button
                  onClick={() => setShowNewFolderModal(true)}
                  icon={<FolderPlus size={16} />}
                  id="create-first-folder"
                >
                  Create your first folder
                </Button>
              }
            />
          )}
        </>
      )}

      {/* New Folder Modal */}
      <Modal
        isOpen={showNewFolderModal}
        onClose={() => setShowNewFolderModal(false)}
        title="Create new folder"
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowNewFolderModal(false)}>
              Cancel
            </Button>
            <Button loading={isCreating} onClick={handleCreateFolder} id="confirm-create-folder">
              Create folder
            </Button>
          </>
        }
      >
        <div>
          <label
            htmlFor="folder-name-input"
            className="block text-sm font-medium text-surface-300 mb-1.5"
          >
            Folder name
          </label>
          <input
            id="folder-name-input"
            type="text"
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleCreateFolder()}
            className="input-base"
            placeholder="e.g. Q4 Reports"
            autoFocus
          />
        </div>
      </Modal>
    </div>
  );
}
