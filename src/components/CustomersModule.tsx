import React, { useMemo, useState } from 'react';
import { Banknote, Plus, Search, X } from 'lucide-react';
import { usePharmacy } from '../context/PharmacyContext';
import { recordCustomerPaymentTransaction, saveCustomer } from '../services/pharmacyService';
import { Customer } from '../types';
import { formatPKR, getPakistanToday } from '../utils/format';

export function CustomersModule() {
  const { customers, customerPayments, sales, actor } = usePharmacy();
  const today = getPakistanToday();

  const [search, setSearch] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');

  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(today);
  const [payMethod, setPayMethod] = useState('Cash');
  const [payNote, setPayNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q),
    );
  }, [customers, search]);

  const activeCustomer = useMemo(
    () => (selectedCustomer ? customers.find((c) => c.id === selectedCustomer.id) || null : null),
    [customers, selectedCustomer],
  );

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await saveCustomer({ name, phone, address }, actor);
      setName('');
      setPhone('');
      setAddress('');
      setShowAddForm(false);
      setFeedback({ type: 'success', text: 'Customer account created.' });
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to save customer.' });
    } finally {
      setSaving(false);
    }
  };

  const handleCollectPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCustomer || Number(payAmount) <= 0) return;
    setSaving(true);
    setFeedback(null);
    try {
      await recordCustomerPaymentTransaction(
        {
          customerId: activeCustomer.id,
          paymentDate: payDate,
          amount: Number(payAmount),
          paymentMethod: payMethod,
          referenceNote: payNote,
        },
        actor,
      );
      setPayAmount('');
      setPayNote('');
      setFeedback({ type: 'success', text: `Collected payment from ${activeCustomer.name}.` });
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Payment failed.' });
    } finally {
      setSaving(false);
    }
  };

  const customerSales = useMemo(
    () => (activeCustomer ? sales.filter((s) => s.customerId === activeCustomer.id) : []),
    [activeCustomer, sales],
  );
  const customerPayHistory = useMemo(
    () => (activeCustomer ? customerPayments.filter((p) => p.customerId === activeCustomer.id) : []),
    [activeCustomer, customerPayments],
  );

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Customer Credit Accounts (Udhaar)</h2>
            <p className="text-xs text-slate-500">
              Track customer credit balances, sales history, and payment collection
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddForm(!showAddForm)}
            className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Customer</span>
          </button>
        </div>

        {showAddForm && (
          <form onSubmit={handleCreateCustomer} className="p-4 bg-emerald-50/50 border border-emerald-200 rounded-lg grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Customer Name *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="03xx-xxxxxxx"
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="py-2 px-4 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              Save Customer
            </button>
          </form>
        )}

        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer name or phone..."
            className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm"
          />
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
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Customer Directory */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          {filtered.length === 0 ? (
            <p className="text-xs text-slate-500 py-10 text-center">No customer accounts found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
                    <th className="py-3 px-4">Customer</th>
                    <th className="py-3 px-3 text-right">Total Purchases</th>
                    <th className="py-3 px-3 text-right">Total Paid</th>
                    <th className="py-3 px-4 text-right">Outstanding</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filtered.map((c) => (
                    <tr
                      key={c.id}
                      onClick={() => setSelectedCustomer(c)}
                      className={`cursor-pointer transition-colors ${
                        activeCustomer?.id === c.id ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{c.name}</div>
                        <div className="text-[11px] text-slate-500">{c.phone || 'No phone'}</div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono-num">{formatPKR(c.totalPurchases)}</td>
                      <td className="py-3 px-3 text-right font-mono-num text-emerald-700">{formatPKR(c.totalPaid)}</td>
                      <td className="py-3 px-4 text-right font-mono-num font-bold text-amber-700">
                        {formatPKR(c.outstandingBalance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Customer Payment Collection & Ledger */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          {!activeCustomer ? (
            <p className="text-xs text-slate-500 py-10 text-center">
              Select a customer from the list to collect payment or view payment history.
            </p>
          ) : (
            <>
              <div className="border-b border-slate-100 pb-3">
                <h3 className="text-base font-bold text-slate-900">{activeCustomer.name}</h3>
                <p className="text-xs text-slate-500">
                  {activeCustomer.phone || '—'} · {activeCustomer.address || 'No address'}
                </p>
                <div className="mt-2 text-sm font-mono-num font-bold text-amber-700">
                  Outstanding Balance: {formatPKR(activeCustomer.outstandingBalance)}
                </div>
              </div>

              <form onSubmit={handleCollectPayment} className="space-y-3 bg-slate-50 p-3.5 rounded-lg border border-slate-200">
                <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Banknote className="w-4 h-4 text-emerald-700" />
                  <span>Collect Customer Payment</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={1}
                    step="0.01"
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    placeholder="Amount (PKR)"
                    className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-xs font-mono-num"
                  />
                  <input
                    type="date"
                    required
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-xs font-mono-num"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value)}
                    className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-xs"
                  >
                    <option value="Cash">Cash</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                  </select>
                  <input
                    type="text"
                    value={payNote}
                    onChange={(e) => setPayNote(e.target.value)}
                    placeholder="Reference note"
                    className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-xs"
                  />
                </div>
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-md cursor-pointer"
                >
                  Record Payment Collection
                </button>
              </form>

              <div>
                <h4 className="text-xs font-bold text-slate-700 mb-2">
                  Payment History ({customerPayHistory.length})
                </h4>
                {customerPayHistory.length === 0 ? (
                  <p className="text-xs text-slate-400">No payments collected yet.</p>
                ) : (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {customerPayHistory.map((p) => (
                      <div key={p.id} className="flex justify-between text-xs py-1.5 border-b border-slate-100">
                        <div>
                          <span className="font-mono-num text-slate-700">{p.paymentDate}</span>{' '}
                          <span className="text-slate-400">· {p.paymentMethod}</span>
                          {p.referenceNote && <div className="text-[11px] text-slate-500">{p.referenceNote}</div>}
                        </div>
                        <span className="font-mono-num font-semibold text-emerald-700">
                          {formatPKR(p.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h4 className="text-xs font-bold text-slate-700 mb-2">
                  Recent Invoices ({customerSales.length})
                </h4>
                {customerSales.length === 0 ? (
                  <p className="text-xs text-slate-400">No invoices yet.</p>
                ) : (
                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {customerSales.slice(0, 10).map((s) => (
                      <div key={s.id} className="flex justify-between text-xs py-1 border-b border-slate-100 font-mono-num">
                        <span>{s.invoiceNumber} ({s.saleDate})</span>
                        <span>{formatPKR(s.grandTotal)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
