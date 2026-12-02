import React, { useState, useEffect } from 'react';
import apiClient from '../services/apiClient';
import { toast } from 'react-toastify';

const ActiveEmergency: React.FC = () => {
  const [active,      setActive]      = useState<any[]>([]);
  const [loading,     setLoading]     = useState(true);
  const [priceModal,  setPriceModal]  = useState<{ show: boolean; bookingId: string } | null>(null);
  const [price,       setPrice]       = useState('');
  const [saving,      setSaving]      = useState(false);

  useEffect(() => {
    fetchActive();
    const interval = setInterval(fetchActive, 10000); // refresh every 10s
    return () => clearInterval(interval);
  }, []);

  const fetchActive = async () => {
    try {
      // Fetch ALL non-completed bookings — pending, accepted, and active
      const res = await apiClient.get('/ambulance/bookings');
      const data = res.data?.data || [];
      setActive(
        Array.isArray(data)
          ? data.filter((b: any) => ['pending','accepted','active'].includes(b.status))
          : []
      );
    } catch { }
    finally { setLoading(false); }
  };

  const handleComplete = async (id: string) => {
    setPriceModal({ show: true, bookingId: id });
    setPrice('');
  };

  const handleSetPriceAndComplete = async () => {
    if (!priceModal || !price || parseFloat(price) <= 0) {
      toast.error('Please enter a valid amount');
      return;
    }
    setSaving(true);
    try {
      await apiClient.put(`/ambulance/bookings/${priceModal.bookingId}/set-price`, {
        totalCost: parseFloat(price),
      });
      toast.success('Job completed — patient will be notified to make payment');
      setPriceModal(null);
      setPrice('');
      fetchActive();
    } catch { toast.error('Failed to complete booking'); }
    finally { setSaving(false); }
  };

  if (loading) return (
    <div className="flex items-center justify-center h-64 bg-white rounded-xl shadow-sm">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-red-600" />
    </div>
  );

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Active Emergencies</h1>
          <p className="text-gray-600 mt-1">Monitor and manage ongoing emergency requests</p>
        </div>
        <div className="flex items-center gap-2 px-4 py-2 bg-green-50 border border-green-200 rounded-lg">
          <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
          <span className="text-sm font-medium text-green-700">Live Updates</span>
        </div>
      </div>

      {active.length === 0 ? (
        <div className="bg-white rounded-xl shadow-sm p-12 text-center">
          <div className="flex justify-center mb-4">
            <div className="p-4 bg-green-100 rounded-full">
              <svg className="w-12 h-12 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
          </div>
          <h3 className="text-lg font-semibold text-gray-900 mb-2">No Active Emergencies</h3>
          <p className="text-gray-500 text-sm">You're all clear. New emergency requests will appear here in real-time.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {active.map((b: any) => (
            <div key={b._id || b.id} className={`bg-white rounded-xl shadow-sm border-l-4 p-6 hover:shadow-md transition-shadow ${
              b.status === 'pending'  ? 'border-amber-500' :
              b.status === 'accepted' ? 'border-blue-500'  :
              b.status === 'active'   ? 'border-green-500' : 'border-red-500'
            }`}>
              <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="p-2 bg-red-100 rounded-lg">
                      <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                      </svg>
                    </div>
                    <div className="flex-1">
                      <h3 className="text-lg font-bold text-gray-900">{b.emergencyType || 'Emergency Request'}</h3>
                      <span className="inline-flex items-center px-2.5 py-1 bg-red-100 text-red-800 text-xs rounded-full font-semibold uppercase mt-1 animate-pulse">
                        {b.status}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-gray-50 rounded-lg p-3">
                      <p className="text-xs font-semibold text-gray-500 uppercase mb-1">Patient Name</p>
                      <p className="text-sm font-medium text-gray-900">
                        {b.patientName ||
                         (b.client?.user ? `${b.client.user.firstName || ''} ${b.client.user.lastName || ''}`.trim() : '') ||
                         'N/A'}
                      </p>
                    </div>
                    <div className="bg-gray-50 rounded-lg p-3">
                      <p className="text-xs font-semibold text-gray-500 uppercase mb-1">Contact Number</p>
                      <p className="text-sm font-medium text-gray-900">{b.contactNumber || b.patient?.phone || 'N/A'}</p>
                    </div>
                    <div className="bg-gray-50 rounded-lg p-3 md:col-span-2">
                      <p className="text-xs font-semibold text-gray-500 uppercase mb-1">Pickup Location</p>
                      <p className="text-sm font-medium text-gray-900">{b.pickupLocation?.address || b.location || 'N/A'}</p>
                    </div>
                    {b.patientCondition && (
                      <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 md:col-span-2">
                        <p className="text-xs font-semibold text-yellow-700 uppercase mb-1">Patient Condition</p>
                        <p className="text-sm font-medium text-gray-900">{b.patientCondition}</p>
                      </div>
                    )}
                    {b.notes && (
                      <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 md:col-span-2">
                        <p className="text-xs font-semibold text-blue-700 uppercase mb-1">Additional Notes</p>
                        <p className="text-sm font-medium text-gray-900">{b.notes}</p>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex lg:flex-col gap-2 flex-shrink-0">
                  {/* Status badge */}
                  <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold uppercase self-start ${
                    b.status === 'pending'  ? 'bg-amber-100 text-amber-800' :
                    b.status === 'accepted' ? 'bg-blue-100 text-blue-800' :
                    b.status === 'active'   ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-700'
                  }`}>
                    {b.status === 'pending' ? '⏳ Pending' : b.status === 'accepted' ? '✅ Accepted' : '🚑 Active'}
                  </span>

                  {/* Accept button — only for pending */}
                  {b.status === 'pending' && (
                    <button
                      onClick={async () => {
                        try {
                          await apiClient.put(`/ambulance/bookings/${b._id || b.id}/accept`);
                          toast.success('Booking accepted — patient notified');
                          fetchActive();
                        } catch { toast.error('Failed to accept booking'); }
                      }}
                      className="px-5 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-semibold shadow-sm transition-colors flex items-center justify-center gap-2">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                      Accept
                    </button>
                  )}

                  {/* En Route button — for accepted */}
                  {b.status === 'accepted' && (
                    <button
                      onClick={async () => {
                        try {
                          await apiClient.put(`/ambulance/bookings/${b._id || b.id}/accept`, { status: 'active' });
                          toast.success('Status updated to En Route');
                          fetchActive();
                        } catch { toast.error('Failed to update status'); }
                      }}
                      className="px-5 py-2.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-sm font-semibold shadow-sm transition-colors flex items-center justify-center gap-2">
                      🚑 En Route
                    </button>
                  )}

                  {/* Complete & Set Price — for accepted or active */}
                  {(b.status === 'accepted' || b.status === 'active') && (
                    <button onClick={() => handleComplete(b._id || b.id)}
                      className="px-5 py-2.5 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm font-semibold shadow-sm transition-colors flex items-center justify-center gap-2">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                      Complete & Set Price
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── Set Price Modal ───────────────────────────────────────────────── */}
      {priceModal?.show && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-6">
            <h3 className="text-lg font-bold text-gray-900 mb-1">Set Service Cost</h3>
            <p className="text-sm text-gray-500 mb-4">
              Enter the total cost for this emergency service. The patient will be prompted to pay after you complete.
            </p>
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">Total Cost (₦)</label>
              <input
                type="number" min="0" step="100"
                value={price}
                onChange={e => setPrice(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                placeholder="e.g. 15000"
                autoFocus
              />
            </div>
            <div className="flex gap-3">
              <button onClick={() => setPriceModal(null)}
                className="flex-1 px-4 py-2.5 border border-gray-300 text-gray-700 rounded-xl hover:bg-gray-50 text-sm font-medium">
                Cancel
              </button>
              <button onClick={handleSetPriceAndComplete} disabled={saving}
                className="flex-1 px-4 py-2.5 bg-green-600 text-white rounded-xl hover:bg-green-700 disabled:opacity-50 text-sm font-medium">
                {saving ? 'Saving…' : 'Complete & Notify Patient'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ActiveEmergency;
