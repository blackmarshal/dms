import { useState } from 'react';
import { UserPlus, ShieldOff, Edit2, CheckCircle, XCircle } from 'lucide-react';
import {
  useListUsersQuery,
  useInviteUserMutation,
  useUpdateUserMutation,
  useDisableUserMutation,
} from '@/api/adminApi';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { SkeletonTable } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { timeAgo } from '@/lib/utils';

const ROLE_COLORS = {
  ADMIN: 'bg-violet-500/15 text-violet-400',
  MANAGER: 'bg-blue-500/15 text-blue-400',
  EMPLOYEE: 'bg-surface-700 text-surface-400',
};

const STATUS_COLORS = {
  ACTIVE: 'bg-emerald-500/15 text-emerald-400',
  INVITED: 'bg-amber-500/15 text-amber-400',
  DISABLED: 'bg-red-500/15 text-red-400',
};

export function UsersPage() {
  const { data: users = [], isLoading } = useListUsersQuery();
  const [inviteUser] = useInviteUserMutation();
  const [updateUser] = useUpdateUserMutation();
  const [disableUser] = useDisableUserMutation();

  const [showInvite, setShowInvite] = useState(false);
  const [inviteForm, setInviteForm] = useState({ email: '', name: '', role: 'EMPLOYEE' });
  const [inviting, setInviting] = useState(false);

  const handleInvite = async () => {
    if (!inviteForm.email || !inviteForm.name) return;
    setInviting(true);
    try {
      await inviteUser(inviteForm).unwrap();
      setShowInvite(false);
      setInviteForm({ email: '', name: '', role: 'EMPLOYEE' });
    } finally {
      setInviting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <p className="text-surface-500 text-sm">{users.length} total users</p>
        <Button
          size="sm"
          icon={<UserPlus size={15} />}
          onClick={() => setShowInvite(true)}
          id="invite-user-button"
        >
          Invite user
        </Button>
      </div>

      {/* Table */}
      {isLoading ? (
        <SkeletonTable rows={6} />
      ) : users.length === 0 ? (
        <EmptyState variant="no-users" />
      ) : (
        <div className="glass-card overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-surface-700">
                <th className="text-left px-4 py-3 text-xs font-semibold text-surface-500 uppercase tracking-wider">
                  User
                </th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-surface-500 uppercase tracking-wider">
                  Role
                </th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-surface-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="text-right px-4 py-3 text-xs font-semibold text-surface-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr
                  key={user.id}
                  className="border-b border-surface-800 hover:bg-surface-800/40 transition-colors"
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-primary-700 flex items-center justify-center text-xs font-bold text-primary-200 shrink-0">
                        {user.name?.charAt(0).toUpperCase() ?? '?'}
                      </div>
                      <div>
                        <p className="font-medium text-surface-100">{user.name}</p>
                        <p className="text-xs text-surface-500">{user.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={user.role}
                      onChange={(e) =>
                        updateUser({ id: user.id, role: e.target.value })
                      }
                      className="bg-transparent border-none text-sm focus:outline-none cursor-pointer"
                      aria-label={`Change role for ${user.name}`}
                    >
                      <option value="EMPLOYEE">Employee</option>
                      <option value="MANAGER">Manager</option>
                      <option value="ADMIN">Admin</option>
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`status-badge ${STATUS_COLORS[user.status as keyof typeof STATUS_COLORS] ?? 'bg-surface-700 text-surface-400'}`}
                    >
                      {user.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {user.status !== 'DISABLED' && (
                      <button
                        onClick={() => disableUser(user.id)}
                        className="btn-ghost text-xs text-surface-500 hover:text-red-400 gap-1"
                        title="Disable user"
                      >
                        <ShieldOff size={14} />
                        Disable
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Invite Modal */}
      <Modal
        isOpen={showInvite}
        onClose={() => setShowInvite(false)}
        title="Invite new user"
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowInvite(false)}>
              Cancel
            </Button>
            <Button loading={inviting} onClick={handleInvite} id="confirm-invite">
              Send invitation
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="invite-name-input" className="block text-sm font-medium text-surface-300 mb-1.5">
              Full name
            </label>
            <input
              id="invite-name-input"
              type="text"
              value={inviteForm.name}
              onChange={(e) => setInviteForm((f) => ({ ...f, name: e.target.value }))}
              className="input-base"
              placeholder="Jane Smith"
            />
          </div>
          <div>
            <label htmlFor="invite-email-input" className="block text-sm font-medium text-surface-300 mb-1.5">
              Email address
            </label>
            <input
              id="invite-email-input"
              type="email"
              value={inviteForm.email}
              onChange={(e) => setInviteForm((f) => ({ ...f, email: e.target.value }))}
              className="input-base"
              placeholder="jane@company.com"
            />
          </div>
          <div>
            <label htmlFor="invite-role-select" className="block text-sm font-medium text-surface-300 mb-1.5">
              Role
            </label>
            <select
              id="invite-role-select"
              value={inviteForm.role}
              onChange={(e) => setInviteForm((f) => ({ ...f, role: e.target.value }))}
              className="input-base"
            >
              <option value="EMPLOYEE">Employee</option>
              <option value="MANAGER">Manager</option>
              <option value="ADMIN">Admin</option>
            </select>
          </div>
        </div>
      </Modal>
    </div>
  );
}
