import React, { useMemo, useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { usePharmacy } from '../context/PharmacyContext';
import { createReturnAdjustmentTransaction } from '../services/pharmacyService';
import { ReturnRecordType } from '../types';
import { formatPKR, getPakistanToday, round2 } from '../utils/format';

export function ReturnsModule() {
  const { batches, customers, suppliers, returns, role, actor } = usePharmacy();
  const isAdmin = role === 'admin';
  const today = getPakistanToday();

  const [recordType, setRecordType] = useState<ReturnRecordType>('Customer Return');
  const [recordDate, setRecordDate] = useState(today);
  const [batchId, setBatchId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unitValue, setUnitValue] = useState('');
  const [cashRefunded, setCashRefunded] = useState('0');
  const [customerId, setCustomerId] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [adjustmentDirection, setAdjustmentDirection] = useState<'add' | 'remove'>('remove');
  const [reason, setReason] = useState('');

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const selectedBatch = useMemo(() => batches.find((b) => b.id === batchId) || null, [batches, batchId]);

  const handleBatchSelect = (nextBatchId: string) => {
    setBatchId(nextBatchId);
    const b = batches.find((x) => x.id === nextBatchId);
    if (b) {
      const defaultPrice =
        recordType === 'Customer Return' ? b.salePrice : b.purchasePrice;
      setUnitValue(String(defaultPrice));
    }
  };

  const handleTypeSelect = (nextType: ReturnRecordType) => {
    setRecordType(nextType);
    if (selectedBatch) {
      const defaultPrice =
        nextType === 'Customer Return' ? selectedBatch.salePrice : selectedBatch.purchasePrice;
      setUnitValue(String(defaultPrice));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!batchId || !reason.trim()) {
      setFeedback({ type: 'error', text: 'Select a medicine batch and enter a reason.' });
      return;
    }

    setSaving(true);
    try {
      await createReturnAdjustmentTransaction(
        {
          recordType,
          recordDate,
          batchId,
          quantity: Number(quantity) || 1,
          unitValue: Number(unitValue) || 0,
          cashRefunded: Number(cashRefunded) || 0,
          customerId: recordType === 'Customer Return' ? customerId : '',
          supplierId: recordType === 'Supplier Return' ? supplierId : '',
          reason,
          adjustmentDirection,
        },
        actor,
      );
      setQuantity('1');
      setCashRefunded('0');
      setReason('');
      setFeedback({
        type: 'success',
        text: `${recordType} recorded successfully with automatic stock and financial adjustments.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to process record.',
      });
    } finally {
      setSaving(false);
    }
  };

  const availableTypes: ReturnRecordType[] = isAdmin
    ? ['Customer Return', 'Supplier Return', 'Damaged', 'Expired', 'Stock Adjustment']
    : ['Customer Return'];

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="border-b border-slate-100 pb-3">
          <h2 className="text-lg font-bold text-slate-900">Returns, Damage & Stock Adjustments</h2>
          <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-1">
            <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span>
              Safety Rule: Returned, damaged, or expired medicines are quarantined and NEVER added automatically to sellable stock.
            </span>
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 rounded-lg w-fit">
          {availableTypes.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => handleTypeSelect(t)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                recordType === t ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Date *</label>
            <input
              type="date"
              required
              value={recordDate}
              onChange={(e) => setRecordDate(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono-num"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Medicine & Batch *</label>
            <select
              required
              value={batchId}
              onChange={(e) => handleBatchSelect(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
            >
              <option value="">Select medicine batch...</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.medicineName} · Batch {b.batchNumber} (Sellable: {b.quantity}, Quarantine: {b.damagedQuantity || 0}, Exp: {b.expiryDate})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Quantity *</label>
            <input
              type="number"
              min={1}
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono-num"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Unit Value (PKR)</label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={unitValue}
              onChange={(e) => setUnitValue(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono-num"
            />
          </div>

          {recordType === 'Customer Return' && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Customer (Optional)</label>
                <select
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                >
                  <option value="">Walk-in Customer</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Cash Refunded (PKR)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={cashRefunded}
                  onChange={(e) => setCashRefunded(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono-num"
                />
              </div>
            </>
          )}

          {recordType === 'Supplier Return' && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Supplier *</label>
                <select
                  required
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                >
                  <option value="">Select Supplier...</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Cash Refund Received (PKR)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={cashRefunded}
                  onChange={(e) => setCashRefunded(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono-num"
                />
              </div>
            </>
          )}

          {recordType === 'Stock Adjustment' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Adjustment Direction</label>
              <select
                value={adjustmentDirection}
                onChange={(e) => setAdjustmentDirection(e.target.value as 'add' | 'remove')}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
              >
                <option value="remove">Deduct Stock (−)</option>
                <option value="add">Add Verified Stock (+)</option>
              </select>
            </div>
          )}

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Reason / Notes *</label>
            <input
              type="text"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain why stock is being returned, quarantined, or adjusted..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="text-xs text-slate-600 font-mono-num">
            Total Financial Value: <strong>{formatPKR(round2((Number(quantity) || 0) * (Number(unitValue) || 0)), true)}</strong>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            {saving ? 'Recording...' : `Submit ${recordType}`}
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

      {/* History Log */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h3 className="text-sm font-bold text-slate-900">Returns & Damage History ({returns.length})</h3>
        {returns.length === 0 ? (
          <p className="text-xs text-slate-500 py-8 text-center">No returns or damage adjustments recorded.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Medicine · Batch</th>
                  <th className="py-2.5 px-3 text-right">Qty</th>
                  <th className="py-2.5 px-3 text-right">Value</th>
                  <th className="py-2.5 px-3 text-right">Cash Refund</th>
                  <th className="py-2.5 px-3">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {returns.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-mono-num text-slate-600">{r.recordDate}</td>
                    <td className="py-2.5 px-3 font-medium text-slate-900">{r.recordType}</td>
                    <td className="py-2.5 px-3">
                      <span className="font-medium text-slate-900">{r.medicineName}</span>{' '}
                      <span className="font-mono-num text-slate-500">({r.batchNumber})</span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num font-semibold">{r.quantity}</td>
                    <td className="py-2.5 px-3 text-right font-mono-num">{formatPKR(r.totalFinancialImpact)}</td>
                    <td className="py-2.5 px-3 text-right font-mono-num">{formatPKR(r.cashRefunded)}</td>
                    <td className="py-2.5 px-3 text-slate-600">{r.reason}</td>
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
