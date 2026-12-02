/**
 * Organisation Settings
 * Platform identity — name, logo, contact info, address, social links, legal details.
 */
import React, { useState, useEffect } from 'react';
import { authService } from '../../services/authService';
import axios from 'axios';
import { toast } from 'react-toastify';

const API = process.env.REACT_APP_API_URL || 'https://healthmarketarena.com/api';

const ic = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500';
const lc = 'block text-sm font-medium text-gray-700 mb-1';

const OrganisationSettings: React.FC = () => {
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({
    platformName:    'Health Market Arena',
    tagline:         'Your health, our marketplace',
    supportEmail:    'support@healthmarketarena.com',
    supportPhone:    '',
    website:         'https://healthmarketarena.com',
    address:         '',
    city:            '',
    state:           '',
    country:         'Nigeria',
    rcNumber:        '',          // Company registration number
    vatNumber:       '',
    facebook:        '',
    twitter:         '',
    instagram:       '',
    linkedin:        '',
    maintenanceMode: false,
    registrationEnabled: true,
    commissionRate:  10,         // platform fee %
    currency:        'NGN',
  });

  const headers = () => ({ headers: { Authorization: `Bearer ${authService.getAccessToken()}` } });

  useEffect(() => {
    // Load from backend settings endpoint
    axios.get(`${API}/admin/settings/system`, headers())
      .then(res => {
        const d = res.data?.data || {};
        setForm(f => ({
          ...f,
          platformName:        d.platform_name    || d.platformName    || f.platformName,
          tagline:             d.tagline                               || f.tagline,
          supportEmail:        d.support_email    || d.supportEmail    || f.supportEmail,
          supportPhone:        d.support_phone    || d.supportPhone    || f.supportPhone,
          website:             d.website                               || f.website,
          address:             d.address                               || f.address,
          city:                d.city                                  || f.city,
          state:               d.state                                 || f.state,
          country:             d.country                               || f.country,
          rcNumber:            d.rc_number        || d.rcNumber        || f.rcNumber,
          vatNumber:           d.vat_number       || d.vatNumber       || f.vatNumber,
          facebook:            d.social?.facebook || d.facebook        || f.facebook,
          twitter:             d.social?.twitter  || d.twitter         || f.twitter,
          instagram:           d.social?.instagram|| d.instagram       || f.instagram,
          linkedin:            d.social?.linkedin || d.linkedin        || f.linkedin,
          maintenanceMode:     d.maintenance_mode ?? f.maintenanceMode,
          registrationEnabled: d.registration_enabled ?? f.registrationEnabled,
          commissionRate:      d.commission_rate  || d.commissionRate  || f.commissionRate,
          currency:            d.currency                              || f.currency,
        }));
      })
      .catch(() => {/* use defaults */})
      .finally(() => setLoading(false));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k: keyof typeof form, v: any) => setForm(f => ({ ...f, [k]: v }));

  const handleSave = async () => {
    setSaving(true);
    try {
      await axios.put(`${API}/admin/settings/system`, {
        platform_name:        form.platformName,
        tagline:              form.tagline,
        support_email:        form.supportEmail,
        support_phone:        form.supportPhone,
        website:              form.website,
        address:              form.address,
        city:                 form.city,
        state:                form.state,
        country:              form.country,
        rc_number:            form.rcNumber,
        vat_number:           form.vatNumber,
        social: {
          facebook:  form.facebook,
          twitter:   form.twitter,
          instagram: form.instagram,
          linkedin:  form.linkedin,
        },
        maintenance_mode:     form.maintenanceMode,
        registration_enabled: form.registrationEnabled,
        commission_rate:      form.commissionRate,
        currency:             form.currency,
      }, headers());
      toast.success('Organisation settings saved');
    } catch {
      toast.error('Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return (
    <div className="flex justify-center items-center h-32">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
    </div>
  );

  return (
    <div className="space-y-8">

      {/* Platform Identity */}
      <section>
        <h3 className="text-base font-semibold text-gray-900 mb-4 pb-2 border-b border-gray-100">
          🏢 Platform Identity
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className={lc}>Platform Name</label>
            <input className={ic} value={form.platformName} onChange={e => set('platformName', e.target.value)} />
          </div>
          <div>
            <label className={lc}>Tagline</label>
            <input className={ic} value={form.tagline} onChange={e => set('tagline', e.target.value)} placeholder="Your health, our marketplace" />
          </div>
          <div>
            <label className={lc}>Website URL</label>
            <input className={ic} value={form.website} onChange={e => set('website', e.target.value)} />
          </div>
          <div>
            <label className={lc}>Default Currency</label>
            <select className={ic} value={form.currency} onChange={e => set('currency', e.target.value)}>
              <option value="NGN">NGN — Nigerian Naira</option>
              <option value="USD">USD — US Dollar</option>
              <option value="GBP">GBP — British Pound</option>
              <option value="EUR">EUR — Euro</option>
            </select>
          </div>
          <div>
            <label className={lc}>Platform Commission Rate (%)</label>
            <input type="number" min="0" max="100" className={ic} value={form.commissionRate}
              onChange={e => set('commissionRate', parseFloat(e.target.value) || 0)} />
            <p className="text-xs text-gray-400 mt-1">Percentage deducted from provider earnings</p>
          </div>
        </div>
      </section>

      {/* Contact Info */}
      <section>
        <h3 className="text-base font-semibold text-gray-900 mb-4 pb-2 border-b border-gray-100">
          📞 Contact Information
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className={lc}>Support Email</label>
            <input type="email" className={ic} value={form.supportEmail} onChange={e => set('supportEmail', e.target.value)} />
          </div>
          <div>
            <label className={lc}>Support Phone</label>
            <input className={ic} value={form.supportPhone} onChange={e => set('supportPhone', e.target.value)} placeholder="+234 800 000 0000" />
          </div>
        </div>
      </section>

      {/* Address */}
      <section>
        <h3 className="text-base font-semibold text-gray-900 mb-4 pb-2 border-b border-gray-100">
          📍 Business Address
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className={lc}>Street Address</label>
            <input className={ic} value={form.address} onChange={e => set('address', e.target.value)} />
          </div>
          <div>
            <label className={lc}>City</label>
            <input className={ic} value={form.city} onChange={e => set('city', e.target.value)} />
          </div>
          <div>
            <label className={lc}>State</label>
            <input className={ic} value={form.state} onChange={e => set('state', e.target.value)} />
          </div>
          <div>
            <label className={lc}>Country</label>
            <input className={ic} value={form.country} onChange={e => set('country', e.target.value)} />
          </div>
        </div>
      </section>

      {/* Legal */}
      <section>
        <h3 className="text-base font-semibold text-gray-900 mb-4 pb-2 border-b border-gray-100">
          📋 Legal & Registration
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className={lc}>RC Number (CAC)</label>
            <input className={ic} value={form.rcNumber} onChange={e => set('rcNumber', e.target.value)} placeholder="RC 1234567" />
          </div>
          <div>
            <label className={lc}>VAT / Tax Number</label>
            <input className={ic} value={form.vatNumber} onChange={e => set('vatNumber', e.target.value)} placeholder="Optional" />
          </div>
        </div>
      </section>

      {/* Social Media */}
      <section>
        <h3 className="text-base font-semibold text-gray-900 mb-4 pb-2 border-b border-gray-100">
          🌐 Social Media
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            { key: 'facebook',  label: 'Facebook',  placeholder: 'https://facebook.com/yourpage' },
            { key: 'twitter',   label: 'Twitter / X',placeholder: 'https://twitter.com/yourhandle' },
            { key: 'instagram', label: 'Instagram',  placeholder: 'https://instagram.com/yourpage' },
            { key: 'linkedin',  label: 'LinkedIn',   placeholder: 'https://linkedin.com/company/yourname' },
          ].map(({ key, label, placeholder }) => (
            <div key={key}>
              <label className={lc}>{label}</label>
              <input className={ic} value={(form as any)[key]} onChange={e => set(key as any, e.target.value)} placeholder={placeholder} />
            </div>
          ))}
        </div>
      </section>

      {/* Platform Flags */}
      <section>
        <h3 className="text-base font-semibold text-gray-900 mb-4 pb-2 border-b border-gray-100">
          ⚙️ Platform Flags
        </h3>
        <div className="space-y-3">
          <label className="flex items-center gap-3 cursor-pointer">
            <input type="checkbox" checked={form.maintenanceMode}
              onChange={e => set('maintenanceMode', e.target.checked)}
              className="w-4 h-4 text-blue-600 rounded" />
            <div>
              <p className="text-sm font-medium text-gray-900">Maintenance Mode</p>
              <p className="text-xs text-gray-400">Shows a maintenance page to all non-admin visitors</p>
            </div>
          </label>
          <label className="flex items-center gap-3 cursor-pointer">
            <input type="checkbox" checked={form.registrationEnabled}
              onChange={e => set('registrationEnabled', e.target.checked)}
              className="w-4 h-4 text-blue-600 rounded" />
            <div>
              <p className="text-sm font-medium text-gray-900">Registration Enabled</p>
              <p className="text-xs text-gray-400">Allow new users to sign up. Uncheck to freeze registrations.</p>
            </div>
          </label>
        </div>
      </section>

      {/* Save */}
      <div className="flex justify-end pt-2">
        <button onClick={handleSave} disabled={saving}
          className="flex items-center gap-2 px-6 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 font-medium text-sm">
          {saving ? (
            <><div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent" /> Saving…</>
          ) : (
            '💾 Save Organisation Settings'
          )}
        </button>
      </div>
    </div>
  );
};

export default OrganisationSettings;
