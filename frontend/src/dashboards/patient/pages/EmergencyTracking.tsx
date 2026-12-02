/**
 * Patient Emergency Tracking Page
 *
 * Shows:
 *   - All past and active emergency bookings
 *   - Live status polling (every 15s) for active bookings
 *   - Full details of each booking
 *   - Payment prompt once ambulance marks service complete + sets price
 *   - Paystack card payment OR cash confirmation
 */
import React, { useState, useEffect, useCallback } from 'react';
import { DashboardLayout } from '../components';
import apiClient from '../services/apiClient';
import { showErrorToast, showSuccessToast } from '../utils/toast';

const API_URL = process.env.REACT_APP_API_URL || 'https://healthmarketarena.com/api';

const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string; icon: string }> = {
  pending:   { label: 'Pending',   color: 'text-amber-700',  bg: 'bg-amber-100',  icon: '⏳' },
  accepted:  { label: 'Accepted',  color: 'text-blue-700',   bg: 'bg-blue-100',   icon: '✅' },
  active:    { label: 'En Route',  color: 'text-blue-700',   bg: 'bg-blue-100',   icon: '🚑' },
  completed: { label: 'Completed', color: 'text-green-700',  bg: 'bg-green-100',  icon: '✓' },
  cancelled: { label: 'Cancelled', color: 'text-red-700',    bg: 'bg-red-100',    icon: '✗' },
};

const PAYMENT_CONFIG: Record<string, { label: string; color: string }> = {
  unpaid:  { label: 'Unpaid',  color: 'text-red-600' },
  pending: { label: 'Pending', color: 'text-amber-600' },
  paid:    { label: 'Paid',    color: 'text-green-600' },
};

interface Booking {
  _id: string;
  emergencyType: string;
  patientCondition?: string;
  contactNumber?: string;
  status: string;
  paymentStatus: string;
  totalCost: number;
  pickupLocation?: { address?: string };
  destination?: { address?: string };
  provider?: { serviceName?: string; phone?: string; emergencyNumber?: string };
  notes?: string;
  createdAt: string;
  completedAt?: string;
}

const EmergencyTracking: React.FC = () => {
  const [bookings,       setBookings]       = useState<Booking[]>([]);
  const [loading,        setLoading]        = useState(true);
  const [selected,       setSelected]       = useState<Booking | null>(null);
  const [payModal,       setPayModal]       = useState(false);
  const [payMethod,      setPayMethod]      = useState<'cash' | 'card'>('cash');
  const [paying,         setPaying]         = useState(false);

  const getToken = () =>
    localStorage.getItem('patientToken') ||
    localStorage.getItem('authToken') || '';

  const fetchBookings = useCallback(async () => {
    try {
      const res = await apiClient.get('/ambulance/my-bookings');
      const list: Booking[] = res.data?.data || [];
      setBookings(list);
      // Update selected booking if it's open
      if (selected) {
        const updated = list.find(b => b._id === selected._id);
        if (updated) setSelected(updated);
      }
    } catch { /* silent */ }
    finally { setLoading(false); }
  }, [selected]);

  // Poll every 15 seconds for live updates
  useEffect(() => {
    fetchBookings();
    const interval = setInterval(fetchBookings, 15000);
    return () => clearInterval(interval);
  }, [fetchBookings]);

  const handlePay = async () => {
    if (!selected) return;
    setPaying(true);
    try {
      const res = await apiClient.post(`/ambulance/my-bookings/${selected._id}/pay`, {
        paymentMethod: payMethod,
      });
      const data = res.data;
      if (!data.success) throw new Error(data.message);

      if (payMethod === 'cash') {
        showSuccessToast('Cash payment recorded. Thank you!');
        setPayModal(false);
        fetchBookings();
      } else {
        // Redirect to Paystack
        window.location.href = data.data.authorizationUrl;
      }
    } catch (err: any) {
      showErrorToast(err.response?.data?.message || err.message || 'Payment failed');
    } finally {
      setPaying(false);
    }
  };

  const activeBookings    = bookings.filter(b => ['pending','accepted','active'].includes(b.status));
  const completedBookings = bookings.filter(b => ['completed','cancelled'].includes(b.status));

  if (loading) return (
    <DashboardLayout>
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-14 w-14 border-4 border-red-500 border-t-transparent" />
      </div>
    </DashboardLayout>
  );

  const BookingCard: React.FC<{ b: Booking }> = ({ b }) => {
    const sc = STATUS_CONFIG[b.status] || STATUS_CONFIG.pending;
    const needsPayment = b.status === 'completed' && b.paymentStatus === 'unpaid' && b.totalCost > 0;

    return (
      <div
        onClick={() => setSelected(b)}
        className={`bg-white rounded-xl border-l-4 shadow-sm p-5 cursor-pointer hover:shadow-md transition-all ${
          needsPayment
            ? 'border-orange-500 ring-2 ring-orange-200'
            : b.status === 'active' || b.status === 'accepted'
            ? 'border-blue-500'
            : b.status === 'completed'
            ? 'border-green-500'
            : b.status === 'cancelled'
            ? 'border-gray-300'
            : 'border-amber-500'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-2xl">{sc.icon}</span>
            <div>
              <p className="font-semibold text-gray-900">{b.emergencyType}</p>
              <p className="text-xs text-gray-500 mt-0.5">
                {new Date(b.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
              </p>
            </div>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${sc.bg} ${sc.color}`}>
              {sc.label}
            </span>
            {needsPayment && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-orange-100 text-orange-700 animate-pulse">
                💳 Payment due
              </span>
            )}
            {b.paymentStatus === 'paid' && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-green-100 text-green-700">
                ✓ Paid
              </span>
            )}
          </div>
        </div>

        {b.provider?.serviceName && (
          <p className="text-sm text-gray-600 mt-3">
            🚑 <strong>{b.provider.serviceName}</strong>
          </p>
        )}
        {b.pickupLocation?.address && (
          <p className="text-sm text-gray-500 mt-1 truncate">
            📍 {b.pickupLocation.address}
          </p>
        )}

        {/* Progress bar */}
        {['pending','accepted','active'].includes(b.status) && (
          <div className="mt-3">
            <div className="flex justify-between text-xs text-gray-400 mb-1">
              <span>Booked</span>
              <span>Accepted</span>
              <span>En Route</span>
              <span>Arrived</span>
            </div>
            <div className="relative h-1.5 bg-gray-200 rounded-full overflow-hidden">
              <div className={`absolute left-0 top-0 h-full rounded-full bg-blue-500 transition-all duration-500 ${
                b.status === 'pending'  ? 'w-1/4' :
                b.status === 'accepted' ? 'w-2/4' :
                b.status === 'active'   ? 'w-3/4' : 'w-full'
              }`} />
            </div>
          </div>
        )}

        {needsPayment && b.totalCost > 0 && (
          <div className="mt-3 p-3 bg-orange-50 border border-orange-200 rounded-lg flex items-center justify-between">
            <div>
              <p className="text-sm font-bold text-orange-800">Amount Due</p>
              <p className="text-lg font-bold text-orange-700">₦{b.totalCost.toLocaleString()}</p>
            </div>
            <button
              onClick={e => { e.stopPropagation(); setSelected(b); setPayModal(true); }}
              className="px-4 py-2 bg-orange-600 text-white rounded-lg text-sm font-semibold hover:bg-orange-700 active:scale-95 transition-all"
            >
              Pay Now
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <DashboardLayout>
      <div className="max-w-2xl mx-auto space-y-6 pb-10">

        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Emergency Bookings</h1>
            <p className="text-sm text-gray-500 mt-0.5">Track your ambulance requests in real time</p>
          </div>
          {activeBookings.length > 0 && (
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 border border-blue-200 rounded-full">
              <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse" />
              <span className="text-xs font-semibold text-blue-700">Live tracking</span>
            </div>
          )}
        </div>

        {bookings.length === 0 ? (
          <div className="bg-white rounded-xl shadow-sm p-12 text-center">
            <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <span className="text-3xl">🚑</span>
            </div>
            <p className="text-gray-700 font-semibold">No emergency bookings yet</p>
            <p className="text-gray-400 text-sm mt-1">Your ambulance requests will appear here</p>
          </div>
        ) : (
          <>
            {/* Active bookings */}
            {activeBookings.length > 0 && (
              <div>
                <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-3">
                  Active ({activeBookings.length})
                </h2>
                <div className="space-y-3">
                  {activeBookings.map(b => <BookingCard key={b._id} b={b} />)}
                </div>
              </div>
            )}

            {/* Completed bookings */}
            {completedBookings.length > 0 && (
              <div>
                <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-3">
                  Past Bookings ({completedBookings.length})
                </h2>
                <div className="space-y-3">
                  {completedBookings.map(b => <BookingCard key={b._id} b={b} />)}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* ── Booking Detail Modal ──────────────────────────────────────────── */}
      {selected && !payModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 sticky top-0 bg-white">
              <h2 className="font-bold text-gray-900 text-lg">Booking Details</h2>
              <button onClick={() => setSelected(null)} className="text-gray-400 hover:text-gray-600 text-2xl leading-none">×</button>
            </div>

            <div className="p-6 space-y-4">
              {/* Status */}
              <div className="flex items-center gap-3">
                <span className="text-3xl">{STATUS_CONFIG[selected.status]?.icon}</span>
                <div>
                  <p className="font-bold text-gray-900 text-lg">{selected.emergencyType}</p>
                  <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${STATUS_CONFIG[selected.status]?.bg} ${STATUS_CONFIG[selected.status]?.color}`}>
                    {STATUS_CONFIG[selected.status]?.label}
                  </span>
                </div>
              </div>

              {/* Provider info */}
              {selected.provider && (
                <div className="p-4 bg-blue-50 border border-blue-100 rounded-xl">
                  <p className="text-xs font-semibold text-blue-600 uppercase mb-2">Ambulance Provider</p>
                  <p className="font-semibold text-gray-900">{selected.provider.serviceName || 'Ambulance Service'}</p>
                  {selected.provider.emergencyNumber && (
                    <a href={`tel:${selected.provider.emergencyNumber}`}
                      className="inline-flex items-center gap-1 mt-2 text-sm text-blue-700 font-medium hover:underline">
                      📞 {selected.provider.emergencyNumber}
                    </a>
                  )}
                </div>
              )}

              {/* Details grid */}
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-gray-50 rounded-lg p-3">
                  <p className="text-xs text-gray-500 font-medium mb-0.5">Pickup</p>
                  <p className="text-sm font-semibold text-gray-900">{selected.pickupLocation?.address || '—'}</p>
                </div>
                {selected.destination?.address && (
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-500 font-medium mb-0.5">Destination</p>
                    <p className="text-sm font-semibold text-gray-900">{selected.destination.address}</p>
                  </div>
                )}
                {selected.patientCondition && (
                  <div className="bg-yellow-50 border border-yellow-100 rounded-lg p-3 col-span-2">
                    <p className="text-xs text-yellow-700 font-medium mb-0.5">Patient Condition</p>
                    <p className="text-sm text-gray-900">{selected.patientCondition}</p>
                  </div>
                )}
                <div className="bg-gray-50 rounded-lg p-3">
                  <p className="text-xs text-gray-500 font-medium mb-0.5">Booked</p>
                  <p className="text-sm font-semibold text-gray-900">
                    {new Date(selected.createdAt).toLocaleString('en-GB')}
                  </p>
                </div>
                {selected.completedAt && (
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-500 font-medium mb-0.5">Completed</p>
                    <p className="text-sm font-semibold text-gray-900">
                      {new Date(selected.completedAt).toLocaleString('en-GB')}
                    </p>
                  </div>
                )}
              </div>

              {/* Payment section */}
              {selected.status === 'completed' && (
                <div className={`p-4 rounded-xl border ${
                  selected.paymentStatus === 'paid'
                    ? 'bg-green-50 border-green-200'
                    : 'bg-orange-50 border-orange-200'
                }`}>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-semibold text-gray-700">Service Cost</p>
                      <p className="text-2xl font-bold text-gray-900 mt-0.5">
                        {selected.totalCost > 0 ? `₦${selected.totalCost.toLocaleString()}` : 'Not set yet'}
                      </p>
                      <p className={`text-sm font-semibold mt-1 ${PAYMENT_CONFIG[selected.paymentStatus]?.color}`}>
                        {PAYMENT_CONFIG[selected.paymentStatus]?.label}
                      </p>
                    </div>
                    {selected.paymentStatus === 'unpaid' && selected.totalCost > 0 && (
                      <button
                        onClick={() => setPayModal(true)}
                        className="px-5 py-3 bg-orange-600 text-white rounded-xl font-bold hover:bg-orange-700 active:scale-95 transition-all shadow-md"
                      >
                        Pay Now
                      </button>
                    )}
                    {selected.paymentStatus === 'paid' && (
                      <div className="text-4xl">✅</div>
                    )}
                  </div>
                </div>
              )}

              {/* Active status progress */}
              {['pending','accepted','active'].includes(selected.status) && (
                <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl">
                  <p className="text-sm font-semibold text-blue-800 mb-3">🚑 Ambulance Status</p>
                  <div className="space-y-2">
                    {[
                      { key: 'pending',   label: 'Request sent',       done: true },
                      { key: 'accepted',  label: 'Provider accepted',  done: ['accepted','active'].includes(selected.status) },
                      { key: 'active',    label: 'En route to you',    done: selected.status === 'active' },
                      { key: 'completed', label: 'Service completed',  done: false },
                    ].map(step => (
                      <div key={step.key} className="flex items-center gap-2">
                        <div className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 ${
                          step.done ? 'bg-blue-600' : 'bg-gray-200'
                        }`}>
                          {step.done && (
                            <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                            </svg>
                          )}
                        </div>
                        <p className={`text-sm ${step.done ? 'text-blue-800 font-semibold' : 'text-gray-400'}`}>
                          {step.label}
                        </p>
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-blue-600 mt-3 animate-pulse">Updates every 15 seconds</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Payment Modal ─────────────────────────────────────────────────── */}
      {payModal && selected && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-6">
            <h3 className="text-lg font-bold text-gray-900 mb-1">Pay for Emergency Service</h3>
            <p className="text-sm text-gray-500 mb-4">{selected.emergencyType} · {selected.provider?.serviceName}</p>

            <div className="p-4 bg-orange-50 border border-orange-200 rounded-xl mb-5 text-center">
              <p className="text-sm text-gray-600">Amount Due</p>
              <p className="text-3xl font-bold text-orange-700 mt-1">₦{selected.totalCost.toLocaleString()}</p>
            </div>

            {/* Payment method */}
            <p className="text-sm font-medium text-gray-700 mb-2">Payment Method</p>
            <div className="grid grid-cols-2 gap-3 mb-5">
              {(['cash','card'] as const).map(m => (
                <button
                  key={m}
                  onClick={() => setPayMethod(m)}
                  className={`py-3 rounded-xl border-2 font-semibold text-sm transition-all ${
                    payMethod === m
                      ? 'border-orange-500 bg-orange-50 text-orange-700'
                      : 'border-gray-200 text-gray-600 hover:border-gray-300'
                  }`}
                >
                  {m === 'cash' ? '💵 Cash' : '💳 Card'}
                </button>
              ))}
            </div>

            {payMethod === 'cash' && (
              <p className="text-xs text-gray-500 mb-4 p-3 bg-gray-50 rounded-lg">
                Select this if you have already paid or will pay the driver in cash. This marks your booking as paid.
              </p>
            )}
            {payMethod === 'card' && (
              <p className="text-xs text-gray-500 mb-4 p-3 bg-gray-50 rounded-lg">
                You will be redirected to our secure payment page. After payment, you'll return here automatically.
              </p>
            )}

            <div className="flex gap-3">
              <button onClick={() => setPayModal(false)}
                className="flex-1 px-4 py-3 border border-gray-300 text-gray-700 rounded-xl hover:bg-gray-50 text-sm font-medium">
                Cancel
              </button>
              <button onClick={handlePay} disabled={paying}
                className="flex-1 px-4 py-3 bg-orange-600 text-white rounded-xl hover:bg-orange-700 disabled:opacity-50 text-sm font-semibold">
                {paying ? 'Processing…' : payMethod === 'cash' ? 'Confirm Cash Payment' : 'Pay with Card'}
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
};

export default EmergencyTracking;
