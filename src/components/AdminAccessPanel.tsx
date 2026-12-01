import React, { useMemo, useState } from 'react';
import {
  Clock,
  Download,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import type { AdminAccessPerson, AdminLoginLog } from '../types';
import {
  addAdminAccessPersonApi,
  deleteAdminAccessPersonApi,
  toggleAdminAccessPersonApi,
} from '../lib/apiClient';

interface AdminAccessPanelProps {
  token: string;
  adminMobile: string;
  people: AdminAccessPerson[];
  loginLogs: AdminLoginLog[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
  onError: (err: unknown, fallback: string) => void;
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function escapeCsvCell(val: string): string {
  const safe = val.replace(/"/g, '""');
  return `"${safe}"`;
}

export function AdminAccessPanel({
  token,
  adminMobile,
  people,
  loginLogs,
  onRefresh,
  onToast,
  onError,
}: AdminAccessPanelProps) {
  const [fullName, setFullName] = useState('');
  const [personalPhone, setPersonalPhone] = useState('');
  const [designation, setDesignation] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [idReference, setIdReference] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [search, setSearch] = useState('');

  const filteredPeople = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return people;
    return people.filter((p) =>
      `${p.fullName} ${p.personalPhone} ${p.designation} ${p.email} ${p.city} ${p.address} ${p.idReference} ${p.notes}`
        .toLowerCase()
        .includes(q)
    );
  }, [people, search]);

  const handleAddPerson = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!fullName.trim()) {
      setFormError('Full name is required.');
      return;
    }
    setSaving(true);
    try {
      await addAdminAccessPersonApi(token, {
        fullName,
        personalPhone,
        designation,
        email,
        city,
        address,
        idReference,
        notes,
      });
      await onRefresh();
      onToast(`Saved admin access record for ${fullName.trim()}.`);
      setFullName('');
      setPersonalPhone('');
      setDesignation('');
      setEmail('');
      setCity('');
      setAddress('');
      setIdReference('');
      setNotes('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save record.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Full Name',
      'Personal Phone',
      'Designation',
      'Email',
      'City',
      'Address',
      'ID Reference',
      'Status',
      'Granted At',
      'Notes',
    ];
    const rows = people.map((p) =>
      [
        p.fullName,
        p.personalPhone,
        p.designation,
        p.email,
        p.city,
        p.address,
        p.idReference,
        p.isActive ? 'Active' : 'Revoked',
        formatDateTime(p.grantedAt),
        p.notes,
      ]
        .map((c) => escapeCsvCell(c || ''))
        .join(',')
    );
    const csv = [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'hti-admin-access-records.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Single Admin Mobile Lock Banner */}
      <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-[#0F4C81] shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-slate-900">
              Single Authorized Admin Mobile:{' '}
              <span className="font-mono">+91 {adminMobile}</span> (Permanent PIN Lock)
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              Only mobile number {adminMobile} can sign into the Admin Panel. Store full details below for every person given Admin access and review all login records.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Export CSV
        </button>
      </div>

      {/* Add Person Given Admin Access + Stored Directory */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4">
          <form
            onSubmit={handleAddPerson}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5"
          >
            <h2 className="text-sm font-semibold text-slate-900">
              Record Person Given Admin Access
            </h2>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Full Name *
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Suresh Sharma"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Personal Phone
                </label>
                <input
                  type="tel"
                  maxLength={30}
                  value={personalPhone}
                  onChange={(e) => setPersonalPhone(e.target.value)}
                  placeholder="10-digit number"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Role / Designation
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  placeholder="e.g. Manager, Partner"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Email
                </label>
                <input
                  type="email"
                  maxLength={140}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  City
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Enter city"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Full Address
              </label>
              <input
                type="text"
                maxLength={260}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Shop / residential address"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                ID / Reference Number (Aadhaar Last 4 / PAN / Staff ID)
              </label>
              <input
                type="text"
                maxLength={80}
                value={idReference}
                onChange={(e) => setIdReference(e.target.value)}
                placeholder="e.g. STAFF-01 or PAN"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Notes / Permissions Scope
              </label>
              <textarea
                rows={2}
                maxLength={300}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Reason access was granted, device used, etc."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
              />
            </div>

            {formError && (
              <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {formError}
              </p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              {saving ? 'Saving Record...' : 'Save Admin Access Record'}
            </button>
          </form>
        </div>

        <div className="lg:col-span-8 space-y-3">
          <div className="relative max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone, role, ID, city..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
            />
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {filteredPeople.length === 0 ? (
              <div className="p-10 text-center">
                <Users className="w-8 h-8 text-slate-300 mx-auto mb-2" strokeWidth={1.5} />
                <p className="text-sm font-semibold text-slate-900">
                  No stored admin access records match
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-slate-500 bg-slate-50 border-b border-slate-200">
                      <th className="px-4 py-3 font-medium">Person & Contact</th>
                      <th className="px-4 py-3 font-medium">Role & ID Ref</th>
                      <th className="px-4 py-3 font-medium">Location & Notes</th>
                      <th className="px-4 py-3 font-medium text-center">Status</th>
                      <th className="px-4 py-3 font-medium text-right">Remove</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredPeople.map((person) => (
                      <tr key={person.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900">{person.fullName}</p>
                          <p className="text-xs font-mono text-slate-600 mt-0.5">
                            {person.personalPhone || '—'}
                          </p>
                          {person.email && (
                            <p className="text-xs text-slate-500">{person.email}</p>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-xs font-medium text-slate-800">
                            {person.designation || '—'}
                          </p>
                          {person.idReference && (
                            <p className="text-xs font-mono text-slate-500 mt-0.5">
                              ID: {person.idReference}
                            </p>
                          )}
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Granted: {formatDateTime(person.grantedAt)}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-xs text-slate-700">
                            {[person.city, person.address].filter(Boolean).join(' · ') || '—'}
                          </p>
                          {person.notes && (
                            <p className="text-xs text-slate-500 mt-0.5">{person.notes}</p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <button
                            type="button"
                            disabled={person.id === 'adm_primary_owner'}
                            onClick={async () => {
                              try {
                                await toggleAdminAccessPersonApi(
                                  token,
                                  person.id,
                                  !person.isActive
                                );
                                await onRefresh();
                                onToast(
                                  `${person.fullName} marked ${
                                    !person.isActive ? 'Active' : 'Revoked'
                                  }.`
                                );
                              } catch (err) {
                                onError(err, 'Could not update status.');
                              }
                            }}
                            className={`px-2.5 py-1 text-xs font-medium rounded-md border cursor-pointer disabled:opacity-70 ${
                              person.isActive
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-red-50 text-red-700 border-red-200'
                            }`}
                          >
                            {person.isActive ? 'Active' : 'Revoked'}
                          </button>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            disabled={person.id === 'adm_primary_owner'}
                            title={
                              person.id === 'adm_primary_owner'
                                ? 'Primary owner record is locked'
                                : 'Delete record'
                            }
                            onClick={async () => {
                              try {
                                await deleteAdminAccessPersonApi(token, person.id);
                                await onRefresh();
                                onToast(`Removed record for ${person.fullName}.`);
                              } catch (err) {
                                onError(err, 'Could not delete record.');
                              }
                            }}
                            className="p-1.5 text-slate-400 hover:text-red-700 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                            aria-label={`Remove ${person.fullName}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Automatic Admin Login Audit Trail */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-slate-500" />
            <h2 className="text-sm font-semibold text-slate-900">
              Admin Login Audit History ({loginLogs.length})
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            Logs every successful and rejected Admin login attempt
          </span>
        </div>

        {loginLogs.length === 0 ? (
          <p className="px-5 py-8 text-sm text-slate-500 text-center">
            No login activity recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-slate-500 bg-slate-50 border-b border-slate-200">
                  <th className="px-4 py-3 font-medium">Date & Time</th>
                  <th className="px-4 py-3 font-medium">Operator Name</th>
                  <th className="px-4 py-3 font-medium">Mobile</th>
                  <th className="px-4 py-3 font-medium">Result</th>
                  <th className="px-4 py-3 font-medium">Details</th>
                  <th className="px-4 py-3 font-medium">IP / Client</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {loginLogs.slice(0, 50).map((log) => (
                  <tr key={log.id}>
                    <td className="px-4 py-2.5 font-mono text-slate-600 whitespace-nowrap">
                      {formatDateTime(log.timestamp)}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">
                      {log.operatorName}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-700 whitespace-nowrap">
                      {log.mobile}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`inline-block px-2 py-0.5 rounded font-medium ${
                          log.status === 'success'
                            ? 'bg-emerald-50 text-emerald-800'
                            : 'bg-red-50 text-red-700'
                        }`}
                      >
                        {log.status === 'success' ? 'Granted' : 'Blocked'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{log.reason}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-500 truncate max-w-[200px]">
                      {log.ipAddress}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
