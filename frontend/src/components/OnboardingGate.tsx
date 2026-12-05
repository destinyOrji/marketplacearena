/**
 * OnboardingGate
 * Checks the user's onboarding status on every protected route.
 * Flow:
 *   1. Profile incomplete → redirect to profile page with a banner
 *   2. Profile complete but not submitted → show "Submit for Review" wall
 *   3. Submitted but not verified → show "Pending Verification" wall
 *   4. Verified → render children normally
 *
 * Patient/client accounts are exempt from admin verification (self-serve).
 */
import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';

const API_URL = process.env.REACT_APP_API_URL || 'https://healthmarketarena.com/api';

interface Props {
  role:            string;
  profilePath:     string;    // e.g. /professional/profile
  submitEndpoint:  string;    // e.g. /professionals/submit-for-review
  statusEndpoint:  string;    // e.g. /professionals/verification-status
  tokenKey:        string;    // localStorage key for the token
  children:        React.ReactNode;
}

// Pages always accessible regardless of profile/verification status
// NOTE: /dashboard is NOT exempt — we show the onboarding wall there too
// NOTE: /subscription is NOT exempt — user must be verified before subscribing
const ALWAYS_EXEMPT = [
  '/profile',
  '/settings',
  '/notifications',
  '/login',
  '/register',
];

// After verified, subscription page becomes accessible
const VERIFIED_EXEMPT = [
  '/subscription',
];

const OnboardingGate: React.FC<Props> = ({
  role, profilePath, submitEndpoint, statusEndpoint, tokenKey, children,
}) => {
  const navigate = useNavigate();
  const location = useLocation();

  const [state, setState]       = useState<'loading'|'ok'|'incomplete'|'pending'|'submitted'>('loading');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage]   = useState('');

  const getToken = () => localStorage.getItem(tokenKey) || localStorage.getItem('authToken') || '';

  const isExempt = ALWAYS_EXEMPT.some(p => location.pathname.includes(p));

  useEffect(() => {
    if (isExempt) { setState('ok'); return; }
    if (role === 'patient' || role === 'client') { setState('ok'); return; }

    const token = getToken();
    if (!token) { setState('ok'); return; }

    fetch(`${API_URL}${statusEndpoint}`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json())
      .then(json => {
        const d = json?.data ?? {};

        // Verified users can also access subscription page
        const isVerifiedExempt = d.isVerified &&
          VERIFIED_EXEMPT.some(p => location.pathname.includes(p));

        if (d.isVerified) {
          if (isVerifiedExempt) { setState('ok'); return; }
          // Verified — check if they have an active subscription
          fetch(`${API_URL}/subscriptions/provider/status`, { headers: { Authorization: `Bearer ${token}` } })
            .then(r => r.json())
            .then(subJson => {
              const hasSub = subJson?.data?.hasActiveSubscription;
              if (!hasSub && !location.pathname.includes('/subscription') && !location.pathname.includes('/profile')) {
                setState('ok');
                navigate(`/${role}/subscription`, { replace: true });
              } else {
                setState('ok');
              }
            })
            .catch(() => setState('ok'));
          return;
        }
        if (d.profileSubmitted)   { setState('submitted'); return; }
        if (d.profileComplete)    { setState('pending');   return; }
        setState('incomplete');
      })
      .catch(() => setState('ok'));
  }, [location.pathname, isExempt, role, statusEndpoint]);

  const handleSubmit = async () => {
    setSubmitting(true);
    setMessage('');
    try {
      const res  = await fetch(`${API_URL}${submitEndpoint}`, {
        method:  'POST',
        headers: { Authorization: `Bearer ${getToken()}`, 'Content-Type': 'application/json' },
      });
      const json = await res.json();
      if (json.success) {
        setState('submitted');
      } else {
        setMessage(json.message || 'Please complete all required fields first.');
        setState('incomplete');
      }
    } catch {
      setMessage('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (state === 'loading') return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="animate-spin rounded-full h-12 w-12 border-4 border-blue-600 border-t-transparent" />
    </div>
  );

  if (state === 'ok') return <>{children}</>;

  // ── Incomplete profile ────────────────────────────────────────────────────
  if (state === 'incomplete') return (
    <div className="flex items-center justify-center min-h-[70vh] p-6 bg-gray-50">
      <div className="max-w-lg w-full bg-white rounded-2xl shadow-sm border border-gray-100 p-8 text-center">

        <div className="w-16 h-16 bg-blue-50 rounded-full flex items-center justify-center mx-auto mb-5">
          <svg className="w-8 h-8 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
          </svg>
        </div>

        <h2 className="text-2xl font-bold text-gray-900 mb-1">Welcome! Let's get you set up</h2>
        <p className="text-gray-500 text-sm mb-6">
          Complete these steps to unlock full access to the platform.
        </p>

        {/* Progress steps */}
        <div className="mb-6 p-4 bg-gray-50 rounded-xl text-left space-y-3">
          {[
            { n: 1, t: 'Complete your profile', desc: 'Add your details, specialization, and contact info', done: false, current: true },
            { n: 2, t: 'Upload required documents', desc: 'License, ID and any required certificates', done: false, current: false },
            { n: 3, t: 'Submit for admin review', desc: 'Admin will verify your credentials (1-2 business days)', done: false, current: false },
            { n: 4, t: 'Choose a subscription plan', desc: 'Select a plan to unlock platform features', done: false, current: false },
          ].map(s => (
            <div key={s.n} className="flex items-start gap-3">
              <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 mt-0.5 ${
                s.current ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-500'
              }`}>{s.n}</div>
              <div>
                <p className={`text-sm font-semibold ${s.current ? 'text-blue-700' : 'text-gray-500'}`}>{s.t}</p>
                <p className="text-xs text-gray-400">{s.desc}</p>
              </div>
            </div>
          ))}
        </div>

        {message && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{message}</div>
        )}

        <button onClick={() => navigate(profilePath)}
          className="w-full px-6 py-3.5 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 active:scale-95 transition-all shadow-md">
          Start: Complete My Profile →
        </button>
      </div>
    </div>
  );

  // ── Profile complete — ready to submit ────────────────────────────────────
  if (state === 'pending') return (
    <div className="flex items-center justify-center min-h-[70vh] p-6 bg-gray-50">
      <div className="max-w-lg w-full bg-white rounded-2xl shadow-sm border border-gray-100 p-8 text-center">
        <div className="w-16 h-16 bg-green-50 rounded-full flex items-center justify-center mx-auto mb-5">
          <svg className="w-8 h-8 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <h2 className="text-xl font-bold text-gray-900 mb-2">Profile Complete!</h2>
        <p className="text-gray-500 text-sm mb-6">
          Great work! Now submit your profile for admin review to continue.
        </p>

        {/* Progress steps */}
        <div className="mb-6 p-4 bg-gray-50 rounded-xl text-left space-y-3">
          {[
            { n: 1, t: 'Profile completed', done: true, current: false },
            { n: 2, t: 'Submit for admin review', done: false, current: true },
            { n: 3, t: 'Wait for admin verification', done: false, current: false },
            { n: 4, t: 'Choose a subscription plan', done: false, current: false },
          ].map(s => (
            <div key={s.n} className="flex items-start gap-3">
              <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 mt-0.5 ${
                s.done ? 'bg-green-500 text-white' : s.current ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-500'
              }`}>
                {s.done ? '✓' : s.n}
              </div>
              <p className={`text-sm font-semibold mt-1 ${s.done ? 'text-green-700' : s.current ? 'text-blue-700' : 'text-gray-400'}`}>
                {s.t}
              </p>
            </div>
          ))}
        </div>

        {message && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{message}</div>
        )}
        <div className="space-y-3">
          <button onClick={handleSubmit} disabled={submitting}
            className="w-full px-6 py-3.5 bg-green-600 text-white font-bold rounded-xl hover:bg-green-700 active:scale-95 disabled:opacity-50 transition-all shadow-md flex items-center justify-center gap-2">
            {submitting ? (
              <><div className="animate-spin rounded-full h-5 w-5 border-2 border-white border-t-transparent" /> Submitting…</>
            ) : 'Submit for Admin Review →'}
          </button>
          <button onClick={() => navigate(profilePath)}
            className="w-full px-6 py-2.5 border border-gray-200 text-gray-600 rounded-xl hover:bg-gray-50 text-sm transition-all">
            Edit Profile First
          </button>
        </div>
      </div>
    </div>
  );

  // ── Submitted — waiting for admin ─────────────────────────────────────────
  return (
    <div className="flex items-center justify-center min-h-[70vh] p-6 bg-gray-50">
      <div className="max-w-lg w-full bg-white rounded-2xl shadow-sm border border-gray-100 p-8 text-center">
        <div className="w-16 h-16 bg-amber-50 rounded-full flex items-center justify-center mx-auto mb-5">
          <svg className="w-8 h-8 text-amber-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <h2 className="text-xl font-bold text-gray-900 mb-2">Under Review</h2>
        <p className="text-gray-500 text-sm mb-2">
          Your profile has been submitted and is under review by our admin team.
        </p>
        <p className="text-gray-400 text-xs mb-6">
          This usually takes 1-2 business days. You will receive an email notification once approved.
        </p>

        <div className="p-4 bg-amber-50 border border-amber-100 rounded-xl mb-5">
          <div className="flex items-center justify-center gap-2 mb-3">
            <div className="w-2 h-2 bg-amber-500 rounded-full animate-pulse" />
            <p className="text-sm font-semibold text-amber-800">Pending Admin Verification</p>
          </div>
          <p className="text-xs text-amber-700">
            Once approved you will be redirected to choose a subscription plan to unlock full access.
          </p>
        </div>

        {/* What happens next */}
        <div className="p-4 bg-blue-50 border border-blue-100 rounded-xl mb-5 text-left">
          <p className="text-xs font-bold text-blue-700 uppercase tracking-wide mb-2">What happens after approval:</p>
          <div className="space-y-2">
            {[
              { n: '1', t: 'Admin reviews your profile and documents' },
              { n: '2', t: 'You receive an email confirmation' },
              { n: '3', t: 'You choose a subscription plan' },
              { n: '4', t: 'Full platform access is unlocked' },
            ].map(s => (
              <div key={s.n} className="flex items-center gap-2">
                <div className="w-5 h-5 rounded-full bg-blue-200 text-blue-700 flex items-center justify-center text-xs font-bold flex-shrink-0">{s.n}</div>
                <p className="text-xs text-blue-800">{s.t}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="flex gap-3 justify-center">
          <button
            onClick={() => { setState('loading'); }}
            className="px-5 py-2.5 bg-blue-600 text-white rounded-xl hover:bg-blue-700 text-sm font-semibold transition-all"
          >
            🔄 Check Status
          </button>
          <button onClick={() => navigate(profilePath)}
            className="px-5 py-2.5 border border-gray-200 text-gray-600 rounded-xl hover:bg-gray-50 text-sm transition-all">
            View My Profile
          </button>
        </div>
      </div>
    </div>
  );
};

export default OnboardingGate;
