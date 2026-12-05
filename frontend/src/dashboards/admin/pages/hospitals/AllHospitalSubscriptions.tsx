import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { authService } from '../../services/authService';
import axios from 'axios';

const API = process.env.REACT_APP_API_URL || 'https://healthmarketarena.com/api';
const h = () => ({ headers: { Authorization: `Bearer ${authService.getAccessToken()}` } });
const fmtDate = (d: string) => d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
const fmtAmt  = (n: number) => n === 0 ? 'FREE' : `₦${(n||0).toLocaleString()}`;

const STATUS_COLOR: Record<string, string> = {
  active:    'bg-green-100 text-green-800',
  expired:   'bg-red-100 text-red-700',
  cancelled: 'bg-gray-100 text-gray-600',
  pending:   'bg-amber-100 text-amber-700',
};

const AllHospitalSubscriptions: React.FC = () => {
  const navigate = useNavigate();
  const [rows,       setRows]       = useState<any[]>([]);
  const [loading,    setLoading]    = useState(true);
  const [page,       setPage]       = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total,      setTotal]      = useState(0);
  const [status,     setStatus]     = useState('');
  const [search,     setSearch]     = useState('');

  const fetchAll = useCallback(async (p = page) => {
    setLoading(true);
    try {
      const params: any = { role: 'hospital', page: p, page_size: 20 };
      if (status) params.status = status;
      if (search) params.search = search;
      const res = await axios.get(`${API}/admin/subscriptions`, { ...h(), params });
      setRows(res.data?.data || []);
      setTotalPages(res.data?.pagination?.total_pages || 1);
      setTotal(res.data?.pagination?.total || 0);
    } catch { setRows([]); }
    finally { setLoading(false); }
  }, [page, status, search]);

  useEffect(() => { fetchAll(1); setPage(1); }, [status, search]);
  useEffect(() => { fetchAll(page); }, [page]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Hospital Subscriptions</h1>
        <p className="text-sm text-gray-500 mt-0.5">{total} total</p>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-4 flex gap-3 flex-wrap">
        <input type="text" value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Search hospital name..." className="flex-1 min-w-[200px] px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
        <select value={status} onChange={e => setStatus(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
          <option value="">All Statuses</option>
          <option value="active">Active</option>
          <option value="expired">Expired</option>
          <option value="cancelled">Cancelled</option>
          <option value="pending">Pending</option>
        </select>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        {loading ? (
          <div className="flex justify-center items-center h-48"><div className="animate-spin rounded-full h-10 w-10 border-4 border-blue-600 border-t-transparent" /></div>
        ) : rows.length === 0 ? (
          <div className="text-center py-16 text-gray-400">
            <p className="text-4xl mb-3">🏥</p>
            <p className="font-medium">No hospital subscriptions found</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-100">
                <thead className="bg-gray-50">
                  <tr>
                    {['Hospital','Email','Plan','Amount','Start Date','End Date','Days Left','Status'].map(col => (
                      <th key={col} className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase whitespace-nowrap">{col}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {rows.map((r: any) => (
                    <tr key={r.id} className="hover:bg-gray-50">
                      <td className="px-5 py-4">
                        <button onClick={() => navigate(`/admin/hospitals/${r.user?.id}`)}
                          className="text-blue-600 hover:underline text-sm font-semibold text-left">
                          {r.user?.name || r.planName || '—'}
                        </button>
                      </td>
                      <td className="px-5 py-4 text-sm text-gray-500">{r.user?.email || '—'}</td>
                      <td className="px-5 py-4 text-sm font-medium text-gray-900">{r.planName || r.plan || '—'}</td>
                      <td className="px-5 py-4 text-sm font-semibold text-gray-900 whitespace-nowrap">
                        {r.amount === 0 ? <span className="text-green-600 font-semibold">FREE</span> : fmtAmt(r.amount)}
                      </td>
                      <td className="px-5 py-4 text-sm text-gray-600 whitespace-nowrap">{fmtDate(r.startDate)}</td>
                      <td className="px-5 py-4 text-sm text-gray-600 whitespace-nowrap">{fmtDate(r.endDate)}</td>
                      <td className="px-5 py-4">
                        {r.status === 'active' ? (
                          <span className={`text-sm font-semibold ${r.daysLeft <= 5 ? 'text-red-600' : r.daysLeft <= 14 ? 'text-amber-600' : 'text-green-600'}`}>
                            {r.daysLeft}d
                          </span>
                        ) : <span className="text-gray-400 text-sm">—</span>}
                      </td>
                      <td className="px-5 py-4">
                        <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${STATUS_COLOR[r.status] || 'bg-gray-100 text-gray-700'}`}>
                          {r.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {totalPages > 1 && (
              <div className="px-5 py-4 border-t border-gray-100 flex items-center justify-between">
                <p className="text-sm text-gray-500">Page {page} of {totalPages}</p>
                <div className="flex gap-2">
                  <button onClick={() => setPage(p => Math.max(1,p-1))} disabled={page<=1}
                    className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-40">Prev</button>
                  <button onClick={() => setPage(p => Math.min(totalPages,p+1))} disabled={page>=totalPages}
                    className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-40">Next</button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
export default AllHospitalSubscriptions;
