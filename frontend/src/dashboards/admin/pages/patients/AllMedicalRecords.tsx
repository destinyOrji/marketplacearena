/**
 * All Medical Records — Admin
 *
 * Shows all completed appointments as medical records (actual real data).
 * The platform does not have a separate MedicalRecord model; completed
 * appointments with clinical notes are the source of truth.
 */
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { authService } from '../../services/authService';
import axios from 'axios';

const API = process.env.REACT_APP_API_URL || 'https://healthmarketarena.com/api';
const headers = () => ({ headers: { Authorization: `Bearer ${authService.getAccessToken()}` } });

const AllMedicalRecords: React.FC = () => {
  const navigate = useNavigate();
  const [records,  setRecords]  = useState<any[]>([]);
  const [filtered, setFiltered] = useState<any[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [search,   setSearch]   = useState('');
  const [page,     setPage]     = useState(1);
  const PAGE_SIZE = 20;

  useEffect(() => { fetchAll(); }, []);

  useEffect(() => {
    const q = search.toLowerCase();
    setFiltered(
      !q ? records : records.filter(r =>
        r.patientName?.toLowerCase().includes(q) ||
        r.providerName?.toLowerCase().includes(q) ||
        r.serviceTitle?.toLowerCase().includes(q) ||
        r.type?.toLowerCase().includes(q)
      )
    );
    setPage(1);
  }, [search, records]);

  const fetchAll = async () => {
    setLoading(true);
    try {
      // Step 1: Get patients
      const pRes = await axios.get(`${API}/admin/patients?page_size=100`, headers());
      const patients: any[] = pRes.data?.data || [];

      // Step 2: Get completed appointments for each patient (batched)
      const all: any[] = [];
      await Promise.allSettled(
        patients.map(async (p: any) => {
          try {
            const aRes = await axios.get(
              `${API}/admin/patients/${p.id}/appointments?status=completed`,
              headers()
            );
            const apts: any[] = aRes.data?.data || [];
            apts.forEach((a: any) => {
              all.push({
                id:           a.id || a._id,
                patientId:    p.id,
                patientName:  `${p.firstName || ''} ${p.lastName || ''}`.trim() || '—',
                patientEmail: p.email || '—',
                providerName: a.provider?.name || a.professionalName || a.professional?.name || '—',
                providerType: a.provider?.type || a.professionalType || '—',
                serviceTitle: a.service?.title || a.reasonForVisit || '—',
                type:         a.appointmentType || a.type || 'consultation',
                mode:         a.appointmentMode || a.mode || 'in_person',
                date:         a.scheduledDate || a.date || a.createdAt,
                status:       a.status,
                fee:          a.consultationFee || a.fee || 0,
                notes:        a.clinicalNotes || a.notes || '',
              });
            });
          } catch { /* skip patients with no appointments */ }
        })
      );

      // Sort by date descending
      all.sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());
      setRecords(all);
      setFiltered(all);
    } catch (err) {
      console.error('Failed to load records:', err);
      setRecords([]);
      setFiltered([]);
    } finally {
      setLoading(false);
    }
  };

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const MODE_LABEL: Record<string, string> = {
    video_call: '📹 Video', phone_call: '📞 Phone',
    in_person: '🏥 In-Person', 'in-person': '🏥 In-Person',
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Medical Records</h1>
        <p className="text-sm text-gray-500 mt-0.5">
          All completed patient appointments — {records.length} total records
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Total Records',    value: records.length,                                            color: 'bg-blue-600' },
          { label: 'Unique Patients',  value: new Set(records.map(r => r.patientId)).size,               color: 'bg-green-600' },
          { label: 'Consultations',    value: records.filter(r => r.type?.includes('consult')).length,   color: 'bg-purple-600' },
          { label: 'With Notes',       value: records.filter(r => r.notes).length,                      color: 'bg-amber-600' },
        ].map(s => (
          <div key={s.label} className={`${s.color} text-white rounded-xl p-4`}>
            <p className="text-xs opacity-80">{s.label}</p>
            <p className="text-2xl font-bold mt-0.5">{s.value}</p>
          </div>
        ))}
      </div>

      {/* Search */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-4 flex items-center gap-4">
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search by patient, provider, or service…"
          className="flex-1 px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <span className="text-sm text-gray-500 whitespace-nowrap">{filtered.length} records</span>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        {loading ? (
          <div className="flex justify-center items-center h-48">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600" />
          </div>
        ) : paged.length === 0 ? (
          <div className="text-center py-16 text-gray-400">
            <p className="text-5xl mb-3">📋</p>
            <p className="font-medium">{search ? 'No records match your search' : 'No completed appointments yet'}</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-100">
                <thead className="bg-gray-50">
                  <tr>
                    {['Patient', 'Provider', 'Service / Type', 'Mode', 'Date', 'Fee', 'Notes'].map(col => (
                      <th key={col} className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase whitespace-nowrap">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {paged.map((r, i) => (
                    <tr key={i} className="hover:bg-gray-50">
                      <td className="px-5 py-4">
                        {r.patientId ? (
                          <button
                            onClick={() => navigate(`/admin/patients/${r.patientId}`)}
                            className="text-blue-600 hover:underline text-sm font-medium"
                          >
                            {r.patientName}
                          </button>
                        ) : (
                          <span className="text-sm text-gray-700">{r.patientName}</span>
                        )}
                        <p className="text-xs text-gray-400">{r.patientEmail}</p>
                      </td>
                      <td className="px-5 py-4">
                        <p className="text-sm text-gray-900">{r.providerName}</p>
                        <p className="text-xs text-gray-400 capitalize">{r.providerType}</p>
                      </td>
                      <td className="px-5 py-4">
                        <p className="text-sm text-gray-900">{r.serviceTitle}</p>
                        <p className="text-xs text-gray-400 capitalize">{r.type}</p>
                      </td>
                      <td className="px-5 py-4 text-sm text-gray-600 whitespace-nowrap">
                        {MODE_LABEL[r.mode] || r.mode || '—'}
                      </td>
                      <td className="px-5 py-4 text-sm text-gray-600 whitespace-nowrap">
                        {r.date ? new Date(r.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}
                      </td>
                      <td className="px-5 py-4 text-sm font-medium text-gray-900">
                        {r.fee > 0 ? `₦${r.fee.toLocaleString()}` : '—'}
                      </td>
                      <td className="px-5 py-4 text-sm text-gray-500 max-w-xs">
                        {r.notes ? (
                          <span className="truncate block max-w-[180px]" title={r.notes}>{r.notes}</span>
                        ) : (
                          <span className="text-gray-300">—</span>
                        )}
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
                  Page {page} of {totalPages} · {filtered.length} records
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                    disabled={page <= 1}
                    className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-40"
                  >
                    ← Prev
                  </button>
                  <button
                    onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                    disabled={page >= totalPages}
                    className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-40"
                  >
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

export default AllMedicalRecords;
