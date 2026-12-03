import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useSubscription } from '../contexts/SubscriptionContext';
import {
  FiHome, FiPackage, FiBriefcase, FiFileText, FiCheckCircle,
  FiCalendar, FiClipboard, FiClock, FiDollarSign, FiBarChart2,
  FiSettings, FiLogOut, FiX, FiLock,
} from 'react-icons/fi';

interface NavItem {
  id:      string;
  label:   string;
  icon:    React.ComponentType<{ className?: string }>;
  path:    string;
  feature?: string; // feature flag key — undefined = always accessible
}

interface SidebarProps {
  isOpen:  boolean;
  onClose: () => void;
}

const navItems: NavItem[] = [
  { id: 'dashboard',       label: 'Dashboard',          icon: FiHome,        path: '/professional/dashboard' },
  { id: 'services',        label: 'My Services',         icon: FiPackage,     path: '/professional/services',        feature: 'canCreateService' },
  { id: 'jobs',            label: 'Browse Jobs',         icon: FiBriefcase,   path: '/professional/jobs',            feature: 'canApplyForJobs' },
  { id: 'applications',    label: 'My Applications',     icon: FiFileText,    path: '/professional/applications',    feature: 'canApplyForJobs' },
  { id: 'approved-jobs',   label: 'Approved Jobs',       icon: FiCheckCircle, path: '/professional/approved-jobs',   feature: 'canApplyForJobs' },
  { id: 'appointments',    label: 'Appointments',        icon: FiCalendar,    path: '/professional/appointments',    feature: 'canAcceptAppointments' },
  { id: 'patient-records', label: 'Patient Records',     icon: FiClipboard,   path: '/professional/patient-records', feature: 'canViewPatientRecords' },
  { id: 'schedule',        label: 'Schedule',            icon: FiClock,       path: '/professional/schedule',        feature: 'canManageSchedule' },
  { id: 'payments',        label: 'Payments & Earnings', icon: FiDollarSign,  path: '/professional/payments',        feature: 'canReceivePayments' },
  { id: 'analytics',       label: 'Analytics',           icon: FiBarChart2,   path: '/professional/analytics',       feature: 'canViewAnalytics' },
  { id: 'settings',        label: 'Settings',            icon: FiSettings,    path: '/professional/settings' },
];

const Sidebar: React.FC<SidebarProps> = ({ isOpen, onClose }) => {
  const location = useLocation();
  const { professional, logout } = useAuth();
  const { features, hasActive, planName } = useSubscription();

  const isActive = (path: string) =>
    location.pathname === path || location.pathname.startsWith(path + '/');

  const isLocked = (item: NavItem): boolean => {
    if (!item.feature) return false;
    if (!hasActive) return true;
    return features[item.feature] !== true;
  };

  const handleLogout = async () => { await logout(); };

  const initials = professional?.fullName
    ? professional.fullName.split(' ').map((w: string) => w[0]).slice(0, 2).join('').toUpperCase()
    : 'P';

  return (
    <>
      {isOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-40 lg:hidden" onClick={onClose} />
      )}

      <aside className={`fixed inset-y-0 left-0 z-50 w-64 bg-white shadow-lg flex flex-col
        transform transition-transform duration-300 ease-in-out lg:translate-x-0
        ${isOpen ? 'translate-x-0' : '-translate-x-full'}`}>

        {/* Header */}
        <div className="flex h-16 items-center justify-between px-6 border-b flex-shrink-0">
          <h1 className="text-xl font-bold text-blue-600">Pro Portal</h1>
          <button onClick={onClose} className="lg:hidden p-1 rounded-md text-gray-500 hover:bg-gray-100">
            <FiX className="h-5 w-5" />
          </button>
        </div>

        {/* Profile card */}
        <div className="px-4 py-3 border-b flex-shrink-0">
          <div className="flex items-center gap-3">
            {professional?.profilePhoto ? (
              <img src={professional.profilePhoto} alt={professional.fullName}
                className="w-9 h-9 rounded-full object-cover flex-shrink-0" />
            ) : (
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center flex-shrink-0">
                <span className="text-white text-sm font-semibold">{initials}</span>
              </div>
            )}
            <div className="min-w-0">
              <p className="text-sm font-semibold text-gray-900 truncate">
                {professional?.fullName || 'Professional'}
              </p>
              <p className="text-xs text-gray-500 truncate capitalize">
                {professional?.specialization?.[0] || 'Healthcare Provider'}
              </p>
            </div>
          </div>
          {/* Plan badge */}
          {planName && (
            <div className="mt-2 inline-flex items-center gap-1 px-2 py-0.5 bg-blue-50 border border-blue-100 rounded-full">
              <span className="w-1.5 h-1.5 bg-blue-500 rounded-full" />
              <span className="text-xs text-blue-600 font-medium truncate max-w-[140px]">{planName}</span>
            </div>
          )}
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
          {navItems.map(item => {
            const Icon   = item.icon;
            const active = isActive(item.path);
            const locked = isLocked(item);

            return (
              <Link
                key={item.id}
                to={item.path}
                onClick={onClose}
                className={`flex items-center px-3 py-2 text-sm font-medium rounded-md transition-colors group ${
                  active
                    ? 'bg-blue-50 text-blue-600'
                    : locked
                    ? 'text-gray-400 hover:bg-amber-50 hover:text-amber-600'
                    : 'text-gray-700 hover:bg-gray-50 hover:text-gray-900'
                }`}
                title={locked ? `Upgrade to unlock ${item.label}` : item.label}
              >
                <Icon className={`mr-3 h-5 w-5 flex-shrink-0 ${
                  active  ? 'text-blue-600' :
                  locked  ? 'text-gray-300' :
                            'text-gray-400'
                }`} />

                <span className="flex-1 truncate">{item.label}</span>

                {locked && (
                  <FiLock className="h-3.5 w-3.5 text-amber-400 flex-shrink-0 ml-1 group-hover:text-amber-500" />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Logout */}
        <div className="border-t px-3 py-4 flex-shrink-0">
          <button onClick={handleLogout}
            className="flex w-full items-center px-3 py-2 text-sm font-medium text-gray-700 rounded-md hover:bg-gray-50 hover:text-gray-900 transition-colors">
            <FiLogOut className="mr-3 h-5 w-5 text-gray-400" />
            Logout
          </button>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
