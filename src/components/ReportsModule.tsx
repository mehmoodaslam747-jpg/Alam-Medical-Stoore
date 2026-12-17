import React, { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, FileText, Printer } from 'lucide-react';
import { usePharmacy } from '../context/PharmacyContext';
import { ExportOptions, exportToCSV, exportToExcel, exportToPDF } from '../utils/exporters';
import { addDaysToDate, formatPKR, getPakistanToday, round2 } from '../utils/format';

type ReportKind =
  | 'sales'
  | 'purchases'
  | 'stock'
  | 'expiry'
  | 'profit_loss'
  | 'expenses'
  | 'supplier_ledger'
  | 'customer_ledger'
  | 'cashbook'
  | 'daily_closing';

const REPORT_TABS: Array<{ id: ReportKind; label: string }> = [
  { id: 'sales', label: 'Sales Report' },
  { id: 'purchases', label: 'Purchase Report' },
  { id: 'stock', label: 'Stock Report' },
  { id: 'expiry', label: 'Expiry Report' },
  { id: 'profit_loss', label: 'Profit & Loss' },
  { id: 'expenses', label: 'Expense Report' },
  { id: 'supplier_ledger', label: 'Supplier Ledger' },
  { id: 'customer_ledger', label: 'Customer Ledger' },
  { id: 'cashbook', label: 'Cashbook' },
  { id: 'daily_closing', label: 'Daily Closing Report' },
];

export function ReportsModule() {
  const {
    sales,
    purchases,
    medicines,
    batches,
    expenses,
    suppliers,
    customers,
    cashbook,
    returns,
    storeSettings,
  } = usePharmacy();
  const today = getPakistanToday();

  const [reportKind, setReportKind] = useState<ReportKind>('sales');
  const [startDate, setStartDate] = useState(() => `${today.slice(0, 7)}-01`);
  const [endDate, setEndDate] = useState(today);

  const exportData = useMemo<ExportOptions>(() => {
    const subtitle = `Period: ${startDate} to ${endDate}`;

    if (reportKind === 'sales') {
      const list = sales.filter((s) => s.saleDate >= startDate && s.saleDate <= endDate);
      const total = round2(list.reduce((a, b) => a + b.grandTotal, 0));
      const cogs = round2(list.reduce((a, b) => a + b.totalCogs, 0));
      return {
        title: 'Sales Report',
        subtitle,
        filename: 'alam_sales_report',
        columns: [
          { header: 'Invoice #', key: 'invoiceNumber', width: 20 },
          { header: 'Date', key: 'saleDate', width: 14 },
          { header: 'Customer', key: 'customerName', width: 24 },
          { header: 'Payment', key: 'paymentType', width: 12 },
          { header: 'Grand Total (PKR)', key: 'grandTotal', width: 18, align: 'right' },
          { header: 'COGS (PKR)', key: 'cogs', width: 16, align: 'right' },
          { header: 'Profit (PKR)', key: 'profit', width: 16, align: 'right' },
        ],
        rows: list.map((s) => ({
          invoiceNumber: s.invoiceNumber,
          saleDate: s.saleDate,
          customerName: s.customerName,
          paymentType: s.paymentType,
          grandTotal: round2(s.grandTotal),
          cogs: round2(s.totalCogs),
          profit: round2(s.grandTotal - s.totalCogs),
        })),
        summaryRows: [
          { label: 'Total Sales', value: formatPKR(total, true) },
          { label: 'Total COGS', value: formatPKR(cogs, true) },
          { label: 'Gross Profit', value: formatPKR(total - cogs, true) },
        ],
      };
    }

    if (reportKind === 'purchases') {
      const list = purchases.filter((p) => p.purchaseDate >= startDate && p.purchaseDate <= endDate);
      const total = round2(list.reduce((a, b) => a + b.totalAmount, 0));
      const paid = round2(list.reduce((a, b) => a + b.paidAmount, 0));
      return {
        title: 'Purchase Report',
        subtitle,
        filename: 'alam_purchase_report',
        columns: [
          { header: 'Invoice #', key: 'invoiceNumber', width: 20 },
          { header: 'Date', key: 'purchaseDate', width: 14 },
          { header: 'Supplier', key: 'supplierName', width: 26 },
          { header: 'Total (PKR)', key: 'totalAmount', width: 16, align: 'right' },
          { header: 'Paid (PKR)', key: 'paidAmount', width: 16, align: 'right' },
          { header: 'Balance (PKR)', key: 'remainingBalance', width: 16, align: 'right' },
        ],
        rows: list.map((p) => ({
          invoiceNumber: p.invoiceNumber,
          purchaseDate: p.purchaseDate,
          supplierName: p.supplierName,
          totalAmount: round2(p.totalAmount),
          paidAmount: round2(p.paidAmount),
          remainingBalance: round2(p.remainingBalance),
        })),
        summaryRows: [
          { label: 'Total Purchases', value: formatPKR(total, true) },
          { label: 'Total Paid', value: formatPKR(paid, true) },
        ],
      };
    }

    if (reportKind === 'stock') {
      const totalVal = round2(batches.reduce((s, b) => s + b.quantity * b.purchasePrice, 0));
      return {
        title: 'Stock Valuation & Inventory Report',
        subtitle: `As of ${today}`,
        filename: 'alam_stock_report',
        columns: [
          { header: 'Medicine', key: 'name', width: 26 },
          { header: 'Generic', key: 'genericName', width: 20 },
          { header: 'Company', key: 'companyName', width: 18 },
          { header: 'Rack', key: 'rackNumber', width: 10 },
          { header: 'Available Qty', key: 'totalQuantity', width: 14, align: 'right' },
          { header: 'Min Level', key: 'minStockLevel', width: 12, align: 'right' },
          { header: 'Status', key: 'status', width: 14 },
        ],
        rows: medicines.map((m) => ({
          name: m.name,
          genericName: m.genericName || '—',
          companyName: m.companyName || '—',
          rackNumber: m.rackNumber || '—',
          totalQuantity: m.totalQuantity,
          minStockLevel: m.minStockLevel,
          status: m.totalQuantity <= m.minStockLevel ? 'Low Stock' : 'Nominal',
        })),
        summaryRows: [
          { label: 'Total Medicines', value: String(medicines.length) },
          { label: 'Total Stock Cost Value', value: formatPKR(totalVal, true) },
        ],
      };
    }

    if (reportKind === 'expiry') {
      const cutoff = addDaysToDate(today, 90);
      const list = batches
        .filter((b) => b.quantity > 0 && b.expiryDate <= cutoff)
        .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
      return {
        title: 'Expired & Near-Expiry Report (Next 90 Days)',
        subtitle: `Checked as of ${today}`,
        filename: 'alam_expiry_report',
        columns: [
          { header: 'Medicine', key: 'medicineName', width: 26 },
          { header: 'Batch No', key: 'batchNumber', width: 16 },
          { header: 'Expiry Date', key: 'expiryDate', width: 14 },
          { header: 'Qty', key: 'quantity', width: 10, align: 'right' },
          { header: 'Cost Value (PKR)', key: 'costVal', width: 16, align: 'right' },
          { header: 'Status', key: 'status', width: 16 },
        ],
        rows: list.map((b) => ({
          medicineName: b.medicineName,
          batchNumber: b.batchNumber,
          expiryDate: b.expiryDate,
          quantity: b.quantity,
          costVal: round2(b.quantity * b.purchasePrice),
          status: b.expiryDate <= today ? 'EXPIRED' : 'Near Expiry',
        })),
        summaryRows: [{ label: 'Affected Batches', value: String(list.length) }],
      };
    }

    if (reportKind === 'profit_loss') {
      const pSales = sales.filter((s) => s.saleDate >= startDate && s.saleDate <= endDate);
      const pExp = expenses.filter((e) => e.expenseDate >= startDate && e.expenseDate <= endDate);
      const pRet = returns.filter(
        (r) => r.recordDate >= startDate && r.recordDate <= endDate && r.recordType === 'Customer Return',
      );
      const grossSales = round2(pSales.reduce((a, b) => a + b.grandTotal, 0));
      const retTotal = round2(pRet.reduce((a, b) => a + b.totalFinancialImpact, 0));
      const netSales = round2(grossSales - retTotal);
      const cogs = round2(pSales.reduce((a, b) => a + b.totalCogs, 0));
      const grossProfit = round2(netSales - cogs);
      const expTotal = round2(pExp.reduce((a, b) => a + b.amount, 0));
      const netProfit = round2(grossProfit - expTotal);

      return {
        title: 'Profit & Loss Report',
        subtitle,
        filename: 'alam_profit_loss_report',
        columns: [
          { header: 'Line Item', key: 'item', width: 42 },
          { header: 'Amount (PKR)', key: 'amount', width: 22, align: 'right' },
        ],
        rows: [
          { item: 'Gross Sales', amount: grossSales },
          { item: 'Less: Customer Returns', amount: -retTotal },
          { item: 'Net Sales', amount: netSales },
          { item: 'Less: Cost of Goods Sold (Batch Cost)', amount: -cogs },
          { item: 'Gross Profit', amount: grossProfit },
          { item: 'Less: Operating Expenses', amount: -expTotal },
          { item: 'Net Profit', amount: netProfit },
        ],
        summaryRows: [{ label: 'Net Profit', value: formatPKR(netProfit, true) }],
      };
    }

    if (reportKind === 'expenses') {
      const list = expenses.filter((e) => e.expenseDate >= startDate && e.expenseDate <= endDate);
      const total = round2(list.reduce((a, b) => a + b.amount, 0));
      return {
        title: 'Expense Report',
        subtitle,
        filename: 'alam_expense_report',
        columns: [
          { header: 'Date', key: 'expenseDate', width: 14 },
          { header: 'Category', key: 'category', width: 20 },
          { header: 'Description', key: 'description', width: 32 },
          { header: 'Method', key: 'paymentMethod', width: 16 },
          { header: 'Amount (PKR)', key: 'amount', width: 16, align: 'right' },
        ],
        rows: list.map((e) => ({
          expenseDate: e.expenseDate,
          category: e.category,
          description: e.description,
          paymentMethod: e.paymentMethod,
          amount: round2(e.amount),
        })),
        summaryRows: [{ label: 'Total Expenses', value: formatPKR(total, true) }],
      };
    }

    if (reportKind === 'supplier_ledger') {
      const totalBal = round2(suppliers.reduce((a, b) => a + b.outstandingBalance, 0));
      return {
        title: 'Supplier Ledger',
        subtitle: `As of ${today}`,
        filename: 'alam_supplier_ledger',
        columns: [
          { header: 'Supplier Name', key: 'name', width: 26 },
          { header: 'Contact', key: 'contactNumber', width: 16 },
          { header: 'Purchases (PKR)', key: 'totalPurchases', width: 16, align: 'right' },
          { header: 'Paid (PKR)', key: 'totalPaid', width: 16, align: 'right' },
          { header: 'Returned (PKR)', key: 'totalReturned', width: 16, align: 'right' },
          { header: 'Balance Payable (PKR)', key: 'outstandingBalance', width: 20, align: 'right' },
        ],
        rows: suppliers.map((s) => ({
          name: s.name,
          contactNumber: s.contactNumber || '—',
          totalPurchases: round2(s.totalPurchases),
          totalPaid: round2(s.totalPaid),
          totalReturned: round2(s.totalReturned || 0),
          outstandingBalance: round2(s.outstandingBalance),
        })),
        summaryRows: [{ label: 'Total Payable to Suppliers', value: formatPKR(totalBal, true) }],
      };
    }

    if (reportKind === 'customer_ledger') {
      const totalBal = round2(customers.reduce((a, b) => a + b.outstandingBalance, 0));
      return {
        title: 'Customer Ledger',
        subtitle: `As of ${today}`,
        filename: 'alam_customer_ledger',
        columns: [
          { header: 'Customer Name', key: 'name', width: 26 },
          { header: 'Phone', key: 'phone', width: 16 },
          { header: 'Purchases (PKR)', key: 'totalPurchases', width: 16, align: 'right' },
          { header: 'Paid (PKR)', key: 'totalPaid', width: 16, align: 'right' },
          { header: 'Returned (PKR)', key: 'totalReturned', width: 16, align: 'right' },
          { header: 'Receivable (PKR)', key: 'outstandingBalance', width: 18, align: 'right' },
        ],
        rows: customers.map((c) => ({
          name: c.name,
          phone: c.phone || '—',
          totalPurchases: round2(c.totalPurchases),
          totalPaid: round2(c.totalPaid),
          totalReturned: round2(c.totalReturned || 0),
          outstandingBalance: round2(c.outstandingBalance),
        })),
        summaryRows: [{ label: 'Total Receivable from Customers', value: formatPKR(totalBal, true) }],
      };
    }

    if (reportKind === 'cashbook') {
      const list = cashbook.filter((c) => c.entryDate >= startDate && c.entryDate <= endDate);
      const totalIn = round2(list.filter((c) => c.direction === 'IN').reduce((a, b) => a + b.amount, 0));
      const totalOut = round2(list.filter((c) => c.direction === 'OUT').reduce((a, b) => a + b.amount, 0));
      return {
        title: 'Cashbook Report',
        subtitle,
        filename: 'alam_cashbook_report',
        columns: [
          { header: 'Date', key: 'entryDate', width: 14 },
          { header: 'Type', key: 'entryType', width: 22 },
          { header: 'Description', key: 'description', width: 32 },
          { header: 'Cash In (PKR)', key: 'cashIn', width: 16, align: 'right' },
          { header: 'Cash Out (PKR)', key: 'cashOut', width: 16, align: 'right' },
        ],
        rows: list.map((c) => ({
          entryDate: c.entryDate,
          entryType: c.entryType,
          description: c.description,
          cashIn: c.direction === 'IN' ? round2(c.amount) : 0,
          cashOut: c.direction === 'OUT' ? round2(c.amount) : 0,
        })),
        summaryRows: [
          { label: 'Total Cash In', value: formatPKR(totalIn, true) },
          { label: 'Total Cash Out', value: formatPKR(totalOut, true) },
        ],
      };
    }

    // Daily Closing Report (uses endDate as closing date)
    const closeDate = endDate;
    const daySales = sales.filter((s) => s.saleDate === closeDate);
    const dayPurchases = purchases.filter((p) => p.purchaseDate === closeDate);
    const dayExpenses = expenses.filter((e) => e.expenseDate === closeDate);
    const dayCash = cashbook.filter((c) => c.entryDate === closeDate);

    const daySalesTotal = round2(daySales.reduce((a, b) => a + b.grandTotal, 0));
    const dayCogs = round2(daySales.reduce((a, b) => a + b.totalCogs, 0));
    const dayPurTotal = round2(dayPurchases.reduce((a, b) => a + b.totalAmount, 0));
    const dayExpTotal = round2(dayExpenses.reduce((a, b) => a + b.amount, 0));
    const dayCashIn = round2(dayCash.filter((c) => c.direction === 'IN').reduce((a, b) => a + b.amount, 0));
    const dayCashOut = round2(dayCash.filter((c) => c.direction === 'OUT').reduce((a, b) => a + b.amount, 0));
    const allIn = cashbook.filter((c) => c.direction === 'IN').reduce((a, b) => a + b.amount, 0);
    const allOut = cashbook.filter((c) => c.direction === 'OUT').reduce((a, b) => a + b.amount, 0);
    const closingHand = round2((storeSettings?.openingCashBalance || 0) + allIn - allOut);

    return {
      title: `Daily Closing Report (${closeDate})`,
      subtitle: `Store: ALAM MEDICAL STORE`,
      filename: 'alam_daily_closing',
      columns: [
        { header: 'Closing Metric', key: 'metric', width: 42 },
        { header: 'Amount (PKR)', key: 'amount', width: 22, align: 'right' },
      ],
      rows: [
        { metric: 'Total Sales Today', amount: daySalesTotal },
        { metric: 'Cost of Goods Sold Today', amount: dayCogs },
        { metric: 'Gross Profit Today', amount: round2(daySalesTotal - dayCogs) },
        { metric: 'Purchases Recorded Today', amount: dayPurTotal },
        { metric: 'Expenses Today', amount: dayExpTotal },
        { metric: 'Net Profit Today', amount: round2(daySalesTotal - dayCogs - dayExpTotal) },
        { metric: 'Cash Inflow Today', amount: dayCashIn },
        { metric: 'Cash Outflow Today', amount: dayCashOut },
        { metric: 'Current Cash in Hand (Closing Balance)', amount: closingHand },
      ],
      summaryRows: [{ label: 'Cash in Hand', value: formatPKR(closingHand, true) }],
    };
  }, [
    reportKind,
    startDate,
    endDate,
    today,
    sales,
    purchases,
    medicines,
    batches,
    expenses,
    suppliers,
    customers,
    cashbook,
    returns,
    storeSettings,
  ]);

  return (
    <div className="space-y-5">
      <div className="no-print bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Reports & Exports Center</h2>
            <p className="text-xs text-slate-500">
              Generate printable and downloadable PDF, Excel (.xlsx), and CSV reports
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => exportToPDF(exportData)}
              className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Export PDF</span>
            </button>
            <button
              type="button"
              onClick={() => exportToExcel(exportData)}
              className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              <span>Export Excel</span>
            </button>
            <button
              type="button"
              onClick={() => exportToCSV(exportData)}
              className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-slate-600" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-slate-600" />
              <span>Print</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg">
            {REPORT_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setReportKind(tab.id)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                  reportKind === tab.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-mono-num"
            />
            <span className="text-xs text-slate-400">to</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-mono-num"
            />
          </div>
        </div>
      </div>

      {/* Printable Report Preview */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="border-b border-slate-200 pb-3 flex flex-wrap justify-between items-end gap-2">
          <div>
            <div className="text-xs font-bold text-emerald-700">ALAM MEDICAL STORE</div>
            <h3 className="text-base font-bold text-slate-900">{exportData.title}</h3>
            {exportData.subtitle && <p className="text-xs text-slate-500">{exportData.subtitle}</p>}
          </div>
          <div className="text-xs text-slate-500 font-mono-num">
            {exportData.rows.length} row(s) · Currency: PKR
          </div>
        </div>

        {exportData.rows.length === 0 ? (
          <p className="text-xs text-slate-500 py-8 text-center">
            No records match this report and date range.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
                  {exportData.columns.map((col) => (
                    <th
                      key={col.key}
                      className={`py-2.5 px-3 font-semibold ${
                        col.align === 'right' ? 'text-right' : 'text-left'
                      }`}
                    >
                      {col.header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {exportData.rows.map((r, idx) => (
                  <tr key={idx} className="hover:bg-slate-50">
                    {exportData.columns.map((col) => (
                      <td
                        key={col.key}
                        className={`py-2.5 px-3 ${
                          col.align === 'right' ? 'text-right font-mono-num' : 'text-slate-800'
                        }`}
                      >
                        {String(r[col.key] ?? '')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {exportData.summaryRows && exportData.summaryRows.length > 0 && (
          <div className="border-t border-slate-200 pt-3 flex flex-wrap gap-6">
            {exportData.summaryRows.map((s) => (
              <div key={s.label} className="text-xs">
                <span className="text-slate-500">{s.label}: </span>
                <span className="font-mono-num font-bold text-emerald-800">{s.value}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
