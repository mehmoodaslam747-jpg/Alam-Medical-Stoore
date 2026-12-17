import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Plus, Trash2, X } from 'lucide-react';
import { usePharmacy } from '../context/PharmacyContext';
import { createPurchaseTransaction, saveSupplier } from '../services/pharmacyService';
import { formatPKR, generateInvoiceNo, getPakistanToday, round2 } from '../utils/format';

interface DraftPurchaseItem {
  key: string;
  medicineId: string;
  batchNumber: string;
  mfgDate: string;
  expiryDate: string;
  quantity: number;
  freeQuantity: number;
  purchaseRate: number;
  salePrice: number;
}

export function PurchaseModule() {
  const { suppliers, medicines, batches, purchases, actor } = usePharmacy();
  const today = getPakistanToday();

  const [invoiceNumber, setInvoiceNumber] = useState(() => generateInvoiceNo('PUR'));
  const [supplierId, setSupplierId] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(today);
  const [discount, setDiscount] = useState('0');
  const [paidAmount, setPaidAmount] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [notes, setNotes] = useState('');

  const [items, setItems] = useState<DraftPurchaseItem[]>([
    {
      key: 'row_1',
      medicineId: '',
      batchNumber: '',
      mfgDate: '',
      expiryDate: '',
      quantity: 1,
      freeQuantity: 0,
      purchaseRate: 0,
      salePrice: 0,
    },
  ]);

  const [filterSupplier, setFilterSupplier] = useState('');
  const [expandedPurchaseId, setExpandedPurchaseId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Quick-add supplier inline
  const [showQuickSupplier, setShowQuickSupplier] = useState(false);
  const [quickSupName, setQuickSupName] = useState('');
  const [quickSupPhone, setQuickSupPhone] = useState('');

  const subtotal = useMemo(
    () => round2(items.reduce((s, it) => s + round2((it.quantity || 0) * (it.purchaseRate || 0)), 0)),
    [items],
  );
  const discountNum = round2(Math.max(0, Number(discount) || 0));
  const totalAmount = round2(Math.max(0, subtotal - discountNum));
  const paidNum = round2(Math.max(0, Math.min(totalAmount, Number(paidAmount) || 0)));
  const remainingBalance = round2(Math.max(0, totalAmount - paidNum));

  const addRow = () => {
    setItems((prev) => [
      ...prev,
      {
        key: `row_${Date.now()}_${prev.length}`,
        medicineId: '',
        batchNumber: '',
        mfgDate: '',
        expiryDate: '',
        quantity: 1,
        freeQuantity: 0,
        purchaseRate: 0,
        salePrice: 0,
      },
    ]);
  };

  const updateRow = (key: string, patch: Partial<DraftPurchaseItem>) => {
    setItems((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  };

  const removeRow = (key: string) => {
    setItems((prev) => (prev.length > 1 ? prev.filter((r) => r.key !== key) : prev));
  };

  const handleQuickAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickSupName.trim()) return;
    try {
      const id = await saveSupplier(
        { name: quickSupName, contactNumber: quickSupPhone, address: '' },
        actor,
      );
      setSupplierId(id);
      setQuickSupName('');
      setQuickSupPhone('');
      setShowQuickSupplier(false);
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to add supplier.' });
    }
  };

  const handleConfirmPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!supplierId) {
      setFeedback({ type: 'error', text: 'Please select a supplier.' });
      return;
    }
    const validItems = items.filter((i) => i.medicineId);
    if (validItems.length === 0) {
      setFeedback({ type: 'error', text: 'Select at least one medicine to purchase.' });
      return;
    }

    setSaving(true);
    try {
      await createPurchaseTransaction(
        {
          invoiceNumber,
          supplierId,
          purchaseDate,
          discount: discountNum,
          paidAmount: paidNum,
          paymentMethod,
          notes,
          items: validItems,
        },
        batches,
        actor,
      );
      setFeedback({
        type: 'success',
        text: `Purchase ${invoiceNumber} confirmed! Inventory batches, supplier balance, and cashbook updated.`,
      });
      setInvoiceNumber(generateInvoiceNo('PUR'));
      setDiscount('0');
      setPaidAmount('0');
      setNotes('');
      setItems([
        {
          key: `row_${Date.now()}`,
          medicineId: '',
          batchNumber: '',
          mfgDate: '',
          expiryDate: '',
          quantity: 1,
          freeQuantity: 0,
          purchaseRate: 0,
          salePrice: 0,
        },
      ]);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to record purchase.',
      });
    } finally {
      setSaving(false);
    }
  };

  const filteredPurchases = useMemo(() => {
    return purchases.filter((p) => !filterSupplier || p.supplierId === filterSupplier);
  }, [purchases, filterSupplier]);

  return (
    <div className="space-y-6">
      {/* Purchase Entry Form */}
      <form onSubmit={handleConfirmPurchase} className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Record Medicine Purchase</h2>
            <p className="text-xs text-slate-500">
              Confirming a purchase automatically increases batch stock, updates supplier payables, and records cash payments
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowQuickSupplier(!showQuickSupplier)}
            className="px-3 py-1.5 border border-emerald-200 text-emerald-700 hover:bg-emerald-50 text-xs font-medium rounded-lg cursor-pointer"
          >
            + Quick Add Supplier
          </button>
        </div>

        {showQuickSupplier && (
          <div className="p-4 bg-emerald-50/60 border border-emerald-200 rounded-lg flex flex-wrap items-end gap-3">
            <div className="flex-1 min-w-[180px]">
              <label className="block text-xs font-medium text-slate-700 mb-1">Supplier Name *</label>
              <input
                type="text"
                value={quickSupName}
                onChange={(e) => setQuickSupName(e.target.value)}
                placeholder="e.g. Muller & Phipps Pakistan"
                className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div className="w-48">
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
              <input
                type="text"
                value={quickSupPhone}
                onChange={(e) => setQuickSupPhone(e.target.value)}
                placeholder="03xx-xxxxxxx"
                className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <button
              type="button"
              onClick={handleQuickAddSupplier}
              className="px-4 py-1.5 bg-emerald-700 text-white text-sm font-medium rounded-lg hover:bg-emerald-800 cursor-pointer"
            >
              Save Supplier
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Purchase Invoice #</label>
            <input
              type="text"
              required
              value={invoiceNumber}
              onChange={(e) => setInvoiceNumber(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono-num"
            />
          </div>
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
            <label className="block text-xs font-medium text-slate-700 mb-1">Purchase Date *</label>
            <input
              type="date"
              required
              value={purchaseDate}
              onChange={(e) => setPurchaseDate(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Payment Method</label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
            >
              <option value="Cash">Cash (Cashbook Deducted)</option>
              <option value="Bank Transfer">Bank Transfer</option>
            </select>
          </div>
        </div>

        {/* Line Items Table */}
        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left border-collapse min-w-[820px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-3">Medicine *</th>
                <th className="py-2.5 px-2">Batch No *</th>
                <th className="py-2.5 px-2">Expiry Date *</th>
                <th className="py-2.5 px-2 w-20 text-right">Qty *</th>
                <th className="py-2.5 px-2 w-20 text-right">Free Qty</th>
                <th className="py-2.5 px-2 w-28 text-right">Rate (PKR)</th>
                <th className="py-2.5 px-2 w-28 text-right">Sale Price</th>
                <th className="py-2.5 px-3 w-28 text-right">Line Total</th>
                <th className="py-2.5 px-2 w-10"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {items.map((item) => {
                const lineTotal = round2((item.quantity || 0) * (item.purchaseRate || 0));
                return (
                  <tr key={item.key}>
                    <td className="p-2">
                      <select
                        value={item.medicineId}
                        onChange={(e) => updateRow(item.key, { medicineId: e.target.value })}
                        className="w-full px-2 py-1.5 border border-slate-300 rounded-md text-xs bg-white"
                      >
                        <option value="">Select medicine...</option>
                        {medicines.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} ({m.totalQuantity} in stock)
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="p-2">
                      <input
                        type="text"
                        value={item.batchNumber}
                        onChange={(e) => updateRow(item.key, { batchNumber: e.target.value })}
                        placeholder="Batch #"
                        className="w-full px-2 py-1.5 border border-slate-300 rounded-md text-xs font-mono-num"
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="date"
                        value={item.expiryDate}
                        onChange={(e) => updateRow(item.key, { expiryDate: e.target.value })}
                        className="w-full px-2 py-1.5 border border-slate-300 rounded-md text-xs font-mono-num"
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        min={0}
                        value={item.quantity}
                        onChange={(e) => updateRow(item.key, { quantity: Number(e.target.value) })}
                        className="w-full px-2 py-1.5 border border-slate-300 rounded-md text-xs text-right font-mono-num"
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        min={0}
                        value={item.freeQuantity}
                        onChange={(e) => updateRow(item.key, { freeQuantity: Number(e.target.value) })}
                        className="w-full px-2 py-1.5 border border-slate-300 rounded-md text-xs text-right font-mono-num"
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={item.purchaseRate}
                        onChange={(e) => updateRow(item.key, { purchaseRate: Number(e.target.value) })}
                        className="w-full px-2 py-1.5 border border-slate-300 rounded-md text-xs text-right font-mono-num"
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={item.salePrice}
                        onChange={(e) => updateRow(item.key, { salePrice: Number(e.target.value) })}
                        className="w-full px-2 py-1.5 border border-slate-300 rounded-md text-xs text-right font-mono-num"
                      />
                    </td>
                    <td className="p-2 px-3 text-right font-mono-num font-semibold text-slate-900">
                      {formatPKR(lineTotal)}
                    </td>
                    <td className="p-2 text-center">
                      <button
                        type="button"
                        onClick={() => removeRow(item.key)}
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={addRow}
            className="px-3 py-1.5 border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-medium rounded-lg flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Another Medicine</span>
          </button>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 items-end w-full lg:w-auto">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Subtotal</label>
              <div className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono-num font-semibold">
                {formatPKR(subtotal)}
              </div>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Discount (PKR)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Total Amount</label>
              <div className="px-3 py-2 bg-emerald-50 border border-emerald-200 rounded-lg text-sm font-mono-num font-bold text-emerald-900">
                {formatPKR(totalAmount)}
              </div>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Paid Now (PKR)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Remaining Balance</label>
              <div className="px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg text-sm font-mono-num font-semibold text-amber-800">
                {formatPKR(remainingBalance)}
              </div>
            </div>
          </div>
        </div>

        {feedback && (
          <div
            className={`px-4 py-2.5 rounded-lg text-xs font-medium flex items-center justify-between border ${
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

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional purchase notes..."
            className="flex-1 min-w-[220px] px-3 py-2 border border-slate-300 rounded-lg text-sm"
          />
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            {saving ? 'Confirming Purchase...' : 'Confirm Purchase & Update Stock'}
          </button>
        </div>
      </form>

      {/* Purchase History & Supplier-wise Filter */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-bold text-slate-900">Purchase History & Supplier Reports</h3>
          <select
            value={filterSupplier}
            onChange={(e) => setFilterSupplier(e.target.value)}
            className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
          >
            <option value="">All Suppliers</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        {filteredPurchases.length === 0 ? (
          <p className="text-xs text-slate-500 py-6 text-center">No purchases recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2.5 px-3 font-medium">Invoice #</th>
                  <th className="py-2.5 px-3 font-medium">Date</th>
                  <th className="py-2.5 px-3 font-medium">Supplier</th>
                  <th className="py-2.5 px-3 font-medium text-right">Total</th>
                  <th className="py-2.5 px-3 font-medium text-right">Paid</th>
                  <th className="py-2.5 px-3 font-medium text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredPurchases.map((p) => {
                  const open = expandedPurchaseId === p.id;
                  return (
                    <React.Fragment key={p.id}>
                      <tr
                        onClick={() => setExpandedPurchaseId(open ? null : p.id)}
                        className="hover:bg-slate-50 cursor-pointer"
                      >
                        <td className="py-2.5 px-3 font-mono-num font-semibold text-slate-900 flex items-center gap-1.5">
                          {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                          {p.invoiceNumber}
                        </td>
                        <td className="py-2.5 px-3 font-mono-num text-slate-600">{p.purchaseDate}</td>
                        <td className="py-2.5 px-3 font-medium text-slate-800">{p.supplierName}</td>
                        <td className="py-2.5 px-3 text-right font-mono-num font-semibold">
                          {formatPKR(p.totalAmount)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num text-emerald-700">
                          {formatPKR(p.paidAmount)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num text-amber-700">
                          {formatPKR(p.remainingBalance)}
                        </td>
                      </tr>
                      {open && (
                        <tr className="bg-slate-50">
                          <td colSpan={6} className="p-3">
                            <div className="text-[11px] font-semibold text-slate-600 mb-1.5">
                              Purchased Items ({p.items.length}) · {p.paymentMethod}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                              {p.items.map((it, idx) => (
                                <div key={idx} className="bg-white border border-slate-200 rounded-md p-2 text-[11px]">
                                  <div className="font-semibold text-slate-900">{it.medicineName}</div>
                                  <div className="text-slate-500 font-mono-num">
                                    Batch: {it.batchNumber} · Exp: {it.expiryDate}
                                  </div>
                                  <div className="text-slate-700 font-mono-num mt-0.5">
                                    Qty: {it.quantity}{it.freeQuantity > 0 ? ` + ${it.freeQuantity} free` : ''} @ {formatPKR(it.purchaseRate)} = {formatPKR(it.lineTotal)}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
