import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiCheckCircle, FiXCircle, FiEye, FiToggleLeft, FiToggleRight } from 'react-icons/fi';
import { authService } from '../services/authService';
import axios from 'axios';

const API = process.env.REACT_APP_API_URL || 'https://healthmarketarena.com/api';
const BASE = API.replace('/api', '');

const h = () => ({ headers: { Authorization: `Bearer ${authService.getAccessToken()}` } });

const STATUS_BADGE: Record<string, string> = {
  active:   'bg-green-100 text-green-800',
  inactive: 'bg-gray-100 text-gray-700',
  pending:  'bg-amber-100 text-amber-800',
};

const STATUS_TABS = [
  { key: '',         label: 'All' },
  { key: 'pending',  label: 'Pending' },
  { key: 'active',   label: 'Active' },
  { key: 'inactive', label: 'Inactive' },
];

interface Service {
  id: string; title: string; description: string; category: string;
  price: number; duration: number; status: string; approvalNote?: string;
  images: string[]; rating: number; reviewCount: number; bookingCount: number;
  professional: { id: string; name: string; email: string; type?: string } | null;
  createdAt: string;
}

const AllServices: React.FC = () => {
  const navigate = useNavigate();
  const [services,      setServices]      = useState<Service[]>([]);
  const [loading,       setLoading]       = useState(true);
  const [page,          setPage]          = useState(1);
  const [totalPages,    setTotalPages]    = useState(1);
  const [total,         setTotal]         = useState(0);
  const [pendingCount,  setPendingCount]  = useState(0);
  const [searchQuery,   setSearchQuery]   = useState('');
  const [statusFilter,  setStatusFilter]  = useState('');   // default ALL
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [rejectModal,   setRejectModal]   = useState<{ show: boolean; id: string; reason: string }>({ show: false, id: '', reason: '' });

  const fetchServices = useCallback(async (p = page) => {
    setLoading(true);
    try {
      const params: any = { page: p, page_size: 20 };
      if (searchQuery)  params.search = searchQuery;
      if (statusFilter) params.status = statusFilter;

      const res = await axios.get(`${API}/admin/services`, { ...h(), params });
      setServices(res.data?.data || []);
      setTotal(res.data?.pagination?.total || 0);
      setTotalPages(res.data?.pagination?.total_pages || 1);
      setPendingCount(res.data?.pendingCount || 0);
    } catch { setServices([]); }
    finally { setLoading(false); }
  }, [page, searchQuery, statusFilter]);

  useEffect(() => { fetchServices(1); setPage(1); }, [statusFilter, searchQuery]);
  useEffect(() => { fetchServices(page); }, [page]);

  const handleApprove = async (id: string) => {
    setActionLoading(id + 'a');
    try {
      await axios.post(`${API}/admin/services/${id}/approve`, {}, h());
      setServices(prev => prev.map(s => s.id === id ? { ...s, status: 'active' } : s));
      setPendingCount(c => Math.max(0, c - 1));
    } catch { alert('Failed to approve service.'); }
    finally { setActionLoading(null); }
  };

  const handleRejectConfirm = async () => {
    setActionLoading(rejectModal.id + 'r');
    try {
      await axios.post(`${API}/admin/services/${rejectModal.id}/reject`, { reason: rejectModal.reason || 'Does not meet platform standards' }, h());
      setServices(prev => prev.map(s => s.id === rejectModal.id ? { ...s, status: 'inactive', approvalNote: rejectModal.reason } : s));
      setPendingCount(c => Math.max(0, c - 1));
      setRejectModal({ show: false, id: '', reason: '' });
    } catch { alert('Failed to reject service.'); }
    finally { setActionLoading(null); }
  };

  const handleToggle = async (id: string, currentStatus: string) => {
    const makeActive = currentStatus !== 'active';
    setActionLoading(id + 't');
    try {
      const svc = services.find(s => s.id === id);
      if (svc?.professional?.id) {
        await axios.patch(`${API}/admin/professionals/${svc.professional.id}/services/${id}`, { is_active: makeActive }, h());
      }
      setServices(prev => prev.map(s => s.id === id ? { ...s, status: makeActive ? 'active' : 'inactive' } : s));
    } catch { alert('Failed to toggle status.'); }
    finally { setActionLoading(null); }
  };

  const getImgUrl = (path: string) => {
    if (!path) return '';
    if (path.startsWith('http')) return path;
    return `${BASE}${path.startsWith('/') ? '' : '/'}${path}`;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">All Services</h1>
          <p className="text-sm text-gray-500 mt-0.5">{total} total services</p>
        </div>
        {pendingCount > 0 && (
          <div className="inline-flex items-center gap-2 px-4 py-2 bg-amber-50 border border-amber-200 rounded-xl">
            <div className="w-2 h-2 bg-amber-500 rounded-full animate-pulse" />
            <span className="text-sm font-semibold text-amber-800">{pendingCount} pending review</span>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-gray-200">
        {/* Status tabs */}
        <div className="border-b border-gray-200 flex overflow-x-auto">
          {STATUS_TABS.map(tab => (
            <button key={tab.key} onClick={() => setStatusFilter(tab.key)}
              className={`px-5 py-3 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
                statusFilter === tab.key
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}>
              {tab.label}
              {tab.key === 'pending' && pendingCount > 0 && (
                <span className="ml-2 inline-flex items-center justify-center w-5 h-5 text-xs font-bold bg-amber-500 text-white rounded-full">
                  {pendingCount}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Search */}
        <div className="p-4">
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search by service title or provider name..."
            className="w-full max-w-md px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        {loading ? (
          <div className="flex justify-center items-center h-48">
            <div className="animate-spin rounded-full h-10 w-10 border-4 border-blue-600 border-t-transparent" />
          </div>
        ) : services.length === 0 ? (
          <div className="text-center py-16 text-gray-400">
            <p className="text-4xl mb-3">🏥</p>
            <p className="font-medium">No services found</p>
            <p className="text-sm mt-1">
              {statusFilter === 'pending' ? 'No services waiting for review' : 'Try changing the filter'}
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-100">
                <thead className="bg-gray-50">
                  <tr>
                    {['Service', 'Provider', 'Price', 'Duration', 'Status', 'Submitted', 'Actions'].map(col => (
                      <th key={col} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase whitespace-nowrap">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {services.map(s => {
                    const busy = actionLoading?.startsWith(s.id);
                    const imgUrl = s.images?.[0] ? getImgUrl(s.images[0]) : null;
                    return (
                      <tr key={s.id} className="hover:bg-gray-50">
                        {/* Service */}
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            {imgUrl ? (
                              <img src={imgUrl} alt={s.title}
                                className="w-10 h-10 rounded-lg object-cover flex-shrink-0 border border-gray-100"
                                onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />
                            ) : (
                              <div className="w-10 h-10 rounded-lg bg-blue-50 flex items-center justify-center flex-shrink-0 text-lg">🏥</div>
                            )}
                            <div>
                              <p className="text-sm font-semibold text-gray-900">{s.title}</p>
                              <p className="text-xs text-gray-400 capitalize">{s.category}</p>
                            </div>
                          </div>
                        </td>
                        {/* Provider */}
                        <td className="px-4 py-3">
                          {s.professional ? (
                            <button
                              onClick={() => navigate(s.professional?.type === 'gym-physio'
                                ? `/admin/gym-physio/${s.professional.id}`
                                : `/admin/professionals/${s.professional.id}`
                              )}
                              className="text-left group"
                            >
                              <p className="text-sm font-medium text-blue-600 group-hover:underline flex items-center gap-1">
                                {s.professional.name} <FiEye className="h-3 w-3" />
                              </p>
                              <p className="text-xs text-gray-400">{s.professional.email}</p>
                            </button>
                          ) : <span className="text-gray-400 text-sm">—</span>}
                        </td>
                        {/* Price */}
                        <td className="px-4 py-3 text-sm font-semibold text-gray-900 whitespace-nowrap">
                          ₦{s.price.toLocaleString()}
                        </td>
                        {/* Duration */}
                        <td className="px-4 py-3 text-sm text-gray-600 whitespace-nowrap">
                          {s.duration} min
                        </td>
                        {/* Status */}
                        <td className="px-4 py-3">
                          <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${STATUS_BADGE[s.status] || STATUS_BADGE.inactive}`}>
                            {s.status}
                          </span>
                          {s.approvalNote && s.status === 'inactive' && (
                            <p className="text-xs text-red-500 mt-1 max-w-[140px] truncate" title={s.approvalNote}>
                              {s.approvalNote}
                            </p>
                          )}
                        </td>
                        {/* Date */}
                        <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">
                          {new Date(s.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                        </td>
                        {/* Actions */}
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5">
                            {s.status === 'pending' && (
                              <>
                                <button onClick={() => handleApprove(s.id)} disabled={!!busy}
                                  className="flex items-center gap-1 px-2.5 py-1.5 bg-green-600 text-white text-xs font-semibold rounded-lg hover:bg-green-700 disabled:opacity-50 transition-colors">
                                  <FiCheckCircle className="h-3.5 w-3.5" />
                                  {actionLoading === s.id + 'a' ? '…' : 'Approve'}
                                </button>
                                <button onClick={() => setRejectModal({ show: true, id: s.id, reason: '' })} disabled={!!busy}
                                  className="flex items-center gap-1 px-2.5 py-1.5 bg-red-600 text-white text-xs font-semibold rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors">
                                  <FiXCircle className="h-3.5 w-3.5" />
                                  Reject
                                </button>
                              </>
                            )}
                            {(s.status === 'active' || s.status === 'inactive') && (
                              <button onClick={() => handleToggle(s.id, s.status)} disabled={!!busy}
                                className={`flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg disabled:opacity-50 transition-colors ${
                                  s.status === 'active'
                                    ? 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                                    : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
                                }`}>
                                {s.status === 'active' ? <FiToggleRight className="h-3.5 w-3.5" /> : <FiToggleLeft className="h-3.5 w-3.5" />}
                                {actionLoading === s.id + 't' ? '…' : s.status === 'active' ? 'Deactivate' : 'Activate'}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="px-5 py-4 border-t border-gray-100 flex items-center justify-between">
                <p className="text-sm text-gray-500">Page {page} of {totalPages}</p>
                <div className="flex gap-2">
                  <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1}
                    className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-40">Prev</button>
                  <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page >= totalPages}
                    className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-40">Next</button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Reject Modal */}
      {rejectModal.show && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-6">
            <h3 className="text-lg font-bold text-gray-900 mb-1">Reject Service</h3>
            <p className="text-sm text-gray-500 mb-4">Provide a reason so the provider can address the issue.</p>
            <textarea rows={3} value={rejectModal.reason}
              onChange={e => setRejectModal(m => ({ ...m, reason: e.target.value }))}
              placeholder="e.g. Service description is insufficient"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 mb-4 resize-none"
            />
            <div className="flex gap-3">
              <button onClick={() => setRejectModal({ show: false, id: '', reason: '' })}
                className="flex-1 px-4 py-2.5 border border-gray-300 text-gray-700 rounded-xl hover:bg-gray-50 text-sm font-medium">Cancel</button>
              <button onClick={handleRejectConfirm} disabled={!!actionLoading}
                className="flex-1 px-4 py-2.5 bg-red-600 text-white rounded-xl hover:bg-red-700 disabled:opacity-50 text-sm font-semibold">
                {actionLoading ? 'Rejecting…' : 'Confirm Reject'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AllServices;
