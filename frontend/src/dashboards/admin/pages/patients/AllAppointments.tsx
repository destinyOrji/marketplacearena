/**
 * All Patient Appointments — Admin
 * Fetches all patients then loads their appointments in parallel.
 * Removes the 30-patient cap, adds proper pagination, correct field names.
 */
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { authService } from '../../services/authService';
import axios from 'axios';

const API = process.env.REACT_APP_API_URL || 'https://healthmarketarena.com/api';
const getHeaders = () => ({ headers: { Authorization: `Bearer ${authService.getAccessToken()}` } });

const STATUS_COLOR: Record<string, string> = {
  scheduled:  'bg-blue-100 text-blue-800',
  confirmed:  'bg-indigo-100 text-indigo-800',
  completed:  'bg-green-100 text-green-800',
  cancelled:  'bg-red-100 text-red-800',
  pending:    'bg-amber-100 text-amber-800',
};

const MODE_LABEL: Record<string, string> = {
  video_call: '📹 Video', phone_call: '📞 Phone',
  in_person: '🏥 In-Person', 'in-person': '🏥 In-Person',
};

const PAGE_SIZE = 25;

const AllAppointments: React.FC = () => {
  const navigate = useNavigate();
  const [appointments, setAppointments] = useState<any[]>([]);
  const [filtered,     setFiltered]     = useState<any[]>([]);
  const [loading,      setLoading]      = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [search,       setSearch]       = useState('');
  const [page,         setPage]         = useState(1);

  useEffect(() => { loadAll(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let list = appointments;
    if (statusFilter) list = list.filter(a => a.status === statusFilter);
    if (search) {
      const q = search.toLowerCase();
      list = list.filter(a =>
        a.patientName?.toLowerCase().includes(q) ||
        a.professionalName?.toLowerCase().includes(q) ||
        a.serviceTitle?.toLowerCase().includes(q)
      );
    }
    setFiltered(list);
    setPage(1);
  }, [appointments, statusFilter, search]);

  const loadAll = async () => {
    setLoading(true);
    try {
      // Fetch all patients (up to 500)
      const pRes = await axios.get(`${API}/admin/patients?page_size=500`, getHeaders());
      const patients: any[] = pRes.data?.data || [];

      const all: any[] = [];

      // Batch requests in groups of 10 to avoid overwhelming the server
      const BATCH = 10;
      for (let i = 0; i < patients.length; i += BATCH) {
        const batch = patients.slice(i, i + BATCH);
        await Promise.allSettled(
          batch.map(async (p: any) => {
            try {
              const aRes = await axios.get(`${API}/admin/patients/${p.id}/appointments`, getHeaders());
              const apts: any[] = aRes.data?.data || [];
              apts.forEach(a => all.push({
                ...a,
                patientName: `${p.firstName || ''} ${p.lastName || ''}`.trim() || '—',
                patientEmail: p.email || '',
                patientId:   p.id,
              }));
            } catch { /* skip */ }
          })
        );
      }

      all.sort((a, b) =>
        new Date(b.scheduledDate || b.createdAt || 0).getTime() -
        new Date(a.scheduledDate || a.createdAt || 0).getTime()
      );
      setAppointments(all);
      setFiltered(all);
    } catch { setAppointments([]); }
    finally { setLoading(false); }
  };

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">All Patient Appointments</h1>
        <p className="text-sm text-gray-500 mt-0.5">
          {loading ? 'Loading…' : `${filtered.length} appointments`}
        </p>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-4 flex flex-wrap gap-3 items-center">
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search patient, provider, service…"
          className="flex-1 min-w-[200px] px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <select
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="scheduled">Scheduled</option>
          <option value="confirmed">Confirmed</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        {loading ? (
          <div className="flex flex-col items-center justify-center h-48 gap-3">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600" />
            <p className="text-sm text-gray-400">Loading appointments from all patients…</p>
          </div>
        ) : paged.length === 0 ? (
          <div className="text-center py-16 text-gray-400">
            <p className="text-4xl mb-3">📅</p>
            <p className="font-medium">{search || statusFilter ? 'No appointments match your filters' : 'No appointments yet'}</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-100">
                <thead className="bg-gray-50">
                  <tr>
                    {['Patient','Provider','Service','Date & Time','Mode','Status','Fee'].map(col => (
                      <th key={col} className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase whitespace-nowrap">{col}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {paged.map((a: any, i) => (
                    <tr key={i} className="hover:bg-gray-50">
                      <td className="px-5 py-4">
                        <button
                          onClick={() => navigate(`/admin/patients/${a.patientId}`)}
                          className="text-blue-600 hover:underline text-sm font-medium"
                        >
                          {a.patientName}
                        </button>
                        <p className="text-xs text-gray-400">{a.patientEmail}</p>
                      </td>
                      <td className="px-5 py-4">
                        <p className="text-sm text-gray-900">{a.professionalName || '—'}</p>
                        <p className="text-xs text-gray-400 capitalize">{a.professionalType || ''}</p>
                      </td>
                      <td className="px-5 py-4 text-sm text-gray-700">
                        {a.serviceTitle || a.reasonForVisit || '—'}
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap">
                        <p className="text-sm text-gray-900">
                          {a.scheduledDate ? new Date(a.scheduledDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}
                        </p>
                        <p className="text-xs text-gray-400">{a.scheduledTime || ''}</p>
                      </td>
                      <td className="px-5 py-4 text-sm text-gray-600 whitespace-nowrap">
                        {MODE_LABEL[a.appointmentMode] || a.appointmentMode || '—'}
                      </td>
                      <td className="px-5 py-4">
                        <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${STATUS_COLOR[a.status] || 'bg-gray-100 text-gray-700'}`}>
                          {a.status}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-sm font-medium text-gray-900 whitespace-nowrap">
                        {a.consultationFee > 0 ? `₦${a.consultationFee.toLocaleString()}` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="px-5 py-4 border-t border-gray-100 flex items-center justify-between">
                <p className="text-sm text-gray-500">
                  Page {page} of {totalPages} · {filtered.length} total
                </p>
                <div className="flex gap-2">
                  <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1}
                    className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-40">
                    ← Prev
                  </button>
                  <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page >= totalPages}
                    className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-40">
                    Next →
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default AllAppointments;
