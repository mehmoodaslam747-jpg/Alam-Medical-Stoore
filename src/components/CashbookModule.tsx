import React, { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Plus, X } from 'lucide-react';
import { usePharmacy } from '../context/PharmacyContext';
import { addCashbookManualEntry, updateStoreSettings } from '../services/pharmacyService';
import { formatPKR, getPakistanToday, round2 } from '../utils/format';

export function CashbookModule() {
  const { cashbook, storeSettings, actor } = usePharmacy();
  const today = getPakistanToday();

  const [entryDate, setEntryDate] = useState(today);
  const [entryType, setEntryType] = useState<'Cash In' | 'Cash Out'>('Cash In');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');

  const [openingInput, setOpeningInput] = useState(
    String(storeSettings?.openingCashBalance ?? 0),
  );
  const [editingOpening, setEditingOpening] = useState(false);

  const [filterType, setFilterType] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const summary = useMemo(() => {
    const opening = round2(storeSettings?.openingCashBalance || 0);
    const sumBy = (type: string) =>
      round2(cashbook.filter((c) => c.entryType === type).reduce((s, c) => s + (c.amount || 0), 0));

    const cashSales = sumBy('Cash Sale');
    const cashPurchases = sumBy('Cash Purchase');
    const expensePayments = sumBy('Expense Payment');
    const customerPayments = sumBy('Customer Payment');
    const supplierPayments = sumBy('Supplier Payment');
    const cashIn = sumBy('Cash In');
    const cashOut = sumBy('Cash Out');

    const totalIn = round2(
      cashbook.filter((c) => c.direction === 'IN').reduce((s, c) => s + (c.amount || 0), 0),
    );
    const totalOut = round2(
      cashbook.filter((c) => c.direction === 'OUT').reduce((s, c) => s + (c.amount || 0), 0),
    );
    const closing = round2(opening + totalIn - totalOut);

    return {
      opening,
      cashSales,
      cashPurchases,
      expensePayments,
      customerPayments,
      supplierPayments,
      cashIn,
      cashOut,
      totalIn,
      totalOut,
      closing,
    };
  }, [cashbook, storeSettings]);

  const handleSaveOpening = async () => {
    if (!storeSettings) return;
    setSaving(true);
    try {
      await updateStoreSettings(
        {
          storeName: storeSettings.storeName,
          storeAddress: storeSettings.storeAddress,
          storePhone: storeSettings.storePhone,
          openingCashBalance: Number(openingInput) || 0,
          terminalPinHash: storeSettings.terminalPinHash || '',
        },
        actor,
      );
      setEditingOpening(false);
      setFeedback({ type: 'success', text: 'Opening cash balance updated.' });
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to update opening balance.' });
    } finally {
      setSaving(false);
    }
  };

  const handleManualEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (Number(amount) <= 0 || !description.trim()) {
      setFeedback({ type: 'error', text: 'Enter positive amount and description.' });
      return;
    }
    setSaving(true);
    try {
      await addCashbookManualEntry(
        {
          entryDate,
          entryType,
          amount: Number(amount),
          description,
        },
        actor,
      );
      setAmount('');
      setDescription('');
      setFeedback({ type: 'success', text: `${entryType} recorded in cashbook.` });
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to save entry.' });
    } finally {
      setSaving(false);
    }
  };

  const filteredEntries = useMemo(
    () => cashbook.filter((c) => !filterType || c.entryType === filterType),
    [cashbook, filterType],
  );

  return (
    <div className="space-y-6">
      {/* Cashbook Summary Tiles */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500">Opening Balance</span>
            <button
              type="button"
              onClick={() => {
                setOpeningInput(String(summary.opening));
                setEditingOpening(!editingOpening);
              }}
              className="text-[11px] text-emerald-700 font-medium hover:underline cursor-pointer"
            >
              Edit
            </button>
          </div>
          {editingOpening ? (
            <div className="mt-2 flex gap-1.5">
              <input
                type="number"
                min={0}
                value={openingInput}
                onChange={(e) => setOpeningInput(e.target.value)}
                className="w-full px-2 py-1 border border-slate-300 rounded text-xs font-mono-num"
              />
              <button
                type="button"
                onClick={handleSaveOpening}
                disabled={saving}
                className="px-2 py-1 bg-emerald-700 text-white text-xs rounded cursor-pointer"
              >
                Save
              </button>
            </div>
          ) : (
            <div className="text-base font-bold font-mono-num text-slate-900 mt-1">
              {formatPKR(summary.opening)}
            </div>
          )}
        </div>

        <CashStat label="Cash Sales (+)" value={formatPKR(summary.cashSales)} tone="emerald" />
        <CashStat label="Customer Receipts (+)" value={formatPKR(summary.customerPayments)} tone="emerald" />
        <CashStat label="Cash Purchases (−)" value={formatPKR(summary.cashPurchases)} tone="slate" />
        <CashStat label="Expenses Paid (−)" value={formatPKR(summary.expensePayments)} tone="slate" />
        <CashStat label="Supplier Payments (−)" value={formatPKR(summary.supplierPayments)} tone="slate" />
        <CashStat label="Manual Cash In (+)" value={formatPKR(summary.cashIn)} tone="emerald" />
        <CashStat label="Manual Cash Out (−)" value={formatPKR(summary.cashOut)} tone="slate" />
        <div className="col-span-2 sm:col-span-4 lg:col-span-2 bg-emerald-700 text-white rounded-xl p-4">
          <div className="text-xs text-emerald-100">Closing Cash Balance (Cash in Hand)</div>
          <div className="text-2xl font-bold font-mono-num mt-1">{formatPKR(summary.closing)}</div>
        </div>
      </div>

      {/* Record Manual Cash In / Cash Out */}
      <form onSubmit={handleManualEntry} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h2 className="text-base font-bold text-slate-900">Record Cash In / Cash Out</h2>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Type</label>
            <select
              value={entryType}
              onChange={(e) => setEntryType(e.target.value as 'Cash In' | 'Cash Out')}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
            >
              <option value="Cash In">Cash In (Owner Deposit / Other)</option>
              <option value="Cash Out">Cash Out (Owner Drawing / Deposit to Bank)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
            <input
              type="date"
              required
              value={entryDate}
              onChange={(e) => setEntryDate(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Amount (PKR)</label>
            <input
              type="number"
              min={1}
              step="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
            <input
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Owner cash deposit"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Save Entry</span>
          </button>
        </div>

        {feedback && (
          <div
            className={`px-4 py-2 rounded-lg text-xs flex justify-between items-center border ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-700'
            }`}
          >
            <span>{feedback.text}</span>
            <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </form>

      {/* Complete Transaction History */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-slate-900">Complete Cashbook Ledger ({filteredEntries.length})</h3>
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
          >
            <option value="">All Transaction Types</option>
            {[
              'Cash Sale',
              'Customer Payment',
              'Cash Purchase',
              'Expense Payment',
              'Supplier Payment',
              'Cash In',
              'Cash Out',
              'Customer Return Refund',
              'Supplier Return Refund',
            ].map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        {filteredEntries.length === 0 ? (
          <p className="text-xs text-slate-500 py-8 text-center">No cashbook transactions recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Description</th>
                  <th className="py-2.5 px-3 text-right">Cash In</th>
                  <th className="py-2.5 px-3 text-right">Cash Out</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredEntries.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-mono-num text-slate-600">{c.entryDate}</td>
                    <td className="py-2.5 px-3 font-medium text-slate-900 flex items-center gap-1.5">
                      {c.direction === 'IN' ? (
                        <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      ) : (
                        <ArrowUpRight className="w-3.5 h-3.5 text-red-500 shrink-0" />
                      )}
                      <span>{c.entryType}</span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">{c.description}</td>
                    <td className="py-2.5 px-3 text-right font-mono-num font-semibold text-emerald-700">
                      {c.direction === 'IN' ? formatPKR(c.amount) : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num font-semibold text-red-700">
                      {c.direction === 'OUT' ? formatPKR(c.amount) : '—'}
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

function CashStat({ label, value, tone }: { label: string; value: string; tone: 'emerald' | 'slate' }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4">
      <div className="text-xs text-slate-500 truncate">{label}</div>
      <div
        className={`text-base font-bold font-mono-num mt-1 ${
          tone === 'emerald' ? 'text-emerald-700' : 'text-slate-900'
        }`}
      >
        {value}
      </div>
    </div>
  );
}
