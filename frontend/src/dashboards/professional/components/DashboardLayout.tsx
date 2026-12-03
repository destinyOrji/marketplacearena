// Dashboard Layout Component
import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import Header from './Header';
import Sidebar from './Sidebar';
import ErrorBoundary from './ErrorBoundary';
import IncomingCallBanner from '../../../components/IncomingCallBanner';
import { SubscriptionProvider } from '../contexts/SubscriptionContext';

interface DashboardLayoutProps {
  children?: React.ReactNode;
}

const DashboardLayout: React.FC<DashboardLayoutProps> = ({ children }) => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const toggleSidebar = () => setIsSidebarOpen(!isSidebarOpen);
  const closeSidebar  = () => setIsSidebarOpen(false);

  return (
    <SubscriptionProvider>
      <div className="min-h-screen bg-gray-50">
        <IncomingCallBanner />
        <Sidebar isOpen={isSidebarOpen} onClose={closeSidebar} />
        {isSidebarOpen && (
          <div className="fixed inset-0 bg-black bg-opacity-50 z-40 lg:hidden" onClick={closeSidebar} />
        )}
        <div className="lg:pl-64">
          <Header onToggleSidebar={toggleSidebar} />
          <main className="p-4 md:p-6 lg:p-8">
            <div className="max-w-7xl mx-auto">
              <ErrorBoundary>
                {children || <Outlet />}
              </ErrorBoundary>
            </div>
          </main>
        </div>
      </div>
    </SubscriptionProvider>
  );
};

export default DashboardLayout;
