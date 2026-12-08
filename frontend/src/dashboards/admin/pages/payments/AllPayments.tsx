/**
 * Admin — Unified Payments Dashboard
 * Shows all money that has moved through the platform:
 *   service payments, subscriptions, emergency bookings, vacancy posting fees
 */
import React, { useState, useEffect, useCallback } from 'react';
import { authService } from '../../services/authService';

const API = process.env.REACT_APP_API_URL || 'https://healthmarketarena.com/api';
const getToken = () => authService.getAccessToken() || '';

const fmt = (n: number) =>
  '₦' + (n || 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const fmtDate = (d: string) =>
  new Date(d).toLocaleDateString('en-NG', { day: '2-digit', month: 'short', year: 'numeric' });

// ── colour helpers ────────────────────────────────────────────────────────────
const TYPE_META: Record<string, { label: string; bg: string; text: string; dot: string }> = {
  service:      { label: 'Service',      bg: 'bg-blue-100',   text: 'text-blue-700',   dot: 'bg-blue-500'   },
  subscription: { label: 'Subscription', bg: 'bg-purple-100', text: 'text-purple-700', dot: 'bg-purple-500' },
  emergency:    { label: 'Emergency',    bg: 'bg-red-100',    text: 'text-red-700',    dot: 'bg-red-500'    },
  vacancy:      { label: 'Vacancy Fee',  bg: 'bg-amber-100',  text: 'text-amber-700',  dot: 'bg-amber-500'  },
};
const ROLE_META: Record<string, { label: string; color: string }> = {
  'Patient':      { label: 'Patient',      color: 'bg-teal-100 text-teal-700'    },
  'Professional': { label: 'Professional', color: 'bg-blue-100 text-blue-700'    },
  'Hospital':     { label: 'Hospital',     color: 'bg-indigo-100 text-indigo-700' },
  'Ambulance':    { label: 'Ambulance',    color: 'bg-red-100 text-red-700'      },
  'Gym & Physio': { label: 'Gym & Physio', color: 'bg-orange-100 text-orange-700' },
};

// ── stat card ─────────────────────────────────────────────────────────────────
const StatCard: React.FC<{ label: string; value: string; sub?: string; color: string; icon: React.ReactNode }> = ({
  label, value, sub, color, icon,
}) => (
  <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 flex items-center gap-4">
    <div className={`w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 ${color}`}>
      {icon}
    </div>
    <div className="min-w-0">
      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">{label}</p>
      <p className="text-xl font-bold text-gray-900 truncate">{value}</p>
      {sub && <p className="text-xs text-gray-400 mt-0.5">{sub}</p>}
    </div>
  </div>
);

// ── breakdown row ─────────────────────────────────────────────────────────────
const BreakdownRow: React.FC<{ label: string; count: number; gross: number; platform: number; color: string }> = ({
  label, count, gross, platform, color,
}) => (
  <div className="flex items-center justify-between py-3 border-b border-gray-50 last:border-0">
    <div className="flex items-center gap-2">
      <span className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${color}`} />
      <span className="text-sm font-medium text-gray-700">{label}</span>
      <span className="text-xs text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">{count}</span>
    </div>
    <div className="flex items-center gap-6 text-sm">
      <span className="text-gray-700 font-medium w-28 text-right">{fmt(gross)}</span>
      <span className="text-green-600 font-semibold w-28 text-right">{fmt(platform)}</span>
    </div>
  </div>
);

// ── main component ────────────────────────────────────────────────────────────
const AllPayments: React.FC = () => {
  const [data, setData]           = useState<any>(null);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState('');
  const [search, setSearch]       = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');
  const [from, setFrom]           = useState('');
  const [to, setTo]               = useState('');
  const [page, setPage]           = useState(1);
  const PER_PAGE = 20;

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (from) params.set('from', from);
      if (to)   params.set('to',   to);
      const res  = await fetch(`${API}/admin/payments/overview?${params}`, {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.message || 'Failed to load');
      setData(json.data);
      setPage(1);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => { load(); }, [load]);

  // ── filtered + searched rows ─────────────────────────────────────────────
  const rows: any[] = data?.transactions || [];
  const filtered = rows.filter(r => {
    if (typeFilter !== 'all' && r.type !== typeFilter) return false;
    if (roleFilter !== 'all' && r.payerRole !== roleFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      if (
        !r.payer?.toLowerCase().includes(q) &&
        !r.payerEmail?.toLowerCase().includes(q) &&
        !r.provider?.toLowerCase().includes(q) &&
        !r.reference?.toLowerCase().includes(q) &&
        !r.label?.toLowerCase().includes(q)
      ) return false;
    }
    return true;
  });

  const totalPages = Math.ceil(filtered.length / PER_PAGE);
  const paged = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  const summary = data?.summary || {};
  const byType  = data?.byType  || {};
  const byRole  = data?.byRole  || {};

  return (
    <div className="space-y-6">

      {/* ── Page header ─────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Payments Overview</h1>
          <p className="text-sm text-gray-500 mt-0.5">All money flowing through the platform</p>
        </div>
        <button onClick={load}
          className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl transition-colors">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          Refresh
        </button>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">{error}</div>
      )}

      {/* ── Date filter ─────────────────────────────────────────────────── */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1">From</label>
            <input type="date" value={from} onChange={e => setFrom(e.target.value)}
              className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1">To</label>
            <input type="date" value={to} onChange={e => setTo(e.target.value)}
              className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
          </div>
          <button onClick={load}
            className="px-4 py-2 bg-gray-800 hover:bg-gray-900 text-white text-sm font-semibold rounded-lg transition-colors">
            Apply
          </button>
          {(from || to) && (
            <button onClick={() => { setFrom(''); setTo(''); }}
              className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-semibold rounded-lg transition-colors">
              Clear
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="animate-spin rounded-full h-12 w-12 border-4 border-blue-600 border-t-transparent" />
        </div>
      ) : (
        <>
          {/* ── Summary stat cards ─────────────────────────────────────── */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              label="Total Gross"
              value={fmt(summary.totalGross)}
              sub={`${summary.totalTransactions} transactions`}
              color="bg-blue-100"
              icon={<svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>}
            />
            <StatCard
              label="Platform Revenue"
              value={fmt(summary.totalPlatform)}
              sub={`${summary.platformPct}% commission`}
              color="bg-green-100"
              icon={<svg className="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>}
            />
            <StatCard
              label="Provider Net"
              value={fmt(summary.totalNet)}
              sub="After platform fee"
              color="bg-purple-100"
              icon={<svg className="w-6 h-6 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" /></svg>}
            />
            <StatCard
              label="Transactions"
              value={summary.totalTransactions?.toLocaleString() || '0'}
              sub="All time"
              color="bg-amber-100"
              icon={<svg className="w-6 h-6 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" /></svg>}
            />
          </div>

          {/* ── Breakdown panels ───────────────────────────────────────── */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

            {/* By payment type */}
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
              <h2 className="text-sm font-bold text-gray-700 uppercase tracking-wide mb-4">By Payment Type</h2>
              <div className="flex justify-between text-xs font-semibold text-gray-400 uppercase mb-2 px-0.5">
                <span>Type</span>
                <div className="flex gap-6">
                  <span className="w-28 text-right">Gross</span>
                  <span className="w-28 text-right">Platform</span>
                </div>
              </div>
              {Object.entries(TYPE_META).map(([key, meta]) => (
                <BreakdownRow
                  key={key}
                  label={meta.label}
                  count={byType[key]?.count || 0}
                  gross={byType[key]?.gross || 0}
                  platform={byType[key]?.platform || 0}
                  color={meta.dot}
                />
              ))}
            </div>

            {/* By user role */}
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
              <h2 className="text-sm font-bold text-gray-700 uppercase tracking-wide mb-4">By User Role</h2>
              <div className="flex justify-between text-xs font-semibold text-gray-400 uppercase mb-2 px-0.5">
                <span>Role</span>
                <div className="flex gap-6">
                  <span className="w-28 text-right">Paid</span>
                  <span className="w-28 text-right">Platform</span>
                </div>
              </div>
              {Object.entries(byRole).map(([role, stats]: any) => (
                <BreakdownRow
                  key={role}
                  label={role}
                  count={stats.count}
                  gross={stats.gross}
                  platform={stats.platform}
                  color={ROLE_META[role]?.color?.split(' ')[0].replace('bg-', 'bg-') || 'bg-gray-400'}
                />
              ))}
              {Object.keys(byRole).length === 0 && (
                <p className="text-sm text-gray-400 text-center py-4">No data</p>
              )}
            </div>
          </div>

          {/* ── Transactions table ─────────────────────────────────────── */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">

            {/* Table toolbar */}
            <div className="p-4 border-b border-gray-100 flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-48">
                <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <input
                  type="text"
                  placeholder="Search payer, provider, reference…"
                  value={search}
                  onChange={e => { setSearch(e.target.value); setPage(1); }}
                  className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>
              <select value={typeFilter} onChange={e => { setTypeFilter(e.target.value); setPage(1); }}
                className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none">
                <option value="all">All Types</option>
                <option value="service">Service Payments</option>
                <option value="subscription">Subscriptions</option>
                <option value="emergency">Emergency</option>
                <option value="vacancy">Vacancy Fees</option>
              </select>
              <select value={roleFilter} onChange={e => { setRoleFilter(e.target.value); setPage(1); }}
                className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none">
                <option value="all">All Roles</option>
                <option value="Patient">Patient</option>
                <option value="Professional">Professional</option>
                <option value="Hospital">Hospital</option>
                <option value="Ambulance">Ambulance</option>
                <option value="Gym & Physio">Gym & Physio</option>
              </select>
              <span className="text-xs text-gray-400 ml-auto">
                {filtered.length} record{filtered.length !== 1 ? 's' : ''}
              </span>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-100">
                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Date</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Type</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Payer</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Provider</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Reference</th>
                    <th className="text-right px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Gross</th>
                    <th className="text-right px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Platform</th>
                    <th className="text-right px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Provider Net</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {paged.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="text-center py-16 text-gray-400 text-sm">
                        No transactions found
                      </td>
                    </tr>
                  ) : paged.map((row: any) => {
                    const tm = TYPE_META[row.type] || TYPE_META.service;
                    const rm = ROLE_META[row.payerRole];
                    return (
                      <tr key={row.id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-4 py-3 whitespace-nowrap text-gray-500 text-xs">{fmtDate(row.date)}</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full ${tm.bg} ${tm.text}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${tm.dot}`} />
                            {tm.label}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-gray-900 truncate max-w-[140px]">{row.payer}</div>
                          {row.payerEmail && <div className="text-xs text-gray-400 truncate max-w-[140px]">{row.payerEmail}</div>}
                          {rm && (
                            <span className={`inline-block text-xs font-semibold px-2 py-0.5 rounded-full mt-0.5 ${rm.color}`}>
                              {rm.label}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-gray-700 truncate max-w-[130px]">{row.provider}</td>
                        <td className="px-4 py-3">
                          <span className="text-xs font-mono text-gray-400 bg-gray-100 px-2 py-0.5 rounded">
                            {row.reference ? row.reference.slice(0, 20) + (row.reference.length > 20 ? '…' : '') : '—'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-gray-900 whitespace-nowrap">{fmt(row.gross)}</td>
                        <td className="px-4 py-3 text-right font-bold text-green-600 whitespace-nowrap">{fmt(row.platform)}</td>
                        <td className="px-4 py-3 text-right text-gray-600 whitespace-nowrap">{fmt(row.net)}</td>
                      </tr>
                    );
                  })}
                </tbody>
                {/* Table footer totals */}
                {filtered.length > 0 && (
                  <tfoot>
                    <tr className="bg-gray-50 border-t-2 border-gray-200 font-bold">
                      <td colSpan={5} className="px-4 py-3 text-sm text-gray-700">
                        Totals ({filtered.length} records)
                      </td>
                      <td className="px-4 py-3 text-right text-gray-900 whitespace-nowrap">
                        {fmt(filtered.reduce((s: number, r: any) => s + r.gross, 0))}
                      </td>
                      <td className="px-4 py-3 text-right text-green-700 whitespace-nowrap">
                        {fmt(filtered.reduce((s: number, r: any) => s + r.platform, 0))}
                      </td>
                      <td className="px-4 py-3 text-right text-gray-700 whitespace-nowrap">
                        {fmt(filtered.reduce((s: number, r: any) => s + r.net, 0))}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="px-4 py-3 border-t border-gray-100 flex items-center justify-between text-sm">
                <span className="text-gray-500">
                  Page {page} of {totalPages}
                </span>
                <div className="flex gap-2">
                  <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
                    className="px-3 py-1.5 border border-gray-200 rounded-lg text-gray-600 disabled:opacity-40 hover:bg-gray-50 transition-colors">
                    ← Prev
                  </button>
                  <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}
                    className="px-3 py-1.5 border border-gray-200 rounded-lg text-gray-600 disabled:opacity-40 hover:bg-gray-50 transition-colors">
                    Next →
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default AllPayments;
