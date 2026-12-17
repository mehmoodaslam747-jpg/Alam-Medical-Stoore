import React, { useMemo, useState } from 'react';
import { usePharmacy } from '../context/PharmacyContext';
import { addDaysToDate, formatPKR, getPakistanToday, round2 } from '../utils/format';

export function ProfitLossModule() {
  const { sales, purchases, expenses, returns, customers, suppliers } = usePharmacy();
  const today = getPakistanToday();

  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom'>('monthly');
  const [customStart, setCustomStart] = useState(() => `${today.slice(0, 7)}-01`);
  const [customEnd, setCustomEnd] = useState(today);

  const { startDate, endDate } = useMemo(() => {
    if (period === 'daily') return { startDate: today, endDate: today };
    if (period === 'weekly') return { startDate: addDaysToDate(today, -6), endDate: today };
    if (period === 'monthly') return { startDate: `${today.slice(0, 7)}-01`, endDate: today };
    if (period === 'yearly') return { startDate: `${today.slice(0, 4)}-01-01`, endDate: today };
    return { startDate: customStart, endDate: customEnd };
  }, [period, today, customStart, customEnd]);

  const report = useMemo(() => {
    const pSales = sales.filter((s) => s.saleDate >= startDate && s.saleDate <= endDate);
    const pPurchases = purchases.filter((p) => p.purchaseDate >= startDate && p.purchaseDate <= endDate);
    const pExpenses = expenses.filter((e) => e.expenseDate >= startDate && e.expenseDate <= endDate);
    const pReturns = returns.filter((r) => r.recordDate >= startDate && r.recordDate <= endDate);

    const totalSales = round2(pSales.reduce((sum, s) => sum + (s.grandTotal || 0), 0));
    const customerReturnsTotal = round2(
      pReturns
        .filter((r) => r.recordType === 'Customer Return')
        .reduce((sum, r) => sum + (r.totalFinancialImpact || 0), 0),
    );
    const netSales = round2(totalSales - customerReturnsTotal);

    const costOfGoodsSold = round2(pSales.reduce((sum, s) => sum + (s.totalCogs || 0), 0));
    const grossProfit = round2(netSales - costOfGoodsSold);

    const totalPurchases = round2(pPurchases.reduce((sum, p) => sum + (p.totalAmount || 0), 0));
    const totalExpenses = round2(pExpenses.reduce((sum, e) => sum + (e.amount || 0), 0));
    const damageWriteOffs = round2(
      pReturns
        .filter((r) => r.recordType === 'Damaged' || r.recordType === 'Expired')
        .reduce((sum, r) => sum + (r.totalFinancialImpact || 0), 0),
    );

    const netProfit = round2(grossProfit - totalExpenses);

    const cashReceived = round2(
      pSales.reduce((sum, s) => sum + Math.min(s.paidAmount || 0, s.grandTotal || 0), 0),
    );
    const creditSales = round2(pSales.reduce((sum, s) => sum + (s.remainingBalance || 0), 0));

    const outstandingCustomerPayments = round2(
      customers.reduce((sum, c) => sum + Math.max(0, c.outstandingBalance || 0), 0),
    );
    const outstandingSupplierPayments = round2(
      suppliers.reduce((sum, sup) => sum + Math.max(0, sup.outstandingBalance || 0), 0),
    );

    const catMap = new Map<string, number>();
    for (const e of pExpenses) {
      catMap.set(e.category, round2((catMap.get(e.category) || 0) + e.amount));
    }

    return {
      totalSales,
      customerReturnsTotal,
      netSales,
      totalPurchases,
      costOfGoodsSold,
      grossProfit,
      totalExpenses,
      damageWriteOffs,
      netProfit,
      cashReceived,
      creditSales,
      outstandingCustomerPayments,
      outstandingSupplierPayments,
      expenseBreakdown: Array.from(catMap.entries()).sort((a, b) => b[1] - a[1]),
      invoiceCount: pSales.length,
    };
  }, [sales, purchases, expenses, returns, customers, suppliers, startDate, endDate]);

  return (
    <div className="space-y-6">
      {/* Header & Period Switch */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Profit & Loss Statement (Batch-Accurate COGS)</h2>
          <p className="text-xs text-slate-500">
            Period: <span className="font-mono-num">{startDate}</span> to{' '}
            <span className="font-mono-num">{endDate}</span> · Cost of Goods Sold uses exact batch purchase prices; inventory purchases are not treated as expenses.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['daily', 'weekly', 'monthly', 'yearly', 'custom'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer ${
                  period === p ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
          {period === 'custom' && (
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-mono-num"
              />
              <span className="text-xs text-slate-400">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-mono-num"
              />
            </div>
          )}
        </div>
      </div>

      {/* Primary Summary Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <SummaryCard label="Total Sales" value={formatPKR(report.totalSales)} sub={`${report.invoiceCount} invoices`} />
        <SummaryCard label="Cost of Goods Sold (COGS)" value={formatPKR(report.costOfGoodsSold)} sub="Exact batch cost of sold items" />
        <SummaryCard
          label="Gross Profit"
          value={formatPKR(report.grossProfit)}
          sub="Net Sales − COGS"
          accent={report.grossProfit >= 0 ? 'emerald' : 'red'}
        />
        <SummaryCard
          label="Net Profit"
          value={formatPKR(report.netProfit)}
          sub="Gross Profit − Operating Expenses"
          accent={report.netProfit >= 0 ? 'emerald' : 'red'}
        />
      </div>

      {/* Formal Income Statement + Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3 mb-3">
            Detailed Financial Statement
          </h3>
          <div className="divide-y divide-slate-100 text-sm">
            <Row label="Gross Sales Revenue" value={formatPKR(report.totalSales, true)} />
            <Row label="Less: Customer Sales Returns" value={`-${formatPKR(report.customerReturnsTotal, true)}`} muted />
            <Row label="Net Sales Revenue" value={formatPKR(report.netSales, true)} bold />
            <Row label="Less: Cost of Goods Sold (Batch-Specific Cost)" value={`-${formatPKR(report.costOfGoodsSold, true)}`} muted />
            <Row
              label="Gross Profit"
              value={formatPKR(report.grossProfit, true)}
              bold
              highlight={report.grossProfit >= 0 ? 'emerald' : 'red'}
            />
            <Row label="Less: Operating Expenses" value={`-${formatPKR(report.totalExpenses, true)}`} muted />
            <Row
              label="Net Operating Profit"
              value={formatPKR(report.netProfit, true)}
              bold
              highlight={report.netProfit >= 0 ? 'emerald' : 'red'}
            />
          </div>

          <div className="mt-5 pt-4 border-t border-slate-200 space-y-2 text-xs text-slate-600">
            <div className="flex justify-between">
              <span>Inventory Purchases in Period (Asset Acquisition, Not Expense)</span>
              <span className="font-mono-num font-semibold text-slate-900">{formatPKR(report.totalPurchases)}</span>
            </div>
            <div className="flex justify-between">
              <span>Damaged / Expired Stock Quarantine Value (Informational)</span>
              <span className="font-mono-num font-semibold text-amber-700">{formatPKR(report.damageWriteOffs)}</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2.5 mb-3">
              Cash & Credit Position
            </h3>
            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600">Cash Received from Sales</span>
                <span className="font-mono-num font-semibold text-emerald-700">{formatPKR(report.cashReceived)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Credit Sales (Udhaar) in Period</span>
                <span className="font-mono-num font-semibold text-amber-700">{formatPKR(report.creditSales)}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-100">
                <span className="text-slate-600">Total Customer Outstanding (All-Time)</span>
                <span className="font-mono-num font-bold text-slate-900">{formatPKR(report.outstandingCustomerPayments)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Total Supplier Outstanding (All-Time)</span>
                <span className="font-mono-num font-bold text-slate-900">{formatPKR(report.outstandingSupplierPayments)}</span>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2.5 mb-3">
              Operating Expenses Breakdown
            </h3>
            {report.expenseBreakdown.length === 0 ? (
              <p className="text-xs text-slate-400">No expenses recorded in this period.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {report.expenseBreakdown.map(([cat, amt]) => (
                  <div key={cat} className="flex justify-between">
                    <span className="text-slate-700">{cat}</span>
                    <span className="font-mono-num font-semibold text-slate-900">{formatPKR(amt)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  sub,
  accent,
}: {
  label: string;
  value: string;
  sub: string;
  accent?: 'emerald' | 'red';
}) {
  const color =
    accent === 'emerald' ? 'text-emerald-800' : accent === 'red' ? 'text-red-700' : 'text-slate-900';
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4">
      <div className="text-xs text-slate-500">{label}</div>
      <div className={`text-xl font-bold font-mono-num mt-1 ${color}`}>{value}</div>
      <div className="text-[11px] text-slate-400 mt-1">{sub}</div>
    </div>
  );
}

function Row({
  label,
  value,
  bold,
  muted,
  highlight,
}: {
  label: string;
  value: string;
  bold?: boolean;
  muted?: boolean;
  highlight?: 'emerald' | 'red';
}) {
  const valColor =
    highlight === 'emerald'
      ? 'text-emerald-800'
      : highlight === 'red'
      ? 'text-red-700'
      : muted
      ? 'text-slate-600'
      : 'text-slate-900';
  return (
    <div className={`py-2.5 flex justify-between items-center ${bold ? 'font-bold' : ''}`}>
      <span className={muted ? 'text-slate-600' : 'text-slate-900'}>{label}</span>
      <span className={`font-mono-num ${valColor}`}>{value}</span>
    </div>
  );
}
