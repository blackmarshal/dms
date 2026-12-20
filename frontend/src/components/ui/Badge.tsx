import { type DocumentStatus } from '@/api/documentsApi';
import {
  CheckCircle,
  Clock,
  Shield,
  AlertTriangle,
  XCircle,
  Loader2,
} from 'lucide-react';

interface StatusBadgeProps {
  status: DocumentStatus;
  showIcon?: boolean;
}

const STATUS_CONFIG: Record<
  DocumentStatus,
  { label: string; classes: string; icon: React.ReactNode }
> = {
  UPLOADING: {
    label: 'Uploading',
    classes: 'bg-surface-700 text-surface-300',
    icon: <Clock size={12} />,
  },
  SCANNING: {
    label: 'Scanning',
    classes: 'bg-amber-500/15 text-amber-400 scanning-pulse',
    icon: <Shield size={12} className="shrink-0" />,
  },
  AVAILABLE: {
    label: 'Available',
    classes: 'bg-emerald-500/15 text-emerald-400',
    icon: <CheckCircle size={12} />,
  },
  QUARANTINED: {
    label: 'Quarantined',
    classes: 'bg-red-500/15 text-red-400',
    icon: <AlertTriangle size={12} />,
  },
  FAILED: {
    label: 'Failed',
    classes: 'bg-red-900/30 text-red-500',
    icon: <XCircle size={12} />,
  },
};

export function StatusBadge({ status, showIcon = true }: StatusBadgeProps) {
  const config = STATUS_CONFIG[status];
  return (
    <span
      className={`status-badge ${config.classes}`}
      title={status === 'SCANNING' ? 'File is being scanned for viruses' : undefined}
    >
      {showIcon && config.icon}
      {config.label}
    </span>
  );
}
