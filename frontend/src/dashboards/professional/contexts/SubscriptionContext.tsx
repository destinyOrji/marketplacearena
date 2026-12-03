import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';

const API_URL = process.env.REACT_APP_API_URL || 'https://healthmarketarena.com/api';

interface SubscriptionState {
  loading:    boolean;
  hasActive:  boolean;
  planName:   string;
  features:   Record<string, boolean>;
  daysLeft:   number;
  refresh:    () => void;
}

const defaultState: SubscriptionState = {
  loading:   true,
  hasActive: false,
  planName:  '',
  features:  {},
  daysLeft:  0,
  refresh:   () => {},
};

const SubscriptionContext = createContext<SubscriptionState>(defaultState);

export const SubscriptionProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [state, setState] = useState<Omit<SubscriptionState, 'refresh'>>({
    loading:   true,
    hasActive: false,
    planName:  '',
    features:  {},
    daysLeft:  0,
  });

  const getToken = () =>
    localStorage.getItem('professionalToken') ||
    localStorage.getItem('authToken') || '';

  const load = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setState({ loading: false, hasActive: false, planName: '', features: {}, daysLeft: 0 });
      return;
    }
    try {
      const res  = await fetch(`${API_URL}/subscriptions/provider/status`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      const data = json?.data ?? {};
      const plan = data.plan ?? {};

      // features is { canCreateService: true, canVideoCall: false, ... }
      const rawFeatures = plan.features ?? {};
      const features: Record<string, boolean> = {};
      Object.entries(rawFeatures).forEach(([k, v]) => { features[k] = v === true; });

      setState({
        loading:   false,
        hasActive: !!data.hasActiveSubscription,
        planName:  data.subscription?.planName || data.subscription?.plan || 'Free Plan',
        features,
        daysLeft:  data.daysRemaining ?? 0,
      });
    } catch {
      // fail open — don't block the app on network error
      setState(s => ({ ...s, loading: false, hasActive: true }));
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <SubscriptionContext.Provider value={{ ...state, refresh: load }}>
      {children}
    </SubscriptionContext.Provider>
  );
};

export const useSubscription = () => useContext(SubscriptionContext);
