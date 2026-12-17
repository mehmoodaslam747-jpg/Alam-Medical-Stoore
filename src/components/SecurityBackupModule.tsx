import React, { useState } from 'react';
import {
  Database,
  Download,
  Lock,
  Plus,
  RotateCcw,
  Shield,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../firebase';
import { usePharmacy } from '../context/PharmacyContext';
import {
  BackupSnapshotPayload,
  createBackupSnapshot,
  deleteStaffMember,
  restoreFromBackupPayload,
  saveStaffMember,
  updateStoreSettings,
} from '../services/pharmacyService';
import { UserRole } from '../types';
import { formatTimestamp, getPakistanToday, hashPin } from '../utils/format';

export function SecurityBackupModule() {
  const { storeSettings, staffList, backups, auditLogs, actor } = usePharmacy();

  // Store Settings & Terminal PIN
  const [storeName, setStoreName] = useState(storeSettings?.storeName || 'ALAM MEDICAL STORE');
  const [storeAddress, setStoreAddress] = useState(storeSettings?.storeAddress || 'Pakistan');
  const [storePhone, setStorePhone] = useState(storeSettings?.storePhone || '');
  const [openingCash, setOpeningCash] = useState(String(storeSettings?.openingCashBalance ?? 0));
  const [newPin, setNewPin] = useState('');

  // Staff Accounts
  const [staffEmail, setStaffEmail] = useState('');
  const [staffName, setStaffName] = useState('');
  const [staffRole, setStaffRole] = useState<UserRole>('cashier');

  // Restore confirmation
  const [pendingRestore, setPendingRestore] = useState<BackupSnapshotPayload | null>(null);

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const pinHash = newPin.trim()
        ? await hashPin(newPin.trim())
        : storeSettings?.terminalPinHash || '';
      await updateStoreSettings(
        {
          storeName,
          storeAddress,
          storePhone,
          openingCashBalance: Number(openingCash) || 0,
          terminalPinHash: pinHash,
        },
        actor,
      );
      setNewPin('');
      setFeedback({ type: 'success', text: 'Store settings and terminal security updated.' });
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to update settings.' });
    } finally {
      setBusy(false);
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!staffEmail.trim() || !staffName.trim()) return;
    setBusy(true);
    try {
      await saveStaffMember(
        {
          email: staffEmail,
          fullName: staffName,
          role: staffRole,
          active: true,
        },
        actor,
      );
      setStaffEmail('');
      setStaffName('');
      setFeedback({ type: 'success', text: `Staff account (${staffRole}) saved.` });
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to add staff.' });
    } finally {
      setBusy(false);
    }
  };

  const handleManualBackup = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await createBackupSnapshot('manual', actor);
      const blob = new Blob([JSON.stringify(res.payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `alam_medical_backup_${getPakistanToday()}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setFeedback({
        type: 'success',
        text: res.savedToCloud
          ? 'Manual backup saved to cloud and downloaded to your device.'
          : 'Manual backup downloaded to your device.',
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Backup failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadSavedBackup = (snapshotJson: string, filename: string) => {
    const blob = new Blob([snapshotJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleUploadRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BackupSnapshotPayload;
      if (parsed.store !== 'ALAM MEDICAL STORE' || !parsed.collections) {
        throw new Error('Selected file is not a valid ALAM MEDICAL STORE backup.');
      }
      setPendingRestore(parsed);
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Invalid JSON backup file.' });
    }
  };

  const executeRestore = async () => {
    if (!pendingRestore) return;
    setBusy(true);
    setFeedback(null);
    try {
      const count = await restoreFromBackupPayload(pendingRestore, actor);
      setPendingRestore(null);
      setFeedback({ type: 'success', text: `Restored ${count} database records successfully.` });
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Restore failed.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`px-4 py-2.5 rounded-xl text-xs font-medium flex items-center justify-between border ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Store Details & Counter Terminal PIN */}
        <form onSubmit={handleSaveSettings} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Lock className="w-4 h-4 text-emerald-700" />
            <h2 className="text-base font-bold text-slate-900">Store Profile & Terminal PIN Lock</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Store Name</label>
              <input
                type="text"
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Store Phone</label>
              <input
                type="text"
                value={storePhone}
                onChange={(e) => setStorePhone(e.target.value)}
                placeholder="03xx-xxxxxxx"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Store Address</label>
              <input
                type="text"
                value={storeAddress}
                onChange={(e) => setStoreAddress(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Opening Cash Balance (PKR)</label>
              <input
                type="number"
                min={0}
                value={openingCash}
                onChange={(e) => setOpeningCash(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {storeSettings?.terminalPinHash ? 'Change Terminal PIN (optional)' : 'Set Counter Lock PIN'}
              </label>
              <input
                type="password"
                value={newPin}
                onChange={(e) => setNewPin(e.target.value)}
                placeholder={storeSettings?.terminalPinHash ? 'Leave blank to keep current' : 'e.g. 4321'}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono-num"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              Save Settings
            </button>
          </div>
        </form>

        {/* Role-Based Staff Accounts */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Shield className="w-4 h-4 text-emerald-700" />
            <h2 className="text-base font-bold text-slate-900">Role-Based Staff Accounts (Admin & Cashier)</h2>
          </div>

          <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3">
            Primary Store Owner (Admin): <strong className="text-slate-900">{BOOTSTRAPPED_ADMIN_EMAIL}</strong>
          </div>

          <form onSubmit={handleAddStaff} className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-slate-700 mb-1">Staff Google Email *</label>
              <input
                type="email"
                required
                value={staffEmail}
                onChange={(e) => setStaffEmail(e.target.value)}
                placeholder="cashier@gmail.com"
                className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                placeholder="Ali Khan"
                className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-xs"
              />
            </div>
            <div className="flex gap-1.5">
              <select
                value={staffRole}
                onChange={(e) => setStaffRole(e.target.value as UserRole)}
                className="px-2 py-2 border border-slate-300 rounded-lg text-xs bg-white"
              >
                <option value="cashier">Cashier</option>
                <option value="admin">Admin</option>
              </select>
              <button
                type="submit"
                disabled={busy}
                className="px-3 py-2 bg-emerald-700 text-white rounded-lg text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </form>

          <div className="divide-y divide-slate-100 max-h-48 overflow-y-auto">
            {staffList.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No additional staff added yet.</p>
            ) : (
              staffList.map((s) => (
                <div key={s.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold text-slate-900">
                      {s.fullName} <span className="text-slate-400">·</span>{' '}
                      <span className="text-emerald-700 uppercase font-mono-num">{s.role}</span>
                    </div>
                    <div className="text-slate-500">{s.email}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        saveStaffMember(
                          { email: s.email, fullName: s.fullName, role: s.role, active: !s.active },
                          actor,
                        )
                      }
                      className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      {s.active ? 'Disable' : 'Enable'}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteStaffMember(s.email, actor)}
                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Backup & Restore */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Database className="w-4 h-4 text-emerald-700" />
              <span>Database Backups (Daily Automatic & Manual Restore)</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Last daily automatic backup: <strong className="font-mono-num">{storeSettings?.lastAutoBackupDate || 'Pending today'}</strong>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleManualBackup}
              className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Create & Download Backup</span>
            </button>
            <label className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>Restore from File</span>
              <input type="file" accept=".json" onChange={handleUploadRestoreFile} className="hidden" />
            </label>
          </div>
        </div>

        {backups.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">No backup snapshots recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2 px-3">Snapshot</th>
                  <th className="py-2 px-3">Type</th>
                  <th className="py-2 px-3 text-right">Records</th>
                  <th className="py-2 px-3 text-right">Size</th>
                  <th className="py-2 px-3">Created</th>
                  <th className="py-2 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {backups.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-mono-num font-medium text-slate-900">{b.filename}</td>
                    <td className="py-2.5 px-3 uppercase text-slate-600">{b.backupType}</td>
                    <td className="py-2.5 px-3 text-right font-mono-num">{b.recordCount}</td>
                    <td className="py-2.5 px-3 text-right font-mono-num">{Math.round(b.sizeBytes / 1024)} KB</td>
                    <td className="py-2.5 px-3 text-slate-500">{formatTimestamp(b.createdAt)}</td>
                    <td className="py-2.5 px-3 text-right space-x-3">
                      <button
                        type="button"
                        onClick={() => handleDownloadSavedBackup(b.snapshotJson, b.filename)}
                        className="text-emerald-700 hover:underline font-medium cursor-pointer"
                      >
                        Download
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingRestore(JSON.parse(b.snapshotJson) as BackupSnapshotPayload)}
                        className="text-amber-700 hover:underline font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Restore</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Audit Log */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-900">Security & Activity Audit Log ({auditLogs.length})</h3>
        {auditLogs.length === 0 ? (
          <p className="text-xs text-slate-500 py-6 text-center">No audit events recorded yet.</p>
        ) : (
          <div className="overflow-x-auto max-h-80 overflow-y-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500 sticky top-0 bg-white">
                  <th className="py-2 px-3">Timestamp</th>
                  <th className="py-2 px-3">Operator</th>
                  <th className="py-2 px-3">Action</th>
                  <th className="py-2 px-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-mono-num text-slate-500 whitespace-nowrap">
                      {formatTimestamp(log.createdAt)}
                    </td>
                    <td className="py-2 px-3 font-medium text-slate-900 whitespace-nowrap">
                      {log.username} <span className="text-slate-400">({log.userRole})</span>
                    </td>
                    <td className="py-2 px-3 font-mono-num text-emerald-800 whitespace-nowrap">{log.action}</td>
                    <td className="py-2 px-3 text-slate-600">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Restore Confirmation Modal */}
      {pendingRestore && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900 mb-2">Confirm Database Restore</h3>
            <p className="text-sm text-slate-600 mb-5">
              Restore snapshot exported at <strong>{pendingRestore.exportedAt}</strong>? Existing records with matching IDs will be overwritten.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingRestore(null)}
                className="px-4 py-2 border border-slate-300 rounded-lg text-sm font-medium text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={executeRestore}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-sm font-semibold cursor-pointer"
              >
                {busy ? 'Restoring...' : 'Restore Backup'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
