/**
 * Admin Settings — tabbed hub for all settings sections
 */
import React, { useState } from 'react';
import {
  FiSettings, FiMail, FiCreditCard, FiUsers,
  FiLock, FiFileText, FiPackage, FiGlobe,
} from 'react-icons/fi';
import SystemSettings      from './SystemSettings';
import OrganisationSettings from './OrganisationSettings';
import EmailTemplates      from './EmailTemplates';
import PaymentSettings     from './PaymentSettings';
import Plans               from './Plans';
import AdminUsers          from './AdminUsers';
import RolesPermissions    from './RolesPermissions';
import AuditLogs           from './AuditLogs';
import { useAdminAuth }    from '../../contexts/AdminAuthContext';

type TabType = 'organisation' | 'system' | 'plans' | 'email' | 'payment' | 'admins' | 'roles' | 'audit';

const Settings: React.FC = () => {
  const { admin } = useAdminAuth();
  const isSuperAdmin = admin?.role === 'super_admin';

  const [activeTab, setActiveTab] = useState<TabType>('organisation');

  const allTabs: { id: TabType; label: string; icon: React.ComponentType<any>; superAdminOnly: boolean }[] = [
    { id: 'organisation', label: 'Organisation',      icon: FiGlobe,      superAdminOnly: false },
    { id: 'system',       label: 'System',            icon: FiSettings,   superAdminOnly: false },
    { id: 'plans',        label: 'Subscription Plans',icon: FiPackage,    superAdminOnly: true  },
    { id: 'payment',      label: 'Payment',           icon: FiCreditCard, superAdminOnly: false },
    { id: 'email',        label: 'Email Templates',   icon: FiMail,       superAdminOnly: false },
    { id: 'admins',       label: 'Admin Users',       icon: FiUsers,      superAdminOnly: true  },
    { id: 'roles',        label: 'Roles & Permissions',icon: FiLock,      superAdminOnly: true  },
    { id: 'audit',        label: 'Audit Logs',        icon: FiFileText,   superAdminOnly: false },
  ];

  const tabs = allTabs.filter(t => !t.superAdminOnly || isSuperAdmin);

  const renderTabContent = () => {
    switch (activeTab) {
      case 'organisation': return <OrganisationSettings />;
      case 'system':       return <SystemSettings />;
      case 'plans':        return <Plans />;
      case 'payment':      return <PaymentSettings />;
      case 'email':        return <EmailTemplates />;
      case 'admins':       return <AdminUsers />;
      case 'roles':        return <RolesPermissions />;
      case 'audit':        return <AuditLogs />;
      default:             return <OrganisationSettings />;
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
        <p className="text-sm text-gray-500 mt-0.5">Manage your platform configuration</p>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100">
        {/* Tab bar */}
        <div className="border-b border-gray-200 overflow-x-auto">
          <nav className="flex -mb-px min-w-max">
            {tabs.map(tab => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2 px-5 py-4 text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${
                    activeTab === tab.id
                      ? 'border-blue-500 text-blue-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Tab content */}
        <div className="p-6">{renderTabContent()}</div>
      </div>
    </div>
  );
};

export default Settings;
