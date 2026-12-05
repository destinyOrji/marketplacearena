import React from 'react';
import ProviderSubscription from '../../../components/ProviderSubscription';

const Subscription: React.FC = () => (
  <ProviderSubscription
    role="ambulance"
    tokenKey="emergency_token"
    dashboardPath="/ambulance/dashboard"
    title="Ambulance Subscription Plans"
    description="Subscribe to receive emergency bookings, manage your fleet, set coverage areas, and grow your emergency response business."
  />
);

export default Subscription;
