import { LangMode } from './types';

export interface Dictionary {
  storeName: string;
  storeSubtitle: string;
  dashboard: string;
  posBilling: string;
  inventory: string;
  purchases: string;
  customers: string;
  suppliers: string;
  expenses: string;
  profitLoss: string;
  cashbook: string;
  returns: string;
  reports: string;
  security: string;
  todaySales: string;
  todayPurchases: string;
  todayExpenses: string;
  todayGrossProfit: string;
  todayNetProfit: string;
  totalMedicines: string;
  lowStock: string;
  expiredMedicines: string;
  nearExpiry: string;
  cashInHand: string;
  customerOutstanding: string;
  supplierOutstanding: string;
  searchPlaceholder: string;
  addMedicine: string;
  completeSale: string;
  printReceipt: string;
  logout: string;
  lockScreen: string;
  adminRole: string;
  cashierRole: string;
}

export const TRANSLATIONS: Record<LangMode, Dictionary> = {
  en: {
    storeName: 'ALAM MEDICAL STORE',
    storeSubtitle: 'Pharmacy Management · Pakistan (PKR)',
    dashboard: 'Dashboard',
    posBilling: 'POS Billing',
    inventory: 'Medicines & Stock',
    purchases: 'Purchases',
    customers: 'Customers',
    suppliers: 'Suppliers',
    expenses: 'Expenses',
    profitLoss: 'Profit & Loss',
    cashbook: 'Cashbook',
    returns: 'Returns & Damage',
    reports: 'Reports & Export',
    security: 'Security & Backup',
    todaySales: "Today's Sales",
    todayPurchases: "Today's Purchases",
    todayExpenses: "Today's Expenses",
    todayGrossProfit: "Today's Gross Profit",
    todayNetProfit: "Today's Net Profit",
    totalMedicines: 'Medicines in Stock',
    lowStock: 'Low Stock Alerts',
    expiredMedicines: 'Expired Batches',
    nearExpiry: 'Near Expiry (90d)',
    cashInHand: 'Cash in Hand',
    customerOutstanding: 'Customer Receivable',
    supplierOutstanding: 'Supplier Payable',
    searchPlaceholder: 'Search by medicine, generic, or barcode...',
    addMedicine: 'Add Medicine',
    completeSale: 'Complete Sale & Bill',
    printReceipt: 'Print Receipt',
    logout: 'Sign Out',
    lockScreen: 'Lock Terminal',
    adminRole: 'Admin',
    cashierRole: 'Cashier',
  },
  ur: {
    storeName: 'عالم میڈیکل اسٹور',
    storeSubtitle: 'فارمیسی مینجمنٹ · پاکستان (PKR)',
    dashboard: 'ڈیش بورڈ (Dashboard)',
    posBilling: 'بلنگ / سیلز (POS)',
    inventory: 'ادویات اور اسٹاک',
    purchases: 'خریداری (Purchases)',
    customers: 'کسٹمر کھاتہ',
    suppliers: 'سپلائر کھاتہ',
    expenses: 'اخراجات (Expenses)',
    profitLoss: 'منافع و نقصان',
    cashbook: 'کیش بک (Cashbook)',
    returns: 'واپسی اور خراب مال',
    reports: 'رپورٹس اور ایکسپورٹ',
    security: 'سیکیورٹی اور بیک اپ',
    todaySales: 'آج کی فروخت (Sales)',
    todayPurchases: 'آج کی خریداری',
    todayExpenses: 'آج کے اخراجات',
    todayGrossProfit: 'آج کا مجموعی منافع',
    todayNetProfit: 'آج کا خالص منافع',
    totalMedicines: 'دستیاب ادویات',
    lowStock: 'کم اسٹاک الرٹ',
    expiredMedicines: 'ایکسپائر ادویات',
    nearExpiry: 'قریب المیعاد (90 دن)',
    cashInHand: 'ہاتھ میں نقد رقم',
    customerOutstanding: 'کسٹمر بقایا (ادھار)',
    supplierOutstanding: 'سپلائر واجب الادا',
    searchPlaceholder: 'دوائی کا نام، فارمولا یا بارکوڈ لکھیں...',
    addMedicine: 'نئی دوائی شامل کریں',
    completeSale: 'بل مکمل کریں',
    printReceipt: 'رسید پرنٹ کریں',
    logout: 'لاگ آؤٹ',
    lockScreen: 'اسکرین لاک',
    adminRole: 'ایڈمن',
    cashierRole: 'کیشیئر',
  },
};
