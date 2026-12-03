/**
 * FeatureGuard — wraps a route and checks if the user's active plan
 * includes the required feature flag. If not, shows an upgrade modal
 * instead of the page content.
 *
 * Usage:
 *   <FeatureGuard feature="canCreateService">
 *     <MyServices />
 *   </FeatureGuard>
 */
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

const API_URL = process.env.REACT_APP_API_URL || 'https://healthmarketarena.com/api';

interface Props {
  feature: string;
  children: React.ReactNode;
  featureName?: string; // human-readable name shown in the modal
}

const FeatureGuard: React.FC<Props> = ({ feature, children, featureName }) => {
  const navigate  = useNavigate();
  const [allowed,  setAllowed]  = useState<boolean | null>(null); // null = loading
  const [planName, setPlanName] = useState('');

  const getToken = () =>
    localStorage.getItem('professionalToken') ||
    localStorage.getItem('authToken') || '';

  useEffect(() => {
    const token = getToken();
    if (!token) { setAllowed(false); return; }

    fetch(`${API_URL}/subscriptions/provider/status`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(r => r.json())
      .then(json => {
        const data = json?.data ?? {};
        const sub  = data.subscription;
        setPlanName(sub?.planName || sub?.plan || 'your current plan');

        // If no active subscription → feature not available
        if (!data.hasActiveSubscription) { setAllowed(false); return; }

        // Get features from the plan — could be array of strings or object map
        const features = data.plan?.features ?? {};

        // Check if feature is enabled
        const enabled =
          Array.isArray(features)
            ? features.some((f: string) => f.toLowerCase().replace(/\s/g, '') === feature.toLowerCase())
            : features[feature] === true;

        setAllowed(enabled);
      })
      .catch(() => setAllowed(true)); // fail open on network error
  }, [feature]);

  // Loading state
  if (allowed === null) return (
    <div className="flex items-center justify-center h-64">
      <div className="animate-spin rounded-full h-10 w-10 border-4 border-blue-600 border-t-transparent" />
    </div>
  );

  // Feature allowed — render children
  if (allowed) return <>{children}</>;

  // Feature NOT in plan — show upgrade wall
  const displayName = featureName || feature
    .replace(/^can/, '')
    .replace(/([A-Z])/g, ' $1')
    .trim();

  return (
    <div className="flex items-center justify-center min-h-[60vh] p-6">
      <div className="max-w-md w-full text-center">
        {/* Lock icon */}
        <div className="w-20 h-20 bg-amber-50 rounded-full flex items-center justify-center mx-auto mb-5">
          <svg className="w-10 h-10 text-amber-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
          </svg>
        </div>

        <h2 className="text-xl font-bold text-gray-900 mb-2">
          Upgrade to unlock {displayName}
        </h2>
        <p className="text-gray-500 text-sm mb-1">
          <strong className="text-gray-700 capitalize">{displayName}</strong> is not included in <strong>{planName}</strong>.
        </p>
        <p className="text-gray-400 text-sm mb-6">
          Upgrade your plan to access this feature and more.
        </p>

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button
            onClick={() => navigate('/professional/subscription')}
            className="px-6 py-3 bg-blue-600 text-white font-semibold rounded-xl hover:bg-blue-700 active:scale-95 transition-all shadow-md"
          >
            🚀 View Plans & Upgrade
          </button>
          <button
            onClick={() => navigate('/professional/dashboard')}
            className="px-6 py-3 border border-gray-300 text-gray-700 font-medium rounded-xl hover:bg-gray-50 transition-all"
          >
            ← Back to Dashboard
          </button>
        </div>

        {/* Features teaser */}
        <div className="mt-8 p-4 bg-blue-50 border border-blue-100 rounded-xl text-left">
          <p className="text-xs font-semibold text-blue-700 uppercase tracking-wide mb-2">
            Unlock with a higher plan:
          </p>
          <ul className="space-y-1.5 text-sm text-blue-800">
            {[
              'Create unlimited services',
              'Apply for hospital job vacancies',
              'Video & phone consultations',
              'Patient records access',
              'Advanced analytics',
            ].map(item => (
              <li key={item} className="flex items-center gap-2">
                <svg className="w-4 h-4 text-blue-500 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                </svg>
                {item}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};

export default FeatureGuard;
