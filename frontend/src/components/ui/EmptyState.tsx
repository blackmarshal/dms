import { FolderOpen, Search, FileX, Users, Shield } from 'lucide-react';

type EmptyStateVariant =
  | 'empty-folder'
  | 'no-search-results'
  | 'no-documents'
  | 'no-users'
  | 'no-permissions'
  | 'custom';

interface EmptyStateProps {
  variant?: EmptyStateVariant;
  title?: string;
  description?: string;
  action?: React.ReactNode;
}

const VARIANTS: Record<
  EmptyStateVariant,
  { icon: React.ReactNode; title: string; description: string }
> = {
  'empty-folder': {
    icon: <FolderOpen size={48} className="text-surface-600" />,
    title: 'This folder is empty',
    description: 'Upload files or create subfolders to get started.',
  },
  'no-search-results': {
    icon: <Search size={48} className="text-surface-600" />,
    title: 'No results found',
    description: 'Try adjusting your search terms or filters.',
  },
  'no-documents': {
    icon: <FileX size={48} className="text-surface-600" />,
    title: 'No documents',
    description: 'There are no documents matching your criteria.',
  },
  'no-users': {
    icon: <Users size={48} className="text-surface-600" />,
    title: 'No users yet',
    description: 'Invite team members to get started.',
  },
  'no-permissions': {
    icon: <Shield size={48} className="text-surface-600" />,
    title: 'No permissions set',
    description: 'Add permissions to control access to this folder.',
  },
  custom: {
    icon: null,
    title: '',
    description: '',
  },
};

export function EmptyState({
  variant = 'custom',
  title,
  description,
  action,
}: EmptyStateProps) {
  const config = VARIANTS[variant];

  return (
    <div className="flex flex-col items-center justify-center py-20 px-8 text-center animate-fade-in">
      <div className="mb-4 opacity-60">{config.icon}</div>
      <h3 className="text-lg font-semibold text-surface-300 mb-2">
        {title ?? config.title}
      </h3>
      <p className="text-sm text-surface-500 max-w-sm mb-6">
        {description ?? config.description}
      </p>
      {action}
    </div>
  );
}
