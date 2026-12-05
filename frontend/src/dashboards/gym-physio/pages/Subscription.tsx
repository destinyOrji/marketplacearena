import React from 'react';
import ProviderSubscription from '../../../components/ProviderSubscription';

const Subscription: React.FC = () => (
  <ProviderSubscription
    role="gym-physio"
    tokenKey="gymPhysioToken"
    dashboardPath="/gym-physio/dashboard"
    title="Gym & Physio Subscription Plans"
    description="Subscribe to unlock unlimited services, client records, session management, and grow your business with premium features."
  />
);

export default Subscription;
