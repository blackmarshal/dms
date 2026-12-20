import { Search, Menu, Bell } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAppSelector } from '@/app/hooks';
import { selectCurrentUser } from '@/features/auth/authSlice';
import { useState } from 'react';

interface TopBarProps {
  onMenuToggle: () => void;
}

export function TopBar({ onMenuToggle }: TopBarProps) {
  const user = useAppSelector(selectCurrentUser);
  const navigate = useNavigate();
  const [searchValue, setSearchValue] = useState('');

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchValue.trim()) {
      navigate(`/search?q=${encodeURIComponent(searchValue.trim())}`);
    }
  };

  return (
    <header className="h-16 flex items-center gap-4 px-6 border-b border-surface-700/50 bg-surface-900/50 backdrop-blur-sm shrink-0">
      {/* Menu toggle (mobile) */}
      <button
        onClick={onMenuToggle}
        className="btn-ghost p-2 -ml-2 md:hidden"
        aria-label="Toggle menu"
      >
        <Menu size={20} />
      </button>

      {/* Search bar */}
      <form onSubmit={handleSearch} className="flex-1 max-w-md">
        <div className="relative">
          <Search
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-surface-500 pointer-events-none"
          />
          <input
            type="search"
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            placeholder="Search documents..."
            className="w-full pl-9 pr-4 py-2 bg-surface-800 border border-surface-700 rounded-lg text-sm text-surface-100 placeholder-surface-500 focus:outline-none focus:ring-1 focus:ring-primary-500 focus:border-primary-500 transition-all"
          />
        </div>
      </form>

      <div className="flex items-center gap-2 ml-auto">
        {/* User badge */}
        {user && (
          <div className="hidden sm:flex items-center gap-2 text-sm text-surface-400">
            <span className="text-surface-500">{user.name}</span>
            <span className="px-2 py-0.5 bg-primary-500/15 text-primary-400 rounded-full text-xs font-medium">
              {user.role}
            </span>
          </div>
        )}
      </div>
    </header>
  );
}
