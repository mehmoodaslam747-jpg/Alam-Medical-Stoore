import React, { useMemo, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { usePharmacy } from '../context/PharmacyContext';
import { createExpenseTransaction, deleteExpenseEntry } from '../services/pharmacyService';
import { EXPENSE_CATEGORIES, ExpenseCategory } from '../types';
import { addDaysToDate, formatPKR, getPakistanToday, round2 } from '../utils/format';

export function ExpenseModule() {
  const { expenses, actor } = usePharmacy();
  const today = getPakistanToday();
  const weekStart = addDaysToDate(today, -6);
  const monthPrefix = today.slice(0, 7);

  const [expenseDate, setExpenseDate] = useState(today);
  const [category, setCategory] = useState<ExpenseCategory>('Shop Rent');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [reportPeriod, setReportPeriod] = useState<'daily' | 'weekly' | 'monthly' | 'all'>('monthly');

  const summary = useMemo(() => {
    const dailyTotal = round2(
      expenses.filter((e) => e.expenseDate === today).reduce((s, e) => s + e.amount, 0),
    );
    const weeklyTotal = round2(
      expenses
        .filter((e) => e.expenseDate >= weekStart && e.expenseDate <= today)
        .reduce((s, e) => s + e.amount, 0),
    );
    const monthlyTotal = round2(
      expenses.filter((e) => e.expenseDate.startsWith(monthPrefix)).reduce((s, e) => s + e.amount, 0),
    );
    return { dailyTotal, weeklyTotal, monthlyTotal };
  }, [expenses, today, weekStart, monthPrefix]);

  const filteredExpenses = useMemo(() => {
    if (reportPeriod === 'daily') return expenses.filter((e) => e.expenseDate === today);
    if (reportPeriod === 'weekly') {
      return expenses.filter((e) => e.expenseDate >= weekStart && e.expenseDate <= today);
    }
    if (reportPeriod === 'monthly') return expenses.filter((e) => e.expenseDate.startsWith(monthPrefix));
    return expenses;
  }, [expenses, reportPeriod, today, weekStart, monthPrefix]);

  const categoryTotals = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of filteredExpenses) {
      map.set(e.category, round2((map.get(e.category) || 0) + e.amount));
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [filteredExpenses]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!description.trim() || Number(amount) <= 0) {
      setFeedback({ type: 'error', text: 'Enter a valid description and positive amount.' });
      return;
    }
    setSaving(true);
    try {
      await createExpenseTransaction(
        {
          expenseDate,
          category,
          description,
          amount: Number(amount),
          paymentMethod,
        },
        actor,
      );
      setDescription('');
      setAmount('');
      setFeedback({ type: 'success', text: 'Expense recorded and cashbook updated.' });
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to save expense.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string, desc: string) => {
    try {
      await deleteExpenseEntry(id, desc, actor);
      setFeedback({ type: 'success', text: 'Expense entry removed.' });
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Delete failed.' });
    }
  };

  return (
    <div className="space-y-6">
      {/* Period Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Today's Expenses</div>
          <div className="text-xl font-bold font-mono-num text-slate-900 mt-1">
            {formatPKR(summary.dailyTotal)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Weekly Expenses (Last 7 Days)</div>
          <div className="text-xl font-bold font-mono-num text-slate-900 mt-1">
            {formatPKR(summary.weeklyTotal)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Monthly Expenses ({monthPrefix})</div>
          <div className="text-xl font-bold font-mono-num text-emerald-800 mt-1">
            {formatPKR(summary.monthlyTotal)}
          </div>
        </div>
      </div>

      {/* Add Expense Form */}
      <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h2 className="text-base font-bold text-slate-900">Record Store Expense</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Date *</label>
            <input
              type="date"
              required
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Category *</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Description *</label>
            <input
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Monthly shop rent / WAPDA bill"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Amount (PKR) *</label>
            <input
              type="number"
              min={1}
              step="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono-num"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-slate-700">Payment Method:</label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
            >
              <option value="Cash">Cash (Deducts from Cash in Hand)</option>
              <option value="Bank Transfer">Bank Transfer</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Expense'}</span>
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

      {/* Expense Ledger & Category Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-slate-900">Expense History</h3>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['daily', 'weekly', 'monthly', 'all'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setReportPeriod(p)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize cursor-pointer ${
                    reportPeriod === p ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          {filteredExpenses.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">No expenses for selected period.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2 px-2">Date</th>
                    <th className="py-2 px-2">Category</th>
                    <th className="py-2 px-2">Description</th>
                    <th className="py-2 px-2">Method</th>
                    <th className="py-2 px-2 text-right">Amount</th>
                    <th className="py-2 px-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredExpenses.map((e) => (
                    <tr key={e.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-2 font-mono-num text-slate-600">{e.expenseDate}</td>
                      <td className="py-2.5 px-2 font-medium text-slate-900">{e.category}</td>
                      <td className="py-2.5 px-2 text-slate-600">{e.description}</td>
                      <td className="py-2.5 px-2 text-slate-500">{e.paymentMethod}</td>
                      <td className="py-2.5 px-2 text-right font-mono-num font-semibold text-slate-900">
                        {formatPKR(e.amount)}
                      </td>
                      <td className="py-2.5 px-2 text-right">
                        <button
                          type="button"
                          onClick={() => handleDelete(e.id, e.description)}
                          className="text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-3">Breakdown by Category</h3>
          {categoryTotals.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">No data for this period.</p>
          ) : (
            <div className="space-y-2.5">
              {categoryTotals.map(([cat, total]) => (
                <div key={cat} className="flex items-center justify-between text-xs border-b border-slate-100 pb-2">
                  <span className="text-slate-700 font-medium">{cat}</span>
                  <span className="font-mono-num font-semibold text-slate-900">{formatPKR(total)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
