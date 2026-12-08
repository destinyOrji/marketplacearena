import React, { useState, useEffect, useCallback } from 'react';
import { FiTrash2, FiPlus, FiLock, FiX, FiCheck } from 'react-icons/fi';
import { settingsService } from '../../services/settingsService';
import { AdminUser, AvailablePermission } from '../../types';
import { useAdminAuth } from '../../contexts/AdminAuthContext';

// ─── Tiny reusable primitives (avoids importing missing component paths) ────────

const Badge: React.FC<{ active: boolean }> = ({ active }) => (
  <span
    className={`px-2 py-1 text-xs font-medium rounded-full ${
      active ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
    }`}
  >
    {active ? 'Active' : 'Inactive'}
  </span>
);

const RoleBadge: React.FC<{ role: string }> = ({ role }) => {
  const colours: Record<string, string> = {
    super_admin: 'bg-blue-100 text-blue-800',
    admin: 'bg-gray-100 text-gray-700',
    moderator: 'bg-amber-100 text-amber-800'
  };
  return (
    <span className={`px-2 py-1 text-xs font-medium rounded-full ${colours[role] || 'bg-gray-100 text-gray-800'}`}>
      {role.replace('_', ' ')}
    </span>
  );
};

// ─── Permission editor modal ─────────────────────────────────────────────────

interface PermissionModalProps {
  admin: AdminUser;
  availablePermissions: AvailablePermission[];
  onClose: () => void;
  onSave: (adminId: string, permissions: Record<string, boolean>) => Promise<void>;
}

const PermissionModal: React.FC<PermissionModalProps> = ({ admin, availablePermissions, onClose, onSave }) => {
  const [perms, setPerms] = useState<Record<string, boolean>>({ ...admin.permissions });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Group permissions by category
  const groups = availablePermissions.reduce<Record<string, AvailablePermission[]>>((acc, p) => {
    if (!acc[p.group]) acc[p.group] = [];
    acc[p.group].push(p);
    return acc;
  }, {});

  const handleSave = async () => {
    setSaving(true);
    setError('');
    try {
      await onSave(String(admin.id), perms);
      onClose();
    } catch (e: any) {
      setError(e?.response?.data?.message || 'Failed to save permissions');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Edit Permissions</h2>
            <p className="text-sm text-gray-500">{admin.first_name} {admin.last_name} — {admin.email}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-gray-100">
            <FiX className="h-5 w-5 text-gray-500" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto px-6 py-4 flex-1 space-y-6">
          {Object.entries(groups).map(([group, items]) => (
            <div key={group}>
              <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wider mb-2">{group}</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {items.map(perm => (
                  <label key={perm.key} className="flex items-center space-x-3 p-2 rounded-lg hover:bg-gray-50 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!!perms[perm.key]}
                      onChange={e => setPerms(prev => ({ ...prev, [perm.key]: e.target.checked }))}
                      className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span className="text-sm text-gray-700">{perm.label}</span>
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t flex items-center justify-between">
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex space-x-3 ml-auto">
            <button
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save Permissions'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ─── Create admin modal ───────────────────────────────────────────────────────

interface CreateAdminModalProps {
  availablePermissions: AvailablePermission[];
  onClose: () => void;
  onCreate: (data: {
    email: string; password: string; firstName: string; lastName: string;
    role: string; permissions: Record<string, boolean>;
  }) => Promise<void>;
}

// Preset permission templates per well-known role
const PRESET_PERMS: Record<string, Record<string, boolean>> = {
  admin: {
    dashboard_view: true,
    users_view: true, users_edit: true, users_delete: false,
    professionals_view: true, professionals_verify: true,
    hospitals_view: true, hospitals_verify: true,
    ambulances_view: true, ambulances_verify: true,
    gym_view: true, gym_verify: true,
    blog_view: true, blog_edit: true, blog_delete: false,
    settings_edit: false,
  },
  moderator: {
    dashboard_view: true,
    users_view: true, users_edit: false, users_delete: false,
    professionals_view: true, professionals_verify: false,
    hospitals_view: true, hospitals_verify: false,
    ambulances_view: true, ambulances_verify: false,
    gym_view: true, gym_verify: false,
    blog_view: true, blog_edit: false, blog_delete: false,
    settings_edit: false,
  },
  viewer: {
    dashboard_view: true,
    users_view: true, users_edit: false, users_delete: false,
    professionals_view: true, professionals_verify: false,
    hospitals_view: true, hospitals_verify: false,
    ambulances_view: true, ambulances_verify: false,
    gym_view: true, gym_verify: false,
    blog_view: true, blog_edit: false, blog_delete: false,
    settings_edit: false,
  },
  support: {
    dashboard_view: true,
    users_view: true, users_edit: true, users_delete: false,
    professionals_view: true, professionals_verify: false,
    hospitals_view: true, hospitals_verify: false,
    ambulances_view: true, ambulances_verify: false,
    gym_view: true, gym_verify: false,
    blog_view: false, blog_edit: false, blog_delete: false,
    settings_edit: false,
  },
};

const ROLE_SUGGESTIONS = ['admin', 'moderator', 'viewer', 'support', 'editor', 'analyst', 'finance'];

const CreateAdminModal: React.FC<CreateAdminModalProps> = ({ availablePermissions, onClose, onCreate }) => {
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', password: '', role: 'admin' });
  const [customRole, setCustomRole] = useState(false);
  const [roleInput, setRoleInput] = useState('admin');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [perms, setPerms] = useState<Record<string, boolean>>(PRESET_PERMS.admin);
  const [showPerms, setShowPerms] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const groups = availablePermissions.reduce<Record<string, AvailablePermission[]>>((acc, p) => {
    if (!acc[p.group]) acc[p.group] = [];
    acc[p.group].push(p);
    return acc;
  }, {});

  // When role changes, load preset permissions if one exists
  const applyRole = (role: string) => {
    const clean = role.toLowerCase().replace(/\s+/g, '_');
    setRoleInput(clean);
    setForm(prev => ({ ...prev, role: clean }));
    if (PRESET_PERMS[clean]) setPerms(PRESET_PERMS[clean]);
    setShowSuggestions(false);
  };

  const toggleAllInGroup = (items: AvailablePermission[], on: boolean) => {
    setPerms(prev => {
      const next = { ...prev };
      items.forEach(p => { next[p.key] = on; });
      return next;
    });
  };

  const handleSubmit = async () => {
    if (!form.firstName || !form.lastName || !form.email || !form.password || !roleInput.trim()) {
      setError('All fields are required');
      return;
    }
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }
    if (roleInput.trim() === 'super_admin') {
      setError('Cannot create super_admin accounts from this panel');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onCreate({ ...form, role: roleInput.trim(), permissions: perms });
      onClose();
    } catch (e: any) {
      setError(e?.response?.data?.message || e?.message || 'Failed to create admin user');
    } finally {
      setSaving(false);
    }
  };

  const grantedCount = Object.values(perms).filter(Boolean).length;

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b flex-shrink-0">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Create Admin User</h2>
            <p className="text-sm text-gray-500 mt-0.5">Super admins can assign any role with custom permissions</p>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-gray-100">
            <FiX className="h-5 w-5 text-gray-500" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto px-6 py-5 flex-1 space-y-4">

          {/* Name row */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">First Name *</label>
              <input type="text" value={form.firstName}
                onChange={e => setForm(p => ({ ...p, firstName: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                placeholder="First name" />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">Last Name *</label>
              <input type="text" value={form.lastName}
                onChange={e => setForm(p => ({ ...p, lastName: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                placeholder="Last name" />
            </div>
          </div>

          {/* Email */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Email *</label>
            <input type="email" value={form.email}
              onChange={e => setForm(p => ({ ...p, email: e.target.value }))}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              placeholder="admin@example.com" />
          </div>

          {/* Password */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Password *</label>
            <input type="password" value={form.password}
              onChange={e => setForm(p => ({ ...p, password: e.target.value }))}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              placeholder="Min. 8 characters" />
          </div>

          {/* Role — free text with suggestions */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Role *</label>
            <div className="relative">
              <input
                type="text"
                value={roleInput}
                onChange={e => {
                  const v = e.target.value.toLowerCase().replace(/\s+/g, '_');
                  setRoleInput(v);
                  setForm(p => ({ ...p, role: v }));
                  setShowSuggestions(true);
                  if (PRESET_PERMS[v]) setPerms(PRESET_PERMS[v]);
                }}
                onFocus={() => setShowSuggestions(true)}
                onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                placeholder="e.g. admin, moderator, finance_manager…"
              />
              {showSuggestions && (
                <div className="absolute z-10 mt-1 w-full bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden">
                  <div className="px-3 py-2 text-xs font-semibold text-gray-400 uppercase tracking-wide border-b">
                    Preset roles — click to apply permissions
                  </div>
                  {ROLE_SUGGESTIONS.filter(r => r.includes(roleInput.toLowerCase()) || roleInput === '').map(r => (
                    <button key={r} onMouseDown={() => applyRole(r)}
                      className="w-full text-left px-4 py-2.5 text-sm hover:bg-blue-50 flex items-center justify-between group">
                      <span className="font-medium text-gray-800 capitalize">{r}</span>
                      {PRESET_PERMS[r] && (
                        <span className="text-xs text-gray-400 group-hover:text-blue-500">
                          {Object.values(PRESET_PERMS[r]).filter(Boolean).length} permissions
                        </span>
                      )}
                    </button>
                  ))}
                  {roleInput && !ROLE_SUGGESTIONS.includes(roleInput) && (
                    <div className="px-4 py-2.5 text-sm text-gray-500 italic border-t">
                      Custom role: <strong className="text-gray-700">"{roleInput}"</strong> — set permissions below
                    </div>
                  )}
                </div>
              )}
            </div>
            <p className="text-xs text-gray-400 mt-1">
              Type any name for a custom role (e.g. <code className="bg-gray-100 px-1 rounded">finance_manager</code>,{' '}
              <code className="bg-gray-100 px-1 rounded">content_editor</code>). Cannot be <code className="bg-gray-100 px-1 rounded">super_admin</code>.
            </p>
          </div>

          {/* Permissions panel — always visible, toggleable */}
          <div className="border border-gray-200 rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowPerms(v => !v)}
              className="w-full flex items-center justify-between px-4 py-3 bg-gray-50 hover:bg-gray-100 transition-colors text-left"
            >
              <div className="flex items-center gap-2">
                <FiLock className="w-4 h-4 text-gray-500" />
                <span className="text-sm font-semibold text-gray-700">Permissions</span>
                <span className="text-xs bg-blue-100 text-blue-700 font-semibold px-2 py-0.5 rounded-full">
                  {grantedCount} / {availablePermissions.length} granted
                </span>
              </div>
              <span className="text-xs text-gray-400">{showPerms ? '▲ Hide' : '▼ Edit'}</span>
            </button>

            {showPerms && (
              <div className="p-4 space-y-5">
                {Object.entries(groups).map(([group, items]) => {
                  const allOn  = items.every(p => !!perms[p.key]);
                  const anyOn  = items.some(p => !!perms[p.key]);
                  return (
                    <div key={group}>
                      <div className="flex items-center justify-between mb-2">
                        <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider">{group}</h4>
                        <div className="flex gap-2">
                          <button type="button" onClick={() => toggleAllInGroup(items, true)}
                            className="text-xs text-blue-600 hover:underline">All</button>
                          <span className="text-gray-300">|</span>
                          <button type="button" onClick={() => toggleAllInGroup(items, false)}
                            className="text-xs text-gray-500 hover:underline">None</button>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {items.map(perm => (
                          <label key={perm.key}
                            className="flex items-center gap-2.5 p-2 rounded-lg hover:bg-gray-50 cursor-pointer">
                            <input type="checkbox"
                              checked={!!perms[perm.key]}
                              onChange={e => setPerms(prev => ({ ...prev, [perm.key]: e.target.checked }))}
                              className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 flex-shrink-0"
                            />
                            <span className="text-sm text-gray-700">{perm.label}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{error}</div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t flex items-center justify-between flex-shrink-0 bg-gray-50 rounded-b-2xl">
          <div className="text-xs text-gray-400">
            Role: <strong className="text-gray-600">{roleInput || '—'}</strong>
            {' · '}{grantedCount} permission{grantedCount !== 1 ? 's' : ''} granted
          </div>
          <div className="flex gap-3">
            <button onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50">
              Cancel
            </button>
            <button onClick={handleSubmit} disabled={saving}
              className="px-5 py-2 text-sm font-bold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 flex items-center gap-2">
              {saving && <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent" />}
              {saving ? 'Creating…' : 'Create Admin'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ─── Confirm modal ────────────────────────────────────────────────────────────

interface ConfirmModalProps {
  title: string;
  message: React.ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}

const ConfirmModal: React.FC<ConfirmModalProps> = ({
  title, message, confirmLabel = 'Confirm', danger = false, onConfirm, onClose
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handle = async () => {
    setLoading(true);
    setError('');
    try {
      await onConfirm();
      onClose();
    } catch (e: any) {
      setError(e?.response?.data?.message || 'Operation failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6 space-y-4">
        <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
        <div className="text-sm text-gray-600">{message}</div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end space-x-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200"
          >
            Cancel
          </button>
          <button
            onClick={handle}
            disabled={loading}
            className={`px-4 py-2 text-sm font-medium text-white rounded-lg disabled:opacity-50 ${
              danger ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            {loading ? 'Please wait…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

// ─── Main AdminUsers page ─────────────────────────────────────────────────────

const AdminUsers: React.FC = () => {
  const { admin: currentAdmin } = useAdminAuth();
  const isSuperAdmin = currentAdmin?.role === 'super_admin';

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [availablePerms, setAvailablePerms] = useState<AvailablePermission[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Modal state
  const [createModal, setCreateModal] = useState(false);
  const [permModal, setPermModal] = useState<AdminUser | null>(null);
  const [deleteModal, setDeleteModal] = useState<AdminUser | null>(null);
  const [toggleModal, setToggleModal] = useState<AdminUser | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [usersData, permsData] = await Promise.all([
        settingsService.getAdminUsers(),
        settingsService.getAvailablePermissions()
      ]);
      setUsers(usersData);
      setAvailablePerms(permsData);
    } catch (e: any) {
      setErrorMsg('Failed to load admin users');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const showSuccess = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(''), 4000);
  };

  const handleCreate = async (data: {
    email: string; password: string; firstName: string; lastName: string;
    role: string; permissions: Record<string, boolean>;
  }) => {
    await settingsService.createAdminUser(data);
    showSuccess('Admin user created successfully');
    await fetchData();
  };

  const handleToggleActive = async (user: AdminUser) => {
    await settingsService.updateAdminUser(String(user.id), { is_active: !user.is_active });
    showSuccess(`Admin ${user.is_active ? 'deactivated' : 'activated'} successfully`);
    await fetchData();
  };

  const handleDelete = async (user: AdminUser) => {
    await settingsService.deleteAdminUser(String(user.id));
    showSuccess('Admin user deactivated');
    await fetchData();
  };

  const handleSavePermissions = async (adminId: string, permissions: Record<string, boolean>) => {
    await settingsService.updateAdminPermissions(adminId, permissions);
    showSuccess('Permissions updated successfully');
    await fetchData();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-gray-900">Admin Users</h2>
          <p className="text-sm text-gray-500">{users.length} admin account{users.length !== 1 ? 's' : ''}</p>
        </div>
        {isSuperAdmin && (
          <button
            onClick={() => setCreateModal(true)}
            className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
          >
            <FiPlus className="h-4 w-4 mr-2" />
            Add Admin
          </button>
        )}
      </div>

      {!isSuperAdmin && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-800">
          You have read-only access to this section. Only super admins can create or modify admin accounts.
        </div>
      )}

      {successMsg && (
        <div className="p-3 bg-green-50 border border-green-200 rounded-lg text-sm text-green-700 flex items-center space-x-2">
          <FiCheck className="h-4 w-4" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{errorMsg}</div>
      )}

      {/* Table */}
      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Name</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Email</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Role</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Last Login</th>
                {isSuperAdmin && (
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                )}
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {users.length === 0 ? (
                <tr>
                  <td colSpan={isSuperAdmin ? 6 : 5} className="px-6 py-10 text-center text-sm text-gray-500">
                    No admin users found
                  </td>
                </tr>
              ) : (
                users.map(user => {
                  const isSelf = currentAdmin?.id === String(user.id);
                  return (
                    <tr key={String(user.id)} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="font-medium text-gray-900">
                          {user.first_name} {user.last_name}
                          {isSelf && (
                            <span className="ml-2 text-xs text-gray-400">(you)</span>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">{user.email}</td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <RoleBadge role={user.role} />
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <Badge active={user.is_active} />
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {user.last_login
                          ? new Date(user.last_login).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
                          : '—'}
                      </td>
                      {isSuperAdmin && (
                        <td className="px-6 py-4 whitespace-nowrap text-right">
                          <div className="flex items-center justify-end space-x-2">
                            {/* Toggle active */}
                            {!isSelf && (
                              <button
                                onClick={() => setToggleModal(user)}
                                title={user.is_active ? 'Deactivate' : 'Activate'}
                                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500 hover:text-blue-600"
                              >
                                <span className={`text-xs font-medium px-1.5 py-0.5 rounded ${user.is_active ? 'text-green-600' : 'text-gray-400'}`}>
                                  {user.is_active ? 'ON' : 'OFF'}
                                </span>
                              </button>
                            )}
                            {/* Edit permissions */}
                            <button
                              onClick={() => setPermModal(user)}
                              title="Edit permissions"
                              className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500 hover:text-blue-600"
                            >
                              <FiLock className="h-4 w-4" />
                            </button>
                            {/* Delete */}
                            {!isSelf && user.role !== 'super_admin' && (
                              <button
                                onClick={() => setDeleteModal(user)}
                                title="Deactivate user"
                                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500 hover:text-red-600"
                              >
                                <FiTrash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modals */}
      {createModal && (
        <CreateAdminModal
          availablePermissions={availablePerms}
          onClose={() => setCreateModal(false)}
          onCreate={handleCreate}
        />
      )}

      {permModal && (
        <PermissionModal
          admin={permModal}
          availablePermissions={availablePerms}
          onClose={() => setPermModal(null)}
          onSave={handleSavePermissions}
        />
      )}

      {toggleModal && (
        <ConfirmModal
          title={toggleModal.is_active ? 'Deactivate Admin' : 'Activate Admin'}
          message={
            <>
              {toggleModal.is_active ? 'Deactivate' : 'Activate'} admin{' '}
              <strong>{toggleModal.first_name} {toggleModal.last_name}</strong>?
              {toggleModal.is_active && ' They will no longer be able to log in.'}
            </>
          }
          confirmLabel={toggleModal.is_active ? 'Deactivate' : 'Activate'}
          danger={toggleModal.is_active}
          onConfirm={() => handleToggleActive(toggleModal)}
          onClose={() => setToggleModal(null)}
        />
      )}

      {deleteModal && (
        <ConfirmModal
          title="Deactivate Admin User"
          message={
            <>
              Deactivate <strong>{deleteModal.first_name} {deleteModal.last_name}</strong>?
              They will no longer be able to access the admin panel.
            </>
          }
          confirmLabel="Deactivate"
          danger
          onConfirm={() => handleDelete(deleteModal)}
          onClose={() => setDeleteModal(null)}
        />
      )}
    </div>
  );
};

export default AdminUsers;
