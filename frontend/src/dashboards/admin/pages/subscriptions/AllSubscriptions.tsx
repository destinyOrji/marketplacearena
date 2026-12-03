import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { authService } from '../../services/authService';
import axios from 'axios';
import { toast } from 'react-toastify';

const API = process.env.REACT_APP_API_URL || 'https://healthmarketarena.com/api';
const headers = () => ({ headers: { Authorization: `Bearer ${authService.getAccessToken()}` } });

const fmt = (n: number) => `₦${(n || 0).toLocaleString()}`;
const fmtDate = (d: string) => d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

const STATUS_COLOR: Record<string, string> = {
  active:    'bg-green-100 text-green-800',
  expired:   'bg-gray-100 text-gray-700',
  cancelled: 'bg-red-100 text-red-700',
  pending:   'bg-amber-100 text-amber-700',
};

const ROLE_COLOR: Record<string, string> = {
  professional: 'bg-blue-100 text-blue-700',
  hospital:     'bg-green-100 text-green-700',
  ambulance:    'bg-red-100 text-red-700',
  'gym-physio': 'bg-purple-100 text-purple-700',
  client:       'bg-amber-100 text-amber-700',
  patient:      'bg-amber-100 text-amber-700',
};

interface Sub {
  id: string;
  user: { id: string; name: string; email: string; role: string };
  planName: string;
  providerType: string;
  amount: number;
  currency: string;
  status: string;
  paymentStatus: string;
  startDate: string;
  endDate: string;
  daysLeft: number;
  autoRenew: boolean;
  cancelReason: string;
  createdAt: string;
}

interface Stats { active: number; expired: number; cancelled: number; totalRevenue: number; }

const AllSubscriptions: React.FC = () => {
  const navigate = useNavigate();

  const [subs,       setSubs]       = useState<Sub[]>([]);
  const [stats,      setStats]      = useState<Stats>({ active: 0, expired: 0, cancelled: 0, totalRevenue: 0 });
  const [loading,    setLoading]    = useState(true);
  const [search,     setSearch]     = useState('');
  const [status,     setStatus]     = useState('');
  const [role,       setRole]       = useState('');
  const [page,       setPage]       = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total,      setTotal]      = useState(0);

  // Modals
  const [cancelModal, setCancelModal] = useState<{ show: boolean; sub: Sub | null; reason: string }>({ show: false, sub: null, reason: '' });
  const [extendModal, setExtendModal] = useState<{ show: boolean; sub: Sub | null; days: string }>({ show: false, sub: null, days: '30' });
  const [actionLoading, setActionLoading] = useState(false);

  const fetchSubs = useCallback(async (p = page) => {
    setLoading(true);
    try {
      const params: any = { page: p, page_size: 20 };
      if (status) params.status = status;
      if (role)   params.role   = role;
      if (search) params.search = search;

      const res = await axios.get(`${API}/admin/subscriptions`, { ...headers(), params });
      const d   = res.data;
      setSubs(d.data || []);
      setStats(d.stats || { active: 0, expired: 0, cancelled: 0, totalRevenue: 0 });
      setTotalPages(d.pagination?.total_pages || 1);
      setTotal(d.pagination?.total || 0);
    } catch {
      toast.error('Failed to load subscriptions');
    } finally {
      setLoading(false);
    }
  }, [page, status, role, search]);

  useEffect(() => { fetchSubs(1); setPage(1); }, [status, role]);
  useEffect(() => { fetchSubs(page); }, [page]);

  const handleSearch = (e: React.FormEvent) => { e.preventDefault(); setPage(1); fetchSubs(1); };

  const handleCancel = async () => {
    if (!cancelModal.sub) return;
    setActionLoading(true);
    try {
      await axios.post(`${API}/admin/subscriptions/${cancelModal.sub.id}/cancel`, { reason: cancelModal.reason }, headers());
      toast.success('Subscription cancelled');
      setCancelModal({ show: false, sub: null, reason: '' });
      fetchSubs(page);
    } catch { toast.error('Failed to cancel'); }
    finally { setActionLoading(false); }
  };

  const handleExtend = async () => {
    if (!extendModal.sub || !extendModal.days) return;
    setActionLoading(true);
    try {
      await axios.post(`${API}/admin/subscriptions/${extendModal.sub.id}/extend`, { days: parseInt(extendModal.days) }, headers());
      toast.success(`Extended by ${extendModal.days} days`);
      setExtendModal({ show: false, sub: null, days: '30' });
      fetchSubs(page);
    } catch { toast.error('Failed to extend'); }
    finally { setActionLoading(false); }
  };

  const getDetailPath = (sub: Sub) => {
    const r = sub.user?.role || sub.providerType;
    if (r === 'professional') return `/admin/professionals/${sub.user?.id}`;
    if (r === 'hospital')     return `/admin/hospitals/${sub.user?.id}`;
    if (r === 'ambulance')    return `/admin/ambulances/${sub.user?.id}`;
    if (r === 'gym-physio')   return `/admin/gym-physio/${sub.user?.id}`;
    return `/admin/patients/${sub.user?.id}`;
  };

  return (
    <div className="space-y-6">

      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">All Subscriptions</h1>
        <p className="text-sm text-gray-500 mt-0.5">Manage every subscription across all user types</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Active',         value: stats.active,                       color: 'bg-green-600' },
          { label: 'Expired',        value: stats.expired,                      color: 'bg-gray-500' },
          { label: 'Cancelled',      value: stats.cancelled,                    color: 'bg-red-500' },
          { label: 'Total Revenue',  value: fmt(stats.totalRevenue),            color: 'bg-blue-600' },
        ].map(s => (
          <div key={s.label} className={`${s.color} text-white rounded-xl p-5`}>
            <p className="text-xs font-medium opacity-80">{s.label}</p>
            <p className="text-2xl font-bold mt-1">{s.value}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-gray-200 p-4">
        <form onSubmit={handleSearch} className="flex flex-wrap gap-3 items-center">
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search name, email or plan..."
            className="flex-1 min-w-[200px] px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <select value={status} onChange={e => setStatus(e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="expired">Expired</option>
            <option value="cancelled">Cancelled</option>
            <option value="pending">Pending</option>
          </select>
          <select value={role} onChange={e => setRole(e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
            <option value="">All Roles</option>
            <option value="client">Patient</option>
            <option value="professional">Professional</option>
            <option value="hospital">Hospital</option>
            <option value="ambulance">Ambulance</option>
            <option value="gym-physio">Gym & Physio</option>
          </select>
          <button type="submit"
            className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700">
            Search
          </button>
        </form>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="px-5 py-3 border-b border-gray-100 flex items-center justify-between">
          <p className="text-sm text-gray-500">{total} subscriptions</p>
        </div>

        {loading ? (
          <div className="flex justify-center items-center h-48">
            <div className="animate-spin rounded-full h-10 w-10 border-4 border-blue-600 border-t-transparent" />
          </div>
        ) : subs.length === 0 ? (
          <div className="text-center py-16 text-gray-400">
            <p className="text-4xl mb-3">📋</p>
            <p className="font-medium">No subscriptions found</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-100">
              <thead className="bg-gray-50">
                <tr>
                  {['User','Role','Plan','Amount','Status','Start','Expires','Days Left','Actions'].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {subs.map(s => (
                  <tr key={s.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <button onClick={() => navigate(getDetailPath(s))}
                        className="text-left hover:underline">
                        <p className="text-sm font-semibold text-blue-600">{s.user.name || '—'}</p>
                        <p className="text-xs text-gray-400">{s.user.email}</p>
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold capitalize ${ROLE_COLOR[s.user.role] || 'bg-gray-100 text-gray-700'}`}>
                        {s.user.role === 'client' ? 'Patient' : s.user.role}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-sm font-medium text-gray-900">{s.planName}</p>
                    </td>
                    <td className="px-4 py-3 text-sm font-semibold text-gray-900 whitespace-nowrap">
                      {s.amount === 0 ? (
                        <span className="text-green-600 font-semibold">FREE</span>
                      ) : (
                        fmt(s.amount)
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${STATUS_COLOR[s.status] || 'bg-gray-100 text-gray-700'}`}>
                        {s.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-600 whitespace-nowrap">{fmtDate(s.startDate)}</td>
                    <td className="px-4 py-3 text-sm text-gray-600 whitespace-nowrap">{fmtDate(s.endDate)}</td>
                    <td className="px-4 py-3">
                      {s.status === 'active' ? (
                        <span className={`text-sm font-semibold ${s.daysLeft <= 5 ? 'text-red-600' : s.daysLeft <= 14 ? 'text-amber-600' : 'text-green-600'}`}>
                          {s.daysLeft}d
                        </span>
                      ) : (
                        <span className="text-sm text-gray-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => setExtendModal({ show: true, sub: s, days: '30' })}
                          className="px-2.5 py-1 bg-blue-50 text-blue-700 text-xs font-semibold rounded-lg hover:bg-blue-100 transition-colors"
                          title="Extend subscription">
                          +Extend
                        </button>
                        {s.status === 'active' && (
                          <button
                            onClick={() => setCancelModal({ show: true, sub: s, reason: '' })}
                            className="px-2.5 py-1 bg-red-50 text-red-600 text-xs font-semibold rounded-lg hover:bg-red-100 transition-colors"
                            title="Cancel subscription">
                            Cancel
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="px-5 py-4 border-t border-gray-100 flex items-center justify-between">
            <p className="text-sm text-gray-500">Page {page} of {totalPages}</p>
            <div className="flex gap-2">
              <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1}
                className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-40">
                Prev
              </button>
              <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page >= totalPages}
                className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-40">
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Cancel Modal */}
      {cancelModal.show && cancelModal.sub && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-6">
            <h3 className="text-lg font-bold text-gray-900 mb-1">Cancel Subscription</h3>
            <p className="text-sm text-gray-500 mb-1">
              <strong>{cancelModal.sub.user.name}</strong> — {cancelModal.sub.planName}
            </p>
            <p className="text-xs text-gray-400 mb-4">This will immediately deactivate the subscription.</p>
            <textarea
              rows={3}
              value={cancelModal.reason}
              onChange={e => setCancelModal(m => ({ ...m, reason: e.target.value }))}
              placeholder="Reason for cancellation (optional)"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 mb-4 resize-none"
            />
            <div className="flex gap-3">
              <button onClick={() => setCancelModal({ show: false, sub: null, reason: '' })}
                className="flex-1 px-4 py-2.5 border border-gray-300 text-gray-700 rounded-xl hover:bg-gray-50 text-sm font-medium">
                Keep Active
              </button>
              <button onClick={handleCancel} disabled={actionLoading}
                className="flex-1 px-4 py-2.5 bg-red-600 text-white rounded-xl hover:bg-red-700 disabled:opacity-50 text-sm font-semibold">
                {actionLoading ? 'Cancelling…' : 'Cancel Subscription'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Extend Modal */}
      {extendModal.show && extendModal.sub && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-6">
            <h3 className="text-lg font-bold text-gray-900 mb-1">Extend Subscription</h3>
            <p className="text-sm text-gray-500 mb-4">
              <strong>{extendModal.sub.user.name}</strong> — {extendModal.sub.planName}
              <br />
              <span className="text-xs text-gray-400">
                Currently expires: {fmtDate(extendModal.sub.endDate)}
              </span>
            </p>
            <label className="block text-sm font-medium text-gray-700 mb-1">Days to extend</label>
            <div className="flex gap-2 mb-4">
              {['7','14','30','60','90'].map(d => (
                <button key={d} type="button"
                  onClick={() => setExtendModal(m => ({ ...m, days: d }))}
                  className={`flex-1 py-2 text-sm font-semibold rounded-lg border transition-colors ${
                    extendModal.days === d
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'border-gray-300 text-gray-700 hover:bg-gray-50'
                  }`}>
                  {d}d
                </button>
              ))}
            </div>
            <input
              type="number"
              min="1"
              value={extendModal.days}
              onChange={e => setExtendModal(m => ({ ...m, days: e.target.value }))}
              placeholder="Custom days"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 mb-4"
            />
            <div className="flex gap-3">
              <button onClick={() => setExtendModal({ show: false, sub: null, days: '30' })}
                className="flex-1 px-4 py-2.5 border border-gray-300 text-gray-700 rounded-xl hover:bg-gray-50 text-sm font-medium">
                Cancel
              </button>
              <button onClick={handleExtend} disabled={actionLoading || !extendModal.days}
                className="flex-1 px-4 py-2.5 bg-blue-600 text-white rounded-xl hover:bg-blue-700 disabled:opacity-50 text-sm font-semibold">
                {actionLoading ? 'Extending…' : `Extend ${extendModal.days} Days`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AllSubscriptions;
