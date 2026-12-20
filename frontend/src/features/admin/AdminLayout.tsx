import { Outlet, NavLink } from 'react-router-dom';
import { Users, HardDrive, Activity, Layers, FileText } from 'lucide-react';
import { cn } from '@/components/ui/cn';

const ADMIN_TABS = [
  { to: '/admin/users', icon: <Users size={16} />, label: 'Users' },
  { to: '/admin/documents', icon: <FileText size={16} />, label: 'Documents' },
  { to: '/admin/storage', icon: <HardDrive size={16} />, label: 'Storage' },
  { to: '/admin/activity', icon: <Activity size={16} />, label: 'Activity Log' },
  { to: '/admin/queues', icon: <Layers size={16} />, label: 'Queue Health' },
];

export function AdminLayout() {
  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-surface-100">Admin Dashboard</h1>
        <p className="text-surface-500 text-sm mt-1">
          Manage users, monitor storage, and track system health
        </p>
      </div>

      {/* Tab navigation */}
      <div className="flex gap-1 border-b border-surface-700 overflow-x-auto pb-px">
        {ADMIN_TABS.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-2 px-4 py-2.5 text-sm font-medium whitespace-nowrap border-b-2 -mb-px transition-all duration-150',
                isActive
                  ? 'border-primary-500 text-primary-400'
                  : 'border-transparent text-surface-500 hover:text-surface-300 hover:border-surface-500'
              )
            }
          >
            {tab.icon}
            {tab.label}
          </NavLink>
        ))}
      </div>

      {/* Tab content */}
      <Outlet />
    </div>
  );
}
