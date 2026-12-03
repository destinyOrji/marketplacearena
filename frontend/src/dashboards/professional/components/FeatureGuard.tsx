import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useSubscription } from '../contexts/SubscriptionContext';

interface Props {
  feature:     string;
  featureName?: string;
  children:    React.ReactNode;
}

const FeatureGuard: React.FC<Props> = ({ feature, featureName, children }) => {
  const navigate = useNavigate();
  const { loading, hasActive, features, planName } = useSubscription();

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="animate-spin rounded-full h-10 w-10 border-4 border-blue-600 border-t-transparent" />
    </div>
  );

  const allowed = hasActive && features[feature] === true;

  if (allowed) return <>{children}</>;

  const displayName = featureName ||
    feature.replace(/^can/, '').replace(/([A-Z])/g, ' $1').trim();

  return (
    <div className="flex items-center justify-center min-h-[70vh] p-6 bg-gray-50">
      <div className="max-w-lg w-full bg-white rounded-2xl shadow-sm border border-gray-100 p-8 text-center">

        <div className="w-20 h-20 bg-gradient-to-br from-amber-50 to-orange-50 rounded-full flex items-center justify-center mx-auto mb-6 border-2 border-amber-100">
          <svg className="w-10 h-10 text-amber-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
          </svg>
        </div>

        <h2 className="text-2xl font-bold text-gray-900 mb-2">
          Unlock {displayName}
        </h2>

        <p className="text-gray-500 text-sm mb-1">
          Your current plan — <span className="font-semibold text-gray-800">{planName}</span> — does not include this feature.
        </p>
        <p className="text-gray-400 text-sm mb-7">
          Upgrade to get access to <strong className="text-gray-600">{displayName}</strong> and more professional tools.
        </p>

        <div className="flex flex-col sm:flex-row gap-3 justify-center mb-7">
          <button
            onClick={() => navigate('/professional/subscription')}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-blue-600 text-white font-semibold rounded-xl hover:bg-blue-700 active:scale-95 transition-all shadow-md shadow-blue-200"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
            View Plans & Upgrade
          </button>
          <button
            onClick={() => navigate('/professional/dashboard')}
            className="px-6 py-3 border border-gray-200 text-gray-600 font-medium rounded-xl hover:bg-gray-50 transition-all"
          >
            Back to Dashboard
          </button>
        </div>

        <div className="p-4 bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-100 rounded-xl text-left">
          <p className="text-xs font-bold text-blue-700 uppercase tracking-wider mb-3">
            Available on higher plans:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {[
              { icon: '🛠️', text: 'Create unlimited services' },
              { icon: '💼', text: 'Apply for hospital jobs' },
              { icon: '📹', text: 'Video & phone consultations' },
              { icon: '📋', text: 'Patient records access' },
              { icon: '📅', text: 'Full schedule management' },
              { icon: '📊', text: 'Advanced analytics' },
            ].map(item => (
              <div key={item.text} className="flex items-center gap-2 text-sm text-blue-800">
                <span>{item.icon}</span>
                <span>{item.text}</span>
              </div>
            ))}
          </div>
        </div>

      </div>
    </div>
  );
};

export default FeatureGuard;
