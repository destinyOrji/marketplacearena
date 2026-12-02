/**
 * Patient Emergency Bookings — Admin
 * Shows all emergency bookings for a specific patient using real data.
 */
import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { FiChevronLeft, FiAlertCircle } from 'react-icons/fi';
import { patientService } from '../../services/patientService';

const STATUS_COLORS: Record<string, string> = {
  pending:   'bg-amber-100 text-amber-800',
  accepted:  'bg-blue-100 text-blue-800',
  active:    'bg-indigo-100 text-indigo-800',
  completed: 'bg-green-100 text-green-800',
  cancelled: 'bg-red-100 text-red-800',
};

const PAYMENT_COLORS: Record<string, string> = {
  unpaid:  'bg-red-100 text-red-700',
  pending: 'bg-amber-100 text-amber-700',
  paid:    'bg-green-100 text-green-700',
};

const PatientEmergencyBookings: React.FC = () => {
  const { patientId } = useParams<{ patientId: string }>();
  const navigate = useNavigate();
  const [bookings,  setBookings]  = useState<any[]>([]);
  const [selected,  setSelected]  = useState<any | null>(null);
  const [loading,   setLoading]   = useState(true);

  useEffect(() => {
    if (patientId) fetchBookings();
  }, [patientId]); // eslint-disable-line react-hooks/exhaustive-deps

  const fetchBookings = async () => {
    setLoading(true);
    try {
      const data = await patientService.getPatientEmergencyBookings(patientId!);
      setBookings(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to fetch emergency bookings:', err);
      setBookings([]);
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
          <h1 className="text-2xl font-bold text-gray-900">Emergency Bookings</h1>
          <p className="text-sm text-gray-500">{bookings.length} total</p>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        {loading ? (
          <div className="flex justify-center items-center h-48">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-red-600" />
          </div>
        ) : bookings.length === 0 ? (
          <div className="text-center py-16 text-gray-400">
            <p className="text-4xl mb-3">🚑</p>
            <p className="font-medium">No emergency bookings found</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-100">
              <thead className="bg-gray-50">
                <tr>
                  {['Emergency Type','Provider','Pickup Location','Date','Status','Payment','Cost'].map(h => (
                    <th key={h} className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {bookings.map((b: any) => (
                  <tr key={b.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => setSelected(b)}>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2">
                        <FiAlertCircle className="w-4 h-4 text-red-500 flex-shrink-0" />
                        <span className="text-sm font-medium text-gray-900">{b.emergencyType || '—'}</span>
                      </div>
                      {b.patientCondition && <p className="text-xs text-gray-400 mt-0.5 ml-6 truncate max-w-[160px]">{b.patientCondition}</p>}
                    </td>
                    <td className="px-5 py-4">
                      <p className="text-sm text-gray-900">{b.providerName || '—'}</p>
                      <p className="text-xs text-gray-400">{b.providerPhone || ''}</p>
                    </td>
                    <td className="px-5 py-4 max-w-[160px]">
                      <p className="text-sm text-gray-700 truncate">{b.pickupAddress || '—'}</p>
                    </td>
                    <td className="px-5 py-4 text-sm text-gray-600 whitespace-nowrap">
                      {b.createdAt ? new Date(b.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}
                    </td>
                    <td className="px-5 py-4">
                      <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${STATUS_COLORS[b.status] || 'bg-gray-100 text-gray-700'}`}>
                        {b.status}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${PAYMENT_COLORS[b.paymentStatus] || 'bg-gray-100 text-gray-700'}`}>
                        {b.paymentStatus || 'unpaid'}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-sm font-medium text-gray-900 whitespace-nowrap">
                      {b.totalCost > 0 ? `₦${b.totalCost.toLocaleString()}` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Detail modal */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-900">Booking Details</h2>
              <button onClick={() => setSelected(null)} className="text-gray-400 hover:text-gray-600 text-2xl leading-none">×</button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              {[
                ['Emergency Type', selected.emergencyType],
                ['Status',         selected.status],
                ['Payment',        selected.paymentStatus],
                ['Cost',           selected.totalCost > 0 ? `₦${selected.totalCost.toLocaleString()}` : '—'],
                ['Provider',       selected.providerName],
                ['Provider Phone', selected.providerPhone],
                ['Pickup',         selected.pickupAddress],
                ['Destination',    selected.destination || '—'],
                ['Date',           selected.createdAt ? new Date(selected.createdAt).toLocaleString() : '—'],
                ['Completed',      selected.completedAt ? new Date(selected.completedAt).toLocaleString() : '—'],
              ].map(([label, value]) => (
                <div key={label}>
                  <p className="text-xs text-gray-400 font-medium">{label}</p>
                  <p className="text-gray-900 mt-0.5 capitalize">{value || '—'}</p>
                </div>
              ))}
              {selected.patientCondition && (
                <div className="col-span-2">
                  <p className="text-xs text-gray-400 font-medium">Patient Condition</p>
                  <p className="text-gray-900 mt-0.5">{selected.patientCondition}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PatientEmergencyBookings;
