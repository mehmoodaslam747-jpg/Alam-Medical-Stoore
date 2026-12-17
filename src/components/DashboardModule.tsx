import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Banknote,
  CalendarClock,
  Package,
  ShoppingBag,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { usePharmacy } from '../context/PharmacyContext';
import { TRANSLATIONS } from '../i18n';
import { AppModule } from '../types';
import { addDaysToDate, formatPKR, getPakistanToday, round2 } from '../utils/format';
import { ChartDatum, SalesChart } from './SalesChart';

interface DashboardModuleProps {
  onNavigate: (mod: AppModule) => void;
}

export function DashboardModule({ onNavigate }: DashboardModuleProps) {
  const {
    lang,
    role,
    medicines,
    batches,
    sales,
    purchases,
    expenses,
    customers,
    suppliers,
    cashbook,
    returns,
    storeSettings,
  } = usePharmacy();

  const t = TRANSLATIONS[lang];
  const today = getPakistanToday();
  const nearExpiryCutoff = addDaysToDate(today, 90);

  const metrics = useMemo(() => {
    const todaySalesList = sales.filter((s) => s.saleDate === today);
    const todaySalesTotal = round2(todaySalesList.reduce((sum, s) => sum + (s.grandTotal || 0), 0));
    const todaySalesCogs = round2(todaySalesList.reduce((sum, s) => sum + (s.totalCogs || 0), 0));
    const todayCustomerReturns = round2(
      returns
        .filter((r) => r.recordDate === today && r.recordType === 'Customer Return')
        .reduce((sum, r) => sum + (r.totalFinancialImpact || 0), 0),
    );
    const todayGrossProfit = round2(todaySalesTotal - todayCustomerReturns - todaySalesCogs);

    const todayPurchasesTotal = round2(
      purchases.filter((p) => p.purchaseDate === today).reduce((sum, p) => sum + (p.totalAmount || 0), 0),
    );
    const todayExpensesTotal = round2(
      expenses.filter((e) => e.expenseDate === today).reduce((sum, e) => sum + (e.amount || 0), 0),
    );
    const todayNetProfit = round2(todayGrossProfit - todayExpensesTotal);

    const activeMedicinesCount = medicines.filter((m) => (m.totalQuantity || 0) > 0).length;
    const totalUnits = medicines.reduce((sum, m) => sum + (m.totalQuantity || 0), 0);

    const lowStockMeds = medicines.filter((m) => (m.totalQuantity || 0) <= (m.minStockLevel || 0));
    const expiredBatches = batches.filter((b) => (b.quantity || 0) > 0 && b.expiryDate <= today);
    const nearExpiryBatches = batches.filter(
      (b) => (b.quantity || 0) > 0 && b.expiryDate > today && b.expiryDate <= nearExpiryCutoff,
    );

    const openingCash = storeSettings?.openingCashBalance || 0;
    const totalCashIn = cashbook
      .filter((c) => c.direction === 'IN')
      .reduce((s, c) => s + (c.amount || 0), 0);
    const totalCashOut = cashbook
      .filter((c) => c.direction === 'OUT')
      .reduce((s, c) => s + (c.amount || 0), 0);
    const cashInHand = round2(openingCash + totalCashIn - totalCashOut);

    const customerOutstanding = round2(
      customers.reduce((s, c) => s + Math.max(0, c.outstandingBalance || 0), 0),
    );
    const supplierOutstanding = round2(
      suppliers.reduce((s, sup) => s + Math.max(0, sup.outstandingBalance || 0), 0),
    );

    return {
      todaySalesTotal,
      todayPurchasesTotal,
      todayExpensesTotal,
      todayGrossProfit,
      todayNetProfit,
      activeMedicinesCount,
      totalUnits,
      lowStockMeds,
      expiredBatches,
      nearExpiryBatches,
      cashInHand,
      customerOutstanding,
      supplierOutstanding,
    };
  }, [
    sales,
    purchases,
    expenses,
    medicines,
    batches,
    customers,
    suppliers,
    cashbook,
    returns,
    storeSettings,
    today,
    nearExpiryCutoff,
  ]);

  const { dailyChart, weeklyChart, monthlyChart } = useMemo(() => {
    // Last 14 days
    const daily: ChartDatum[] = [];
    for (let i = 13; i >= 0; i--) {
      const dStr = addDaysToDate(today, -i);
      const daySales = sales.filter((s) => s.saleDate === dStr);
      const sSum = round2(daySales.reduce((a, b) => a + b.grandTotal, 0));
      const cogs = round2(daySales.reduce((a, b) => a + b.totalCogs, 0));
      const pSum = round2(
        purchases.filter((p) => p.purchaseDate === dStr).reduce((a, b) => a + b.totalAmount, 0),
      );
      const eSum = round2(
        expenses.filter((e) => e.expenseDate === dStr).reduce((a, b) => a + b.amount, 0),
      );
      daily.push({
        label: dStr.slice(5),
        sales: sSum,
        purchases: pSum,
        expenses: eSum,
        profit: round2(sSum - cogs),
      });
    }

    // Last 8 weeks
    const weekly: ChartDatum[] = [];
    for (let w = 7; w >= 0; w--) {
      const endD = addDaysToDate(today, -w * 7);
      const startD = addDaysToDate(endD, -6);
      const wSales = sales.filter((s) => s.saleDate >= startD && s.saleDate <= endD);
      const sSum = round2(wSales.reduce((a, b) => a + b.grandTotal, 0));
      const cogs = round2(wSales.reduce((a, b) => a + b.totalCogs, 0));
      const pSum = round2(
        purchases
          .filter((p) => p.purchaseDate >= startD && p.purchaseDate <= endD)
          .reduce((a, b) => a + b.totalAmount, 0),
      );
      const eSum = round2(
        expenses
          .filter((e) => e.expenseDate >= startD && e.expenseDate <= endD)
          .reduce((a, b) => a + b.amount, 0),
      );
      weekly.push({
        label: `${startD.slice(5)}`,
        sales: sSum,
        purchases: pSum,
        expenses: eSum,
        profit: round2(sSum - cogs),
      });
    }

    // Last 6 months
    const monthly: ChartDatum[] = [];
    const [yNow, mNow] = today.split('-').map(Number);
    for (let m = 5; m >= 0; m--) {
      const dt = new Date(Date.UTC(yNow, mNow - 1 - m, 1));
      const ym = dt.toISOString().slice(0, 7);
      const monthLabel = dt.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
      const mSales = sales.filter((s) => s.saleDate.startsWith(ym));
      const sSum = round2(mSales.reduce((a, b) => a + b.grandTotal, 0));
      const cogs = round2(mSales.reduce((a, b) => a + b.totalCogs, 0));
      const pSum = round2(
        purchases.filter((p) => p.purchaseDate.startsWith(ym)).reduce((a, b) => a + b.totalAmount, 0),
      );
      const eSum = round2(
        expenses.filter((e) => e.expenseDate.startsWith(ym)).reduce((a, b) => a + b.amount, 0),
      );
      monthly.push({
        label: monthLabel,
        sales: sSum,
        purchases: pSum,
        expenses: eSum,
        profit: round2(sSum - cogs),
      });
    }

    return { dailyChart: daily, weeklyChart: weekly, monthlyChart: monthly };
  }, [sales, purchases, expenses, today]);

  const isAdmin = role === 'admin';

  return (
    <div className="space-y-6">
      {/* Quick Action Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            {lang === 'ur' ? 'آج کا کاروباری خلاصہ' : 'Store Operations Overview'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {today} (PKT) · {medicines.length} registered medicines · {batches.length} tracked batches
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('pos')}
            className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-lg flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Open POS Billing</span>
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('purchases')}
              className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-medium rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>Record Purchase</span>
              <ArrowUpRight className="w-4 h-4 text-slate-500" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('inventory')}
            className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            Manage Stock
          </button>
        </div>
      </div>

      {/* 12 Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiTile
          label={t.todaySales}
          value={formatPKR(metrics.todaySalesTotal)}
          sub={`${sales.filter((s) => s.saleDate === today).length} invoice(s) today`}
          icon={<TrendingUp className="w-4 h-4 text-emerald-700" />}
          highlight="emerald"
        />
        {isAdmin && (
          <KpiTile
            label={t.todayPurchases}
            value={formatPKR(metrics.todayPurchasesTotal)}
            sub={`${purchases.filter((p) => p.purchaseDate === today).length} purchase bill(s)`}
            icon={<ShoppingBag className="w-4 h-4 text-slate-600" />}
          />
        )}
        {isAdmin && (
          <KpiTile
            label={t.todayExpenses}
            value={formatPKR(metrics.todayExpensesTotal)}
            sub={`${expenses.filter((e) => e.expenseDate === today).length} expense entries`}
            icon={<Wallet className="w-4 h-4 text-slate-600" />}
          />
        )}
        {isAdmin && (
          <KpiTile
            label={t.todayGrossProfit}
            value={formatPKR(metrics.todayGrossProfit)}
            sub="Batch-cost COGS deducted"
            icon={<Banknote className="w-4 h-4 text-emerald-700" />}
            highlight={metrics.todayGrossProfit >= 0 ? 'emerald' : 'red'}
          />
        )}
        {isAdmin && (
          <KpiTile
            label={t.todayNetProfit}
            value={formatPKR(metrics.todayNetProfit)}
            sub="Gross Profit − Today's Expenses"
            icon={<TrendingUp className="w-4 h-4 text-emerald-700" />}
            highlight={metrics.todayNetProfit >= 0 ? 'emerald' : 'red'}
          />
        )}
        <KpiTile
          label={t.totalMedicines}
          value={`${metrics.activeMedicinesCount}`}
          sub={`${metrics.totalUnits.toLocaleString('en-PK')} total units in stock`}
          icon={<Package className="w-4 h-4 text-emerald-700" />}
        />
        <KpiTile
          label={t.lowStock}
          value={`${metrics.lowStockMeds.length}`}
          sub={metrics.lowStockMeds.length > 0 ? 'Action: Reorder needed' : 'All items above minimum'}
          icon={<AlertTriangle className="w-4 h-4 text-amber-600" />}
          highlight={metrics.lowStockMeds.length > 0 ? 'amber' : undefined}
        />
        <KpiTile
          label={t.expiredMedicines}
          value={`${metrics.expiredBatches.length}`}
          sub={metrics.expiredBatches.length > 0 ? 'Blocked from POS sales' : 'Zero expired stock'}
          icon={<AlertTriangle className="w-4 h-4 text-red-600" />}
          highlight={metrics.expiredBatches.length > 0 ? 'red' : undefined}
        />
        <KpiTile
          label={t.nearExpiry}
          value={`${metrics.nearExpiryBatches.length}`}
          sub="Expiring within 90 days"
          icon={<CalendarClock className="w-4 h-4 text-amber-600" />}
          highlight={metrics.nearExpiryBatches.length > 0 ? 'amber' : undefined}
        />
        {isAdmin && (
          <KpiTile
            label={t.cashInHand}
            value={formatPKR(metrics.cashInHand)}
            sub="Opening + Cash In − Cash Out"
            icon={<Banknote className="w-4 h-4 text-emerald-700" />}
            highlight="emerald"
          />
        )}
        <KpiTile
          label={t.customerOutstanding}
          value={formatPKR(metrics.customerOutstanding)}
          sub="Receivable credit (Udhaar)"
          icon={<Users className="w-4 h-4 text-slate-600" />}
        />
        {isAdmin && (
          <KpiTile
            label={t.supplierOutstanding}
            value={formatPKR(metrics.supplierOutstanding)}
            sub="Payable to suppliers"
            icon={<Users className="w-4 h-4 text-slate-600" />}
          />
        )}
      </div>

      {/* Daily, Weekly & Monthly Sales Charts */}
      <SalesChart
        daily={dailyChart}
        weekly={weeklyChart}
        monthly={monthlyChart}
        showProfitSeries={isAdmin}
      />

      {/* Alerts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900">Low Stock Medicines</h3>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="text-xs font-medium text-emerald-700 hover:underline cursor-pointer"
            >
              View Inventory
            </button>
          </div>
          {metrics.lowStockMeds.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              All registered medicines are currently above their minimum stock levels.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2 font-medium">Medicine</th>
                    <th className="py-2 font-medium">Rack</th>
                    <th className="py-2 font-medium text-right">Available</th>
                    <th className="py-2 font-medium text-right">Min Level</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {metrics.lowStockMeds.slice(0, 8).map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50">
                      <td className="py-2.5 font-medium text-slate-900">{m.name}</td>
                      <td className="py-2.5 text-slate-500">{m.rackNumber || '—'}</td>
                      <td className="py-2.5 text-right font-mono-num font-semibold text-amber-700">
                        {m.totalQuantity}
                      </td>
                      <td className="py-2.5 text-right font-mono-num text-slate-500">
                        {m.minStockLevel}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900">Expired & Near-Expiry Batches</h3>
            <button
              type="button"
              onClick={() => onNavigate('returns')}
              className="text-xs font-medium text-emerald-700 hover:underline cursor-pointer"
            >
              Manage Expiry
            </button>
          </div>
          {metrics.expiredBatches.length === 0 && metrics.nearExpiryBatches.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              No expired or near-expiry batches within the next 90 days.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2 font-medium">Medicine · Batch</th>
                    <th className="py-2 font-medium">Expiry</th>
                    <th className="py-2 font-medium text-right">Qty</th>
                    <th className="py-2 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {[...metrics.expiredBatches, ...metrics.nearExpiryBatches]
                    .slice(0, 8)
                    .map((b) => {
                      const isExp = b.expiryDate <= today;
                      return (
                        <tr key={b.id} className="hover:bg-slate-50">
                          <td className="py-2.5 font-medium text-slate-900">
                            {b.medicineName} <span className="text-slate-400">·</span>{' '}
                            <span className="font-mono-num text-slate-600">{b.batchNumber}</span>
                          </td>
                          <td className="py-2.5 font-mono-num text-slate-700">{b.expiryDate}</td>
                          <td className="py-2.5 text-right font-mono-num">{b.quantity}</td>
                          <td className="py-2.5 text-right font-medium">
                            {isExp ? (
                              <span className="text-red-700">Expired</span>
                            ) : (
                              <span className="text-amber-700">Near Expiry</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function KpiTile({
  label,
  value,
  sub,
  icon,
  highlight,
}: {
  label: string;
  value: string;
  sub: string;
  icon: React.ReactNode;
  highlight?: 'emerald' | 'amber' | 'red';
}) {
  const valueColor =
    highlight === 'emerald'
      ? 'text-emerald-800'
      : highlight === 'amber'
      ? 'text-amber-700'
      : highlight === 'red'
      ? 'text-red-700'
      : 'text-slate-900';

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-500 truncate">{label}</span>
        {icon}
      </div>
      <div className={`text-xl font-bold font-mono-num tracking-tight ${valueColor}`}>
        {value}
      </div>
      <div className="text-[11px] text-slate-500 truncate">{sub}</div>
    </div>
  );
}
