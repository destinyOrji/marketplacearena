/**
 * Admin — Unified Payments Dashboard
 * Clicking any stat card opens a detailed drill-down modal.
 */
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { authService } from '../../services/authService';

const API     = process.env.REACT_APP_API_URL || 'https://healthmarketarena.com/api';
const getToken = () => authService.getAccessToken() || '';

const fmt = (n: number) =>
  '₦' + (n || 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const fmtDate = (d: string) =>
  new Date(d).toLocaleDateString('en-NG', { day: '2-digit', month: 'short', year: 'numeric' });

const TYPE_META: Record<string, { label: string; bg: string; text: string; dot: string }> = {
  service:      { label: 'Service',      bg: 'bg-blue-100',   text: 'text-blue-700',   dot: 'bg-blue-500'   },
  subscription: { label: 'Subscription', bg: 'bg-purple-100', text: 'text-purple-700', dot: 'bg-purple-500' },
  emergency:    { label: 'Emergency',    bg: 'bg-red-100',    text: 'text-red-700',    dot: 'bg-red-500'    },
  vacancy:      { label: 'Vacancy Fee',  bg: 'bg-amber-100',  text: 'text-amber-700',  dot: 'bg-amber-500'  },
};
const ROLE_META: Record<string, { label: string; color: string }> = {
  'Patient':      { label: 'Patient',      color: 'bg-teal-100 text-teal-700'     },
  'Professional': { label: 'Professional', color: 'bg-blue-100 text-blue-700'     },
  'Hospital':     { label: 'Hospital',     color: 'bg-indigo-100 text-indigo-700' },
  'Ambulance':    { label: 'Ambulance',    color: 'bg-red-100 text-red-700'       },
  'Gym & Physio': { label: 'Gym & Physio', color: 'bg-orange-100 text-orange-700' },
};

// ─────────────────────────────────────────────────────────────────────────────
// Modal types
// ─────────────────────────────────────────────────────────────────────────────
type ModalKind = 'gross' | 'platform' | 'net' | 'transactions' | null;

interface ModalData {
  kind: ModalKind;
  transactions: any[];
  summary: any;
  byType: any;
  byRole: any;
}

// ─────────────────────────────────────────────────────────────────────────────
// Detail Modal
// ─────────────────────────────────────────────────────────────────────────────
const DetailModal: React.FC<{ modal: ModalData; onClose: () => void }> = ({ modal, onClose }) => {
  const ref = useRef<HTMLDivElement>(null);

  // close on Escape or outside click
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const { kind, transactions, summary, byType, byRole } = modal;

  // ── Titles & accent per card ───────────────────────────────────────────
  const config: Record<NonNullable<ModalKind>, {
    title: string; sub: string; accentBg: string; accentText: string; mainValue: string; mainLabel: string;
  }> = {
    gross: {
      title: 'Total Gross Breakdown',
      sub: 'All money paid into the platform',
      accentBg: 'bg-blue-600', accentText: 'text-blue-600',
      mainValue: fmt(summary.totalGross),
      mainLabel: `${summary.totalTransactions} transactions`,
    },
    platform: {
      title: 'Platform Revenue Breakdown',
      sub: `Platform keeps ${summary.platformPct}% commission on services + 100% of subscriptions & vacancy fees`,
      accentBg: 'bg-green-600', accentText: 'text-green-600',
      mainValue: fmt(summary.totalPlatform),
      mainLabel: `${summary.platformPct}% commission rate`,
    },
    net: {
      title: 'Provider Net Breakdown',
      sub: 'What providers receive after platform commission',
      accentBg: 'bg-purple-600', accentText: 'text-purple-600',
      mainValue: fmt(summary.totalNet),
      mainLabel: `${100 - (summary.platformPct || 10)}% provider share`,
    },
    transactions: {
      title: 'Transaction Count Breakdown',
      sub: 'Number of completed payment transactions by type and role',
      accentBg: 'bg-amber-500', accentText: 'text-amber-600',
      mainValue: (summary.totalTransactions || 0).toLocaleString(),
      mainLabel: 'total transactions',
    },
  };
  const cfg = config[kind!];

  // ── Which rows to show in the transactions preview ──────────────────────
  const previewRows = transactions
    .filter(r => {
      if (kind === 'net')  return r.net > 0;
      if (kind === 'platform') return r.platform > 0;
      return true;
    })
    .slice(0, 10);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.55)' }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        ref={ref}
        className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className={`${cfg.accentBg} px-6 py-5 flex items-start justify-between flex-shrink-0`}>
          <div>
            <h2 className="text-xl font-bold text-white">{cfg.title}</h2>
            <p className="text-white/70 text-sm mt-0.5">{cfg.sub}</p>
          </div>
          <button onClick={onClose}
            className="ml-4 w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition-colors flex-shrink-0">
            <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="overflow-y-auto flex-1 p-6 space-y-6">

          {/* Hero number */}
          <div className="bg-gray-50 rounded-2xl p-5 text-center">
            <p className={`text-4xl font-black ${cfg.accentText}`}>{cfg.mainValue}</p>
            <p className="text-sm text-gray-500 mt-1">{cfg.mainLabel}</p>
          </div>

          {/* By payment type */}
          <div>
            <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-3">By Payment Type</h3>
            <div className="space-y-2">
              {Object.entries(TYPE_META).map(([key, meta]) => {
                const bt   = byType[key] || { count: 0, gross: 0, platform: 0 };
                const net  = bt.gross - bt.platform;
                const val  = kind === 'platform' ? bt.platform
                           : kind === 'net'      ? net
                           : kind === 'transactions' ? bt.count
                           : bt.gross;
                const pct  = summary.totalGross > 0
                  ? ((bt.gross / summary.totalGross) * 100).toFixed(1)
                  : '0';
                return (
                  <div key={key} className="flex items-center gap-3">
                    <span className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${meta.dot}`} />
                    <span className="text-sm text-gray-700 w-28">{meta.label}</span>
                    {/* progress bar */}
                    <div className="flex-1 bg-gray-100 rounded-full h-2 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${meta.dot}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="text-xs text-gray-400 w-10 text-right">{pct}%</span>
                    <span className="text-sm font-semibold text-gray-900 w-28 text-right">
                      {kind === 'transactions'
                        ? `${bt.count} txn${bt.count !== 1 ? 's' : ''}`
                        : fmt(val as number)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* By user role */}
          <div>
            <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-3">By User Role</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {Object.entries(byRole).map(([role, stats]: any) => {
                const val = kind === 'platform'      ? stats.platform
                          : kind === 'net'           ? (stats.gross - stats.platform)
                          : kind === 'transactions'  ? stats.count
                          : stats.gross;
                const rm = ROLE_META[role];
                return (
                  <div key={role} className="bg-gray-50 rounded-xl p-3 text-center">
                    <span className={`inline-block text-xs font-semibold px-2.5 py-1 rounded-full mb-2 ${rm?.color || 'bg-gray-200 text-gray-600'}`}>
                      {role}
                    </span>
                    <p className="text-base font-black text-gray-900">
                      {kind === 'transactions'
                        ? stats.count.toLocaleString()
                        : fmt(val)}
                    </p>
                    <p className="text-xs text-gray-400 mt-0.5">{stats.count} payment{stats.count !== 1 ? 's' : ''}</p>
                  </div>
                );
              })}
              {Object.keys(byRole).length === 0 && (
                <p className="col-span-3 text-sm text-gray-400 text-center py-4">No role data</p>
              )}
            </div>
          </div>

          {/* Recent transactions preview */}
          {previewRows.length > 0 && (
            <div>
              <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-3">
                Recent Transactions {previewRows.length < transactions.length ? `(latest ${previewRows.length} of ${transactions.length})` : ''}
              </h3>
              <div className="rounded-xl border border-gray-100 overflow-hidden">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-100">
                      <th className="text-left px-3 py-2 font-semibold text-gray-500">Date</th>
                      <th className="text-left px-3 py-2 font-semibold text-gray-500">Payer</th>
                      <th className="text-left px-3 py-2 font-semibold text-gray-500">Type</th>
                      <th className="text-right px-3 py-2 font-semibold text-gray-500">
                        {kind === 'platform' ? 'Platform' : kind === 'net' ? 'Net' : 'Gross'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {previewRows.map((row: any) => {
                      const tm  = TYPE_META[row.type] || TYPE_META.service;
                      const val = kind === 'platform' ? row.platform
                                : kind === 'net'      ? row.net
                                : row.gross;
                      return (
                        <tr key={row.id} className="hover:bg-gray-50">
                          <td className="px-3 py-2 text-gray-500 whitespace-nowrap">{fmtDate(row.date)}</td>
                          <td className="px-3 py-2 max-w-[120px] truncate">
                            <span className="font-medium text-gray-800">{row.payer}</span>
                          </td>
                          <td className="px-3 py-2">
                            <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full ${tm.bg} ${tm.text}`}>
                              <span className={`w-1 h-1 rounded-full ${tm.dot}`} />
                              {tm.label}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-right font-bold text-gray-900 whitespace-nowrap">
                            {fmt(val)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex-shrink-0 px-6 py-4 border-t border-gray-100">
          <button onClick={onClose}
            className="w-full py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-xl transition-colors text-sm">
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// Clickable Stat Card
// ─────────────────────────────────────────────────────────────────────────────
const StatCard: React.FC<{
  label: string; value: string; sub?: string; color: string;
  icon: React.ReactNode; onClick: () => void;
}> = ({ label, value, sub, color, icon, onClick }) => (
  <button
    onClick={onClick}
    className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 flex items-center gap-4
               hover:shadow-md hover:-translate-y-0.5 active:scale-95 transition-all w-full text-left
               cursor-pointer group"
  >
    <div className={`w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 ${color}`}>
      {icon}
    </div>
    <div className="min-w-0 flex-1">
      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">{label}</p>
      <p className="text-xl font-bold text-gray-900 truncate">{value}</p>
      {sub && <p className="text-xs text-gray-400 mt-0.5">{sub}</p>}
    </div>
    {/* click hint */}
    <svg className="w-4 h-4 text-gray-300 group-hover:text-gray-500 flex-shrink-0 transition-colors"
      fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
        d="M13 7l5 5m0 0l-5 5m5-5H6" />
    </svg>
  </button>
);

// ─────────────────────────────────────────────────────────────────────────────
// Breakdown Row (unchanged)
// ─────────────────────────────────────────────────────────────────────────────
const BreakdownRow: React.FC<{
  label: string; count: number; gross: number; platform: number; color: string;
}> = ({ label, count, gross, platform, color }) => (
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

// ─────────────────────────────────────────────────────────────────────────────
// Main Page
// ─────────────────────────────────────────────────────────────────────────────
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
  const [modal, setModal]         = useState<ModalData | null>(null);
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

  const openModal = (kind: ModalKind) => {
    if (!data) return;
    setModal({ kind, transactions: data.transactions || [], summary: data.summary, byType: data.byType, byRole: data.byRole });
  };

  // filtered rows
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
      {modal && <DetailModal modal={modal} onClose={() => setModal(null)} />}

      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Payments Overview</h1>
          <p className="text-sm text-gray-500 mt-0.5">All money flowing through the platform — click any card for a detailed breakdown</p>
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

      {error && <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">{error}</div>}

      {/* Date filter */}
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
          {/* ── Stat cards — each opens a modal on click ───────────────── */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              label="Total Gross"
              value={fmt(summary.totalGross)}
              sub={`${summary.totalTransactions} transactions`}
              color="bg-blue-100"
              onClick={() => openModal('gross')}
              icon={<svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>}
            />
            <StatCard
              label="Platform Revenue"
              value={fmt(summary.totalPlatform)}
              sub={`${summary.platformPct}% commission`}
              color="bg-green-100"
              onClick={() => openModal('platform')}
              icon={<svg className="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>}
            />
            <StatCard
              label="Provider Net"
              value={fmt(summary.totalNet)}
              sub="After platform fee"
              color="bg-purple-100"
              onClick={() => openModal('net')}
              icon={<svg className="w-6 h-6 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" /></svg>}
            />
            <StatCard
              label="Transactions"
              value={summary.totalTransactions?.toLocaleString() || '0'}
              sub="All time"
              color="bg-amber-100"
              onClick={() => openModal('transactions')}
              icon={<svg className="w-6 h-6 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" /></svg>}
            />
          </div>

          {/* Breakdown panels */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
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
                <BreakdownRow key={key} label={meta.label}
                  count={byType[key]?.count || 0} gross={byType[key]?.gross || 0}
                  platform={byType[key]?.platform || 0} color={meta.dot} />
              ))}
            </div>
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
                <BreakdownRow key={role} label={role} count={stats.count}
                  gross={stats.gross} platform={stats.platform}
                  color={ROLE_META[role]?.color?.split(' ')[0] || 'bg-gray-400'} />
              ))}
              {Object.keys(byRole).length === 0 && (
                <p className="text-sm text-gray-400 text-center py-4">No data</p>
              )}
            </div>
          </div>

          {/* Transactions table */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-gray-100 flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-48">
                <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <input type="text" placeholder="Search payer, provider, reference…" value={search}
                  onChange={e => { setSearch(e.target.value); setPage(1); }}
                  className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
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
              <span className="text-xs text-gray-400 ml-auto">{filtered.length} record{filtered.length !== 1 ? 's' : ''}</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-100">
                    {['Date','Type','Payer','Provider','Reference','Gross','Platform','Provider Net'].map((h, i) => (
                      <th key={h} className={`px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide ${i >= 5 ? 'text-right' : 'text-left'}`}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {paged.length === 0 ? (
                    <tr><td colSpan={8} className="text-center py-16 text-gray-400 text-sm">No transactions found</td></tr>
                  ) : paged.map((row: any) => {
                    const tm = TYPE_META[row.type] || TYPE_META.service;
                    const rm = ROLE_META[row.payerRole];
                    return (
                      <tr key={row.id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-4 py-3 whitespace-nowrap text-gray-500 text-xs">{fmtDate(row.date)}</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full ${tm.bg} ${tm.text}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${tm.dot}`} />{tm.label}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-gray-900 truncate max-w-[140px]">{row.payer}</div>
                          {row.payerEmail && <div className="text-xs text-gray-400 truncate max-w-[140px]">{row.payerEmail}</div>}
                          {rm && <span className={`inline-block text-xs font-semibold px-2 py-0.5 rounded-full mt-0.5 ${rm.color}`}>{rm.label}</span>}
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
                {filtered.length > 0 && (
                  <tfoot>
                    <tr className="bg-gray-50 border-t-2 border-gray-200 font-bold">
                      <td colSpan={5} className="px-4 py-3 text-sm text-gray-700">Totals ({filtered.length} records)</td>
                      <td className="px-4 py-3 text-right text-gray-900 whitespace-nowrap">{fmt(filtered.reduce((s: number, r: any) => s + r.gross, 0))}</td>
                      <td className="px-4 py-3 text-right text-green-700 whitespace-nowrap">{fmt(filtered.reduce((s: number, r: any) => s + r.platform, 0))}</td>
                      <td className="px-4 py-3 text-right text-gray-700 whitespace-nowrap">{fmt(filtered.reduce((s: number, r: any) => s + r.net, 0))}</td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>

            {totalPages > 1 && (
              <div className="px-4 py-3 border-t border-gray-100 flex items-center justify-between text-sm">
                <span className="text-gray-500">Page {page} of {totalPages}</span>
                <div className="flex gap-2">
                  <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
                    className="px-3 py-1.5 border border-gray-200 rounded-lg text-gray-600 disabled:opacity-40 hover:bg-gray-50 transition-colors">← Prev</button>
                  <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}
                    className="px-3 py-1.5 border border-gray-200 rounded-lg text-gray-600 disabled:opacity-40 hover:bg-gray-50 transition-colors">Next →</button>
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
