import { NavLink, useNavigate } from 'react-router-dom';
import {
  Folder,
  Search,
  Shield,
  Users,
  Activity,
  HardDrive,
  Layers,
  ChevronLeft,
  ChevronRight,
  FileText,
  LogOut,
  Settings,
} from 'lucide-react';
import { useAppSelector } from '@/app/hooks';
import {
  selectCurrentUser,
  selectIsAdmin,
} from '@/features/auth/authSlice';
import { useLogoutMutation } from '@/api/authApi';
import { cn } from '@/components/ui/cn';

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
}

interface NavItem {
  to: string;
  icon: React.ReactNode;
  label: string;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/browse', icon: <Folder size={18} />, label: 'Browse' },
  { to: '/search', icon: <Search size={18} />, label: 'Search' },
];

const ADMIN_NAV_ITEMS: NavItem[] = [
  { to: '/admin/users', icon: <Users size={18} />, label: 'Users' },
  { to: '/admin/documents', icon: <FileText size={18} />, label: 'Documents' },
  { to: '/admin/storage', icon: <HardDrive size={18} />, label: 'Storage' },
  { to: '/admin/activity', icon: <Activity size={18} />, label: 'Activity' },
  { to: '/admin/queues', icon: <Layers size={18} />, label: 'Queue Health' },
];

export function Sidebar({ collapsed, onToggle }: SidebarProps) {
  const user = useAppSelector(selectCurrentUser);
  const isAdmin = useAppSelector(selectIsAdmin);
  const [logout] = useLogoutMutation();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <aside
      className={cn(
        'sidebar-glass flex flex-col transition-all duration-300 shrink-0',
        collapsed ? 'w-16' : 'w-64'
      )}
    >
      {/* Logo */}
      <div
        className={cn(
          'flex items-center gap-3 px-4 py-5 border-b border-surface-700/50',
          collapsed && 'justify-center'
        )}
      >
        <div className="w-8 h-8 rounded-lg bg-primary-600 flex items-center justify-center shrink-0">
          <Shield size={16} className="text-white" />
        </div>
        {!collapsed && (
          <span className="font-bold text-surface-100 text-base tracking-tight">
            DMS
          </span>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto py-4 px-2 space-y-1">
        {/* Main nav */}
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              cn(
                'sidebar-item',
                isActive && 'active',
                collapsed && 'justify-center px-2'
              )
            }
            title={collapsed ? item.label : undefined}
          >
            <span className="shrink-0">{item.icon}</span>
            {!collapsed && <span>{item.label}</span>}
          </NavLink>
        ))}

        {/* Admin section */}
        {isAdmin && (
          <>
            {!collapsed && (
              <div className="pt-4 pb-1 px-3">
                <span className="text-xs font-semibold text-surface-600 uppercase tracking-wider">
                  Admin
                </span>
              </div>
            )}
            {collapsed && (
              <div className="pt-3 pb-1 flex justify-center">
                <div className="w-8 border-t border-surface-700" />
              </div>
            )}
            {ADMIN_NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    'sidebar-item',
                    isActive && 'active',
                    collapsed && 'justify-center px-2'
                  )
                }
                title={collapsed ? item.label : undefined}
              >
                <span className="shrink-0">{item.icon}</span>
                {!collapsed && <span>{item.label}</span>}
              </NavLink>
            ))}
          </>
        )}
      </nav>

      {/* Bottom — User + Logout */}
      <div className="border-t border-surface-700/50 p-3 space-y-2">
        {/* User info */}
        {!collapsed && user && (
          <div className="flex items-center gap-3 px-2 py-2">
            <div className="w-8 h-8 rounded-full bg-primary-700 flex items-center justify-center text-xs font-bold text-primary-200 shrink-0">
              {user.name.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-surface-100 truncate">
                {user.name}
              </p>
              <p className="text-xs text-surface-500 truncate">{user.role}</p>
            </div>
          </div>
        )}

        {/* Logout */}
        <button
          onClick={handleLogout}
          className={cn(
            'sidebar-item w-full text-danger hover:text-red-400 hover:bg-red-500/10',
            collapsed && 'justify-center px-2'
          )}
          title={collapsed ? 'Logout' : undefined}
        >
          <LogOut size={18} className="shrink-0" />
          {!collapsed && <span>Logout</span>}
        </button>
      </div>

      {/* Collapse toggle */}
      <button
        onClick={onToggle}
        className="absolute -right-3 top-20 z-10 w-6 h-6 rounded-full bg-surface-700 border border-surface-600 flex items-center justify-center text-surface-400 hover:text-surface-100 hover:bg-surface-600 transition-all duration-150"
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
      >
        {collapsed ? <ChevronRight size={12} /> : <ChevronLeft size={12} />}
      </button>
    </aside>
  );
}
