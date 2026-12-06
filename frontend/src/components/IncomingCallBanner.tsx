/**
 * IncomingCallBanner
 *
 * Polls /api/notifications every 5 seconds for unread call_started notifications.
 * Shows a full-screen ringing overlay so it cannot be missed.
 * Clicking Accept navigates to the call page with ?autoJoin=true (skips lobby).
 * Auto-dismisses after 90 seconds.
 *
 * Works for all roles: patient (authToken), professional (professionalToken),
 * gym-physio (gymPhysioToken / authToken), ambulance, hospital.
 */
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';

const API_URL = process.env.REACT_APP_API_URL || 'https://healthmarketarena.com/api';
const POLL_MS = 10000; // poll every 10s — halves DB load vs 5s with no user impact

interface CallNotification {
  id:      string;
  title:   string;
  message: string;
  data: {
    appointmentId: string;
    callMode:      'video_call' | 'phone_call';
    callerName:    string;
    joinPath:      string;
  };
}

// Try every possible token key — order doesn't matter because only one will be set per session
const getToken = (): string =>
  localStorage.getItem('professionalToken') ||
  localStorage.getItem('gymPhysioToken')     ||
  localStorage.getItem('hospitalToken')      ||
  localStorage.getItem('ambulanceToken')     ||
  localStorage.getItem('authToken')          ||   // patient + gym-physio fallback
  localStorage.getItem('token')              ||
  '';

const IncomingCallBanner: React.FC = () => {
  const navigate = useNavigate();
  const [call, setCall]                 = useState<CallNotification | null>(null);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());
  const [ringing, setRinging]           = useState(false);
  const timerRef                        = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollRef                         = useRef<ReturnType<typeof setInterval> | null>(null);

  const markRead = useCallback(async (id: string) => {
    const token = getToken();
    if (!token) return;
    try {
      await fetch(`${API_URL}/notifications/${id}/read`, {
        method:  'PUT',
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {}
  }, []);

  const dismiss = useCallback((id: string) => {
    markRead(id);
    setDismissedIds(s => { const n = new Set(s); n.add(id); return n; });
    setCall(null);
    setRinging(false);
    if (timerRef.current) clearTimeout(timerRef.current);
  }, [markRead]);

  const poll = useCallback(async () => {
    const token = getToken();
    if (!token) return;

    try {
      const res = await fetch(`${API_URL}/notifications?limit=20`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;

      const json = await res.json();
      const list: any[] = json.data || [];

      // Find the most recent unread call_started not already dismissed
      const incoming = list.find((n: any) => {
        const id = n.id || n._id || '';
        return (
          n.type === 'call_started' &&
          !n.isRead &&
          !n.read &&
          !dismissedIds.has(id)
        );
      });

      if (incoming) {
        const id = incoming.id || incoming._id;
        // Only update state if it's a different call
        setCall(prev => {
          if (prev?.id === id) return prev;
          // Start auto-dismiss timer for this call
          if (timerRef.current) clearTimeout(timerRef.current);
          timerRef.current = setTimeout(() => dismiss(id), 90000);
          return {
            id,
            title:   incoming.title   || '📹 Incoming Call',
            message: incoming.message || 'Someone is calling you',
            data:    incoming.data    || {},
          };
        });
        setRinging(true);
      } else {
        // No pending call — clear banner
        setCall(prev => {
          if (prev) setRinging(false);
          return null;
        });
      }
    } catch {}
  }, [dismissedIds, dismiss]);

  // Start polling on mount
  useEffect(() => {
    // First poll immediately, then every POLL_MS
    poll();
    pollRef.current = setInterval(poll, POLL_MS);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [poll]);

  // Re-poll when window regains focus
  useEffect(() => {
    const onFocus = () => poll();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [poll]);

  const handleAccept = useCallback(() => {
    if (!call) return;
    const id = call.id;
    markRead(id);
    setDismissedIds(s => { const n = new Set(s); n.add(id); return n; });
    setCall(null);
    setRinging(false);
    if (timerRef.current) clearTimeout(timerRef.current);
    navigate(call.data.joinPath || '/');
  }, [call, markRead, navigate]);

  if (!call) return null;

  const isPhone      = call.data?.callMode === 'phone_call';
  const callerName   = call.data?.callerName || 'Someone';
  const callTypeText = isPhone ? 'Incoming Phone Call' : 'Incoming Video Call';

  return (
    <>
      {/* Full-screen dark backdrop */}
      <div className="fixed inset-0 z-[9998] bg-black/60 backdrop-blur-sm" />

      {/* Call card — centred on screen */}
      <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
        <div className={`w-full max-w-sm rounded-3xl shadow-2xl overflow-hidden border-2 ${
          isPhone ? 'border-green-400/40 bg-gradient-to-b from-green-900 to-gray-950'
                  : 'border-blue-400/40 bg-gradient-to-b from-blue-900 to-gray-950'
        }`}>

          {/* Top section */}
          <div className="px-8 pt-10 pb-6 text-center">
            {/* Pulsing avatar */}
            <div className="relative mx-auto mb-5" style={{ width: 96, height: 96 }}>
              <div className={`absolute inset-0 rounded-full animate-ping opacity-30 ${
                isPhone ? 'bg-green-400' : 'bg-blue-400'
              }`} style={{ animationDuration: '1.5s' }} />
              <div className={`absolute inset-2 rounded-full animate-ping opacity-20 ${
                isPhone ? 'bg-green-400' : 'bg-blue-400'
              }`} style={{ animationDuration: '1.5s', animationDelay: '0.3s' }} />
              <div className={`relative w-24 h-24 rounded-full flex items-center justify-center text-white font-bold text-3xl shadow-xl ${
                isPhone
                  ? 'bg-gradient-to-br from-green-400 to-emerald-600'
                  : 'bg-gradient-to-br from-blue-400 to-indigo-600'
              }`}>
                {callerName.charAt(0).toUpperCase()}
              </div>
            </div>

            <p className={`text-xs font-semibold uppercase tracking-widest mb-1 ${
              isPhone ? 'text-green-400' : 'text-blue-400'
            }`}>
              {callTypeText}
            </p>
            <h2 className="text-2xl font-bold text-white mb-1">{callerName}</h2>
            <p className="text-white/50 text-sm">{call.message}</p>

            {/* Animated signal bars */}
            <div className="flex items-end justify-center gap-1 mt-4 h-6">
              {[0.4, 0.7, 1, 0.7, 0.4].map((h, i) => (
                <div key={i}
                  className={`w-1.5 rounded-full animate-pulse ${isPhone ? 'bg-green-400' : 'bg-blue-400'}`}
                  style={{
                    height: `${h * 100}%`,
                    animationDelay: `${i * 0.15}s`,
                    animationDuration: '1s',
                  }}
                />
              ))}
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex gap-4 px-8 pb-10">
            {/* Decline */}
            <button
              onClick={() => dismiss(call.id)}
              className="flex-1 flex flex-col items-center gap-2 py-4 rounded-2xl
                         bg-white/10 hover:bg-white/20 active:scale-95 transition-all"
            >
              <div className="w-14 h-14 rounded-full bg-red-500/20 border-2 border-red-400/40
                              flex items-center justify-center">
                <svg className="w-7 h-7 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M16 8l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2M5 3a2 2 0 00-2 2v1c0 8.284 6.716 15
                       15 15h1a2 2 0 002-2v-3.28a1 1 0 00-.684-.948l-4.493-1.498a1 1 0
                       00-1.21.502l-1.13 2.257a11.042 11.042 0 01-5.516-5.517l2.257-1.128a1
                       1 0 00.502-1.21L9.228 3.683A1 1 0 008.279 3H5z" />
                </svg>
              </div>
              <span className="text-sm font-semibold text-red-400">Decline</span>
            </button>

            {/* Accept */}
            <button
              onClick={handleAccept}
              className="flex-1 flex flex-col items-center gap-2 py-4 rounded-2xl
                         bg-white/10 hover:bg-white/20 active:scale-95 transition-all"
            >
              <div className={`w-14 h-14 rounded-full border-2 flex items-center justify-center ${
                isPhone
                  ? 'bg-green-500/20 border-green-400/40'
                  : 'bg-blue-500/20 border-blue-400/40'
              }`}>
                {isPhone ? (
                  <svg className="w-7 h-7 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502
                         1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0
                         011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716
                         21 3 14.284 3 6V5z" />
                  </svg>
                ) : (
                  <svg className="w-7 h-7 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15
                         14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                  </svg>
                )}
              </div>
              <span className={`text-sm font-semibold ${isPhone ? 'text-green-400' : 'text-blue-400'}`}>
                Accept
              </span>
            </button>
          </div>
        </div>
      </div>
    </>
  );
};

export default IncomingCallBanner;
