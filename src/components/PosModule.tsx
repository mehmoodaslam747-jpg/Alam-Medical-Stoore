import React, { useMemo, useRef, useState } from 'react';
import {
  Barcode,
  History,
  Minus,
  Plus,
  Printer,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import { usePharmacy } from '../context/PharmacyContext';
import { createSaleTransaction, saveCustomer } from '../services/pharmacyService';
import { MedicineBatch, Sale } from '../types';
import { formatPKR, getPakistanToday, round2 } from '../utils/format';

interface CartLine {
  batchId: string;
  medicineId: string;
  medicineName: string;
  batchNumber: string;
  expiryDate: string;
  availableStock: number;
  unitSalePrice: number;
  quantity: number;
}

export function PosModule() {
  const { medicinesWithBatches, customers, sales, storeSettings, actor } = usePharmacy();
  const today = getPakistanToday();

  const [tab, setTab] = useState<'billing' | 'invoices'>('billing');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerId, setCustomerId] = useState('');
  const [saleDate, setSaleDate] = useState(today);
  const [discount, setDiscount] = useState('0');
  const [paymentType, setPaymentType] = useState<'Cash' | 'Partial' | 'Credit'>('Cash');
  const [paidAmount, setPaidAmount] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [receiptSale, setReceiptSale] = useState<Sale | null>(null);
  const [invoiceSearch, setInvoiceSearch] = useState('');

  // Quick-add customer
  const [showQuickCust, setShowQuickCust] = useState(false);
  const [quickCustName, setQuickCustName] = useState('');
  const [quickCustPhone, setQuickCustPhone] = useState('');

  const searchRef = useRef<HTMLInputElement>(null);

  const searchResults = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = medicinesWithBatches.filter((m) => {
      if (!q) return m.totalQuantity > 0;
      return (
        m.name.toLowerCase().includes(q) ||
        m.genericName.toLowerCase().includes(q) ||
        m.barcode.toLowerCase().includes(q) ||
        m.batches.some((b) => b.batchNumber.toLowerCase().includes(q))
      );
    });
    return list.slice(0, 24);
  }, [medicinesWithBatches, search]);

  const addBatchToCart = (batch: MedicineBatch) => {
    setError('');
    if (batch.expiryDate <= today) {
      setError(`Blocked: "${batch.medicineName}" (Batch ${batch.batchNumber}) expired on ${batch.expiryDate} and cannot be sold.`);
      return;
    }
    if (batch.quantity <= 0) {
      setError(`Out of stock: "${batch.medicineName}" (Batch ${batch.batchNumber}).`);
      return;
    }

    setCart((prev) => {
      const existing = prev.find((c) => c.batchId === batch.id);
      if (existing) {
        if (existing.quantity >= batch.quantity) {
          setError(`Cannot exceed available stock (${batch.quantity}) for ${batch.medicineName} (${batch.batchNumber}).`);
          return prev;
        }
        return prev.map((c) =>
          c.batchId === batch.id ? { ...c, quantity: c.quantity + 1 } : c,
        );
      }
      return [
        ...prev,
        {
          batchId: batch.id,
          medicineId: batch.medicineId,
          medicineName: batch.medicineName,
          batchNumber: batch.batchNumber,
          expiryDate: batch.expiryDate,
          availableStock: batch.quantity,
          unitSalePrice: batch.salePrice,
          quantity: 1,
        },
      ];
    });
  };

  const handleBarcodeEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' || !search.trim()) return;
    e.preventDefault();
    const q = search.trim().toLowerCase();
    const exactMed =
      medicinesWithBatches.find((m) => m.barcode && m.barcode.toLowerCase() === q) ||
      searchResults[0];
    if (!exactMed) return;
    const validBatch = exactMed.batches.find((b) => b.quantity > 0 && b.expiryDate > today);
    if (validBatch) {
      addBatchToCart(validBatch);
      setSearch('');
    } else {
      setError(`No non-expired sellable stock available for "${exactMed.name}".`);
    }
  };

  const updateCartQty = (batchId: string, nextQty: number) => {
    setError('');
    setCart((prev) =>
      prev.map((c) => {
        if (c.batchId !== batchId) return c;
        const clamped = Math.max(1, Math.min(c.availableStock, Math.floor(nextQty) || 1));
        if (nextQty > c.availableStock) {
          setError(`Maximum available stock for ${c.medicineName} (${c.batchNumber}) is ${c.availableStock}.`);
        }
        return { ...c, quantity: clamped };
      }),
    );
  };

  const removeFromCart = (batchId: string) => {
    setCart((prev) => prev.filter((c) => c.batchId !== batchId));
  };

  const subtotal = useMemo(
    () => round2(cart.reduce((sum, c) => sum + round2(c.quantity * c.unitSalePrice), 0)),
    [cart],
  );
  const discountNum = round2(Math.max(0, Math.min(subtotal, Number(discount) || 0)));
  const grandTotal = round2(Math.max(0, subtotal - discountNum));

  const effectivePaidInput =
    paymentType === 'Credit'
      ? 0
      : paidAmount === '' && paymentType === 'Cash'
      ? grandTotal
      : round2(Math.max(0, Number(paidAmount) || 0));

  const changeReturned =
    effectivePaidInput > grandTotal ? round2(effectivePaidInput - grandTotal) : 0;
  const remainingBalance =
    effectivePaidInput < grandTotal ? round2(grandTotal - effectivePaidInput) : 0;

  const handleQuickAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickCustName.trim()) return;
    try {
      const cid = await saveCustomer(
        { name: quickCustName, phone: quickCustPhone, address: '' },
        actor,
      );
      setCustomerId(cid);
      setQuickCustName('');
      setQuickCustPhone('');
      setShowQuickCust(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create customer.');
    }
  };

  const handleCheckout = async () => {
    setError('');
    if (cart.length === 0) {
      setError('Add at least one medicine to the bill.');
      return;
    }
    if (paymentType !== 'Cash' && !customerId) {
      setError('Select a registered customer for Partial or Credit (Udhaar) sales.');
      return;
    }
    if (paymentType === 'Cash' && effectivePaidInput < grandTotal) {
      setError('Cash paid cannot be less than Grand Total.');
      return;
    }

    setSaving(true);
    try {
      const selectedCust = customers.find((c) => c.id === customerId);
      const completed = await createSaleTransaction(
        {
          customerId,
          customerName: selectedCust ? selectedCust.name : 'Walk-in Customer',
          saleDate,
          discount: discountNum,
          paymentType,
          paidAmount: effectivePaidInput,
          items: cart.map((c) => ({
            batchId: c.batchId,
            quantity: c.quantity,
            unitSalePrice: c.unitSalePrice,
          })),
        },
        actor,
      );
      setReceiptSale(completed);
      setCart([]);
      setDiscount('0');
      setPaidAmount('');
      setPaymentType('Cash');
      setCustomerId('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sale failed.');
    } finally {
      setSaving(false);
    }
  };

  const filteredInvoices = useMemo(() => {
    const q = invoiceSearch.trim().toLowerCase();
    return sales.filter(
      (s) =>
        !q ||
        s.invoiceNumber.toLowerCase().includes(q) ||
        s.customerName.toLowerCase().includes(q) ||
        s.saleDate.includes(q),
    );
  }, [sales, invoiceSearch]);

  return (
    <div className="space-y-4">
      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-5 py-3">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-bold text-slate-900">Point of Sale (POS Billing)</h2>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('billing')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 cursor-pointer ${
              tab === 'billing' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <ShoppingCart className="w-3.5 h-3.5" />
            <span>New Bill</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('invoices')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 cursor-pointer ${
              tab === 'invoices' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Previous Invoices ({sales.length})</span>
          </button>
        </div>
      </div>

      {tab === 'billing' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Medicine Search & Batch Selection */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-4 space-y-4">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                ref={searchRef}
                type="text"
                autoFocus
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={handleBarcodeEnter}
                placeholder="Scan barcode or type medicine / generic name (press Enter to add)..."
                className="w-full pl-9 pr-10 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <Barcode className="w-4 h-4 text-emerald-700 absolute right-3 top-1/2 -translate-y-1/2" />
            </div>

            {searchResults.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500">
                No matching medicines in stock. Add medicines in Inventory or record a Purchase first.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[580px] overflow-y-auto pr-1">
                {searchResults.map((med) => (
                  <div
                    key={med.id}
                    className="border border-slate-200 rounded-lg p-3 hover:border-emerald-300 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div>
                        <div className="font-semibold text-sm text-slate-900">{med.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {med.genericName || 'General'} · {med.companyName || '—'} · Rack {med.rackNumber || '—'}
                        </div>
                      </div>
                      <div className="text-xs font-mono-num text-slate-600">
                        Total: <strong>{med.totalQuantity}</strong>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {med.batches.map((b) => {
                        const isExpired = b.expiryDate <= today;
                        const isEmpty = b.quantity <= 0;
                        const disabled = isExpired || isEmpty;
                        return (
                          <button
                            key={b.id}
                            type="button"
                            disabled={disabled}
                            onClick={() => addBatchToCart(b)}
                            className={`px-3 py-1.5 rounded-md border text-xs text-left transition-colors ${
                              disabled
                                ? 'bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed'
                                : 'bg-emerald-50/50 border-emerald-200 text-slate-900 hover:bg-emerald-100/70 cursor-pointer'
                            }`}
                          >
                            <div className="font-mono-num font-semibold">
                              {b.batchNumber} · {formatPKR(b.salePrice)}
                            </div>
                            <div className="text-[10px] font-mono-num">
                              {isExpired
                                ? `EXPIRED (${b.expiryDate})`
                                : isEmpty
                                ? 'Out of stock'
                                : `Qty: ${b.quantity} · Exp: ${b.expiryDate}`}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right: Current Cart & Checkout */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="text-sm font-bold text-slate-900">Current Invoice</h3>
              <input
                type="date"
                value={saleDate}
                onChange={(e) => setSaleDate(e.target.value)}
                className="px-2 py-1 border border-slate-200 rounded-md text-xs font-mono-num"
              />
            </div>

            {/* Customer Selection */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-slate-700">Customer</label>
                <button
                  type="button"
                  onClick={() => setShowQuickCust(!showQuickCust)}
                  className="text-xs text-emerald-700 font-medium hover:underline cursor-pointer"
                >
                  + New Customer
                </button>
              </div>
              <select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
              >
                <option value="">Walk-in Customer (Cash)</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.phone ? `(${c.phone})` : ''} — Bal: {formatPKR(c.outstandingBalance)}
                  </option>
                ))}
              </select>

              {showQuickCust && (
                <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-lg space-y-2">
                  <input
                    type="text"
                    value={quickCustName}
                    onChange={(e) => setQuickCustName(e.target.value)}
                    placeholder="Customer Name *"
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-xs"
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={quickCustPhone}
                      onChange={(e) => setQuickCustPhone(e.target.value)}
                      placeholder="Phone (03xx-xxxxxxx)"
                      className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleQuickAddCustomer}
                      className="px-3 py-1.5 bg-emerald-700 text-white text-xs font-semibold rounded-md cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Cart Items */}
            <div className="border-t border-b border-slate-200 py-2 max-h-64 overflow-y-auto">
              {cart.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-8">
                  Click any medicine batch on the left to add it to the bill.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {cart.map((line) => (
                    <div key={line.batchId} className="py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-slate-900 truncate">
                          {line.medicineName}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono-num">
                          {line.batchNumber} · {formatPKR(line.unitSalePrice)} each
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => updateCartQty(line.batchId, line.quantity - 1)}
                          className="w-6 h-6 border border-slate-200 rounded flex items-center justify-center text-slate-600 hover:bg-slate-50 cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <input
                          type="number"
                          min={1}
                          max={line.availableStock}
                          value={line.quantity}
                          onChange={(e) => updateCartQty(line.batchId, Number(e.target.value))}
                          className="w-12 py-1 border border-slate-200 rounded text-center text-xs font-mono-num"
                        />
                        <button
                          type="button"
                          onClick={() => updateCartQty(line.batchId, line.quantity + 1)}
                          className="w-6 h-6 border border-slate-200 rounded flex items-center justify-center text-slate-600 hover:bg-slate-50 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>

                      <div className="w-20 text-right text-xs font-mono-num font-semibold text-slate-900">
                        {formatPKR(line.quantity * line.unitSalePrice)}
                      </div>

                      <button
                        type="button"
                        onClick={() => removeFromCart(line.batchId)}
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Totals & Payment */}
            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="font-mono-num font-semibold">{formatPKR(subtotal, true)}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-600">Discount (PKR)</span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  className="w-28 px-2.5 py-1 border border-slate-300 rounded-md text-right text-sm font-mono-num"
                />
              </div>
              <div className="flex justify-between text-base font-bold text-emerald-900 pt-2 border-t border-slate-200">
                <span>Grand Total</span>
                <span className="font-mono-num">{formatPKR(grandTotal, true)}</span>
              </div>

              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
                {(['Cash', 'Partial', 'Credit'] as const).map((pt) => (
                  <button
                    key={pt}
                    type="button"
                    onClick={() => {
                      setPaymentType(pt);
                      if (pt === 'Credit') setPaidAmount('0');
                      if (pt === 'Cash') setPaidAmount('');
                    }}
                    className={`py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                      paymentType === pt
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {pt === 'Credit' ? 'Credit (Udhaar)' : pt}
                  </button>
                ))}
              </div>

              {paymentType !== 'Credit' && (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-700 font-medium">
                    {paymentType === 'Cash' ? 'Cash Tendered' : 'Paid Now (PKR)'}
                  </span>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={paidAmount}
                    placeholder={String(grandTotal)}
                    onChange={(e) => setPaidAmount(e.target.value)}
                    className="w-32 px-2.5 py-1.5 border border-slate-300 rounded-md text-right text-sm font-mono-num"
                  />
                </div>
              )}

              {changeReturned > 0 && (
                <div className="flex justify-between text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-2 rounded-lg">
                  <span>Change Return</span>
                  <span className="font-mono-num">{formatPKR(changeReturned, true)}</span>
                </div>
              )}

              {remainingBalance > 0 && (
                <div className="flex justify-between text-xs font-semibold text-amber-800 bg-amber-50 px-3 py-2 rounded-lg">
                  <span>Added to Customer Udhaar Balance</span>
                  <span className="font-mono-num">{formatPKR(remainingBalance, true)}</span>
                </div>
              )}
            </div>

            {error && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                {error}
              </div>
            )}

            <button
              type="button"
              disabled={saving || cart.length === 0}
              onClick={handleCheckout}
              className="w-full py-3 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-sm font-bold rounded-lg transition-colors cursor-pointer"
            >
              {saving ? 'Processing Sale...' : `Complete Sale · ${formatPKR(grandTotal)}`}
            </button>
          </div>
        </div>
      ) : (
        /* Previous Invoices History */
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-slate-900">Saved Sales Invoices</h3>
            <input
              type="text"
              value={invoiceSearch}
              onChange={(e) => setInvoiceSearch(e.target.value)}
              placeholder="Search invoice #, customer, or date..."
              className="w-72 px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
            />
          </div>

          {filteredInvoices.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">No sales invoices found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2.5 px-3 font-medium">Invoice #</th>
                    <th className="py-2.5 px-3 font-medium">Date</th>
                    <th className="py-2.5 px-3 font-medium">Customer</th>
                    <th className="py-2.5 px-3 font-medium">Type</th>
                    <th className="py-2.5 px-3 font-medium text-right">Grand Total</th>
                    <th className="py-2.5 px-3 font-medium text-right">Paid</th>
                    <th className="py-2.5 px-3 font-medium text-right">Balance</th>
                    <th className="py-2.5 px-3 font-medium text-right">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredInvoices.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-mono-num font-semibold text-slate-900">
                        {s.invoiceNumber}
                      </td>
                      <td className="py-2.5 px-3 font-mono-num text-slate-600">{s.saleDate}</td>
                      <td className="py-2.5 px-3 font-medium text-slate-800">{s.customerName}</td>
                      <td className="py-2.5 px-3 text-slate-600">{s.paymentType}</td>
                      <td className="py-2.5 px-3 text-right font-mono-num font-semibold">
                        {formatPKR(s.grandTotal)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num text-emerald-700">
                        {formatPKR(Math.min(s.paidAmount, s.grandTotal))}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num text-amber-700">
                        {formatPKR(s.remainingBalance)}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => setReceiptSale(s)}
                          className="px-2.5 py-1 border border-slate-200 rounded-md text-emerald-700 hover:bg-emerald-50 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Printer className="w-3 h-3" />
                          <span>Print</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Thermal & Standard Receipt Modal */}
      {receiptSale && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-5 shadow-xl">
            <div className="no-print flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <h3 className="text-sm font-bold text-slate-900">Sale Receipt Preview (80mm Thermal Ready)</h3>
              <button type="button" onClick={() => setReceiptSale(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="thermal-receipt border border-dashed border-slate-300 p-4 rounded-lg text-xs text-slate-900 font-mono-num">
              <div className="text-center border-b border-dashed border-slate-400 pb-2 mb-2">
                <div className="text-sm font-bold">{storeSettings?.storeName || 'ALAM MEDICAL STORE'}</div>
                <div>{storeSettings?.storeAddress || 'Pakistan'}</div>
                {storeSettings?.storePhone && <div>Tel: {storeSettings.storePhone}</div>}
              </div>

              <div className="space-y-0.5 border-b border-dashed border-slate-400 pb-2 mb-2">
                <div className="flex justify-between">
                  <span>Invoice:</span>
                  <span className="font-bold">{receiptSale.invoiceNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span>Date:</span>
                  <span>{receiptSale.saleDate}</span>
                </div>
                <div className="flex justify-between">
                  <span>Customer:</span>
                  <span>{receiptSale.customerName}</span>
                </div>
                <div className="flex justify-between">
                  <span>Cashier:</span>
                  <span>{receiptSale.cashierName}</span>
                </div>
              </div>

              <table className="w-full text-left border-collapse mb-2">
                <thead>
                  <tr className="border-b border-slate-400">
                    <th className="py-1">Item</th>
                    <th className="py-1 text-right">Qty</th>
                    <th className="py-1 text-right">Rate</th>
                    <th className="py-1 text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {receiptSale.items.map((it, i) => (
                    <tr key={i} className="border-b border-dotted border-slate-200">
                      <td className="py-1 pr-1">
                        <div className="font-semibold">{it.medicineName}</div>
                        <div className="text-[10px] text-slate-500">B:{it.batchNumber}</div>
                      </td>
                      <td className="py-1 text-right">{it.quantity}</td>
                      <td className="py-1 text-right">{it.unitSalePrice}</td>
                      <td className="py-1 text-right">{it.lineTotal}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="border-t border-dashed border-slate-400 pt-2 space-y-1">
                <div className="flex justify-between">
                  <span>Subtotal:</span>
                  <span>{formatPKR(receiptSale.subtotal, true)}</span>
                </div>
                {receiptSale.discount > 0 && (
                  <div className="flex justify-between">
                    <span>Discount:</span>
                    <span>-{formatPKR(receiptSale.discount, true)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-sm">
                  <span>Grand Total:</span>
                  <span>{formatPKR(receiptSale.grandTotal, true)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Paid ({receiptSale.paymentType}):</span>
                  <span>{formatPKR(receiptSale.paidAmount, true)}</span>
                </div>
                {receiptSale.changeReturned > 0 && (
                  <div className="flex justify-between">
                    <span>Change Returned:</span>
                    <span>{formatPKR(receiptSale.changeReturned, true)}</span>
                  </div>
                )}
                {receiptSale.remainingBalance > 0 && (
                  <div className="flex justify-between font-semibold">
                    <span>Balance Due:</span>
                    <span>{formatPKR(receiptSale.remainingBalance, true)}</span>
                  </div>
                )}
              </div>

              <div className="text-center border-t border-dashed border-slate-400 mt-3 pt-2 text-[10px]">
                Thank you for visiting Alam Medical Store. Get well soon!
              </div>
            </div>

            <div className="no-print flex justify-end gap-2 mt-4">
              <button
                type="button"
                onClick={() => setReceiptSale(null)}
                className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-medium text-slate-700 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Thermal / A4 Receipt</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
