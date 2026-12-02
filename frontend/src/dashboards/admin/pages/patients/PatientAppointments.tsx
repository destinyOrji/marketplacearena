/**
 * Patient Appointments — Admin
 * Shows all appointments for a specific patient with correct field names.
 */
import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { FiChevronLeft } from 'react-icons/fi';
import { patientService } from '../../services/patientService';

const STATUS_COLORS: Record<string, string> = {
  scheduled:  'bg-blue-100 text-blue-800',
  confirmed:  'bg-blue-100 text-blue-800',
  completed:  'bg-green-100 text-green-800',
  cancelled:  'bg-red-100 text-red-800',
  pending:    'bg-yellow-100 text-yellow-800',
};

const MODE_LABEL: Record<string, string> = {
  video_call: '📹 Video', phone_call: '📞 Phone',
  in_person:  '🏥 In-Person', 'in-person': '🏥 In-Person',
};

const PatientAppointments: React.FC = () => {
  const { patientId } = useParams<{ patientId: string }>();
  const navigate = useNavigate();
  const [appointments, setAppointments] = useState<any[]>([]);
  const [loading,      setLoading]      = useState(true);
  const [statusFilter, setStatusFilter] = useState('');

  useEffect(() => {
    if (patientId) fetchAppointments();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patientId, statusFilter]);

  const fetchAppointments = async () => {
    setLoading(true);
    try {
      const data = await patientService.getPatientAppointments(patientId!, {
        status: statusFilter || undefined,
      });
      setAppointments(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to fetch appointments:', err);
      setAppointments([]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <button onClick={() => navigate(`/admin/patients/${patientId}`)}
          className="text-gray-600 hover:text-gray-900">
          <FiChevronLeft className="h-6 w-6" />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Patient Appointments</h1>
          <p className="text-sm text-gray-500">{appointments.length} total</p>
        </div>
      </div>

      {/* Filter */}
      <div className="bg-white p-4 rounded-lg shadow">
        <select
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="confirmed">Confirmed</option>
          <option value="scheduled">Scheduled</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        {loading ? (
          <div className="flex justify-center items-center h-48">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600" />
          </div>
        ) : appointments.length === 0 ? (
          <div className="text-center py-16 text-gray-400">
            <p className="text-4xl mb-3">📅</p>
            <p className="font-medium">No appointments found</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-100">
              <thead className="bg-gray-50">
                <tr>
                  {['Provider', 'Service', 'Date & Time', 'Mode', 'Status', 'Fee'].map(h => (
                    <th key={h} className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {appointments.map((a: any) => (
                  <tr key={a.id || a._id} className="hover:bg-gray-50">
                    <td className="px-5 py-4">
                      <p className="text-sm font-medium text-gray-900">{a.professionalName || '—'}</p>
                      <p className="text-xs text-gray-400 capitalize">{a.professionalType || '—'}</p>
                    </td>
                    <td className="px-5 py-4">
                      <p className="text-sm text-gray-900">{a.serviceTitle || a.reasonForVisit || '—'}</p>
                      <p className="text-xs text-gray-400 capitalize">{a.appointmentType || '—'}</p>
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap">
                      <p className="text-sm text-gray-900">
                        {a.scheduledDate ? new Date(a.scheduledDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}
                      </p>
                      <p className="text-xs text-gray-400">{a.scheduledTime || '—'}</p>
                    </td>
                    <td className="px-5 py-4 text-sm text-gray-600 whitespace-nowrap">
                      {MODE_LABEL[a.appointmentMode] || a.appointmentMode || '—'}
                    </td>
                    <td className="px-5 py-4">
                      <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${STATUS_COLORS[a.status] || 'bg-gray-100 text-gray-700'}`}>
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
        )}
      </div>
    </div>
  );
};

export default PatientAppointments;
