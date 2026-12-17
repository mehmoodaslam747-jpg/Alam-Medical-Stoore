export type UserRole = 'admin' | 'cashier';
export type LangMode = 'en' | 'ur';

export interface StoreSetting {
  id: string;
  storeName: string;
  storeAddress: string;
  storePhone: string;
  openingCashBalance: number;
  lastAutoBackupDate: string;
  terminalPinHash: string;
  updatedBy: string;
  updatedAt: unknown;
}

export interface StaffMember {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  active: boolean;
  createdBy: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface Medicine {
  id: string;
  name: string;
  genericName: string;
  companyName: string;
  category: string;
  barcode: string;
  minStockLevel: number;
  rackNumber: string;
  totalQuantity: number;
  totalDamagedQuantity: number;
  createdBy: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface MedicineBatch {
  id: string;
  medicineId: string;
  medicineName: string;
  batchNumber: string;
  purchasePrice: number;
  salePrice: number;
  quantity: number;
  damagedQuantity: number;
  mfgDate: string;
  expiryDate: string;
  createdBy: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface MedicineWithBatches extends Medicine {
  batches: MedicineBatch[];
}

export interface Supplier {
  id: string;
  name: string;
  contactNumber: string;
  address: string;
  totalPurchases: number;
  totalPaid: number;
  totalReturned: number;
  outstandingBalance: number;
  createdBy: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface SupplierPayment {
  id: string;
  supplierId: string;
  supplierName: string;
  paymentDate: string;
  amount: number;
  paymentMethod: string;
  referenceNote: string;
  createdBy: string;
  createdAt: unknown;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  address: string;
  totalPurchases: number;
  totalPaid: number;
  totalReturned: number;
  outstandingBalance: number;
  createdBy: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface CustomerPayment {
  id: string;
  customerId: string;
  customerName: string;
  paymentDate: string;
  amount: number;
  paymentMethod: string;
  referenceNote: string;
  createdBy: string;
  createdAt: unknown;
}

export interface PurchaseItem {
  medicineId: string;
  medicineName: string;
  batchId: string;
  batchNumber: string;
  mfgDate: string;
  expiryDate: string;
  quantity: number;
  freeQuantity: number;
  purchaseRate: number;
  salePrice: number;
  lineTotal: number;
}

export interface Purchase {
  id: string;
  invoiceNumber: string;
  supplierId: string;
  supplierName: string;
  purchaseDate: string;
  subtotal: number;
  discount: number;
  totalAmount: number;
  paidAmount: number;
  remainingBalance: number;
  paymentMethod: string;
  notes: string;
  items: PurchaseItem[];
  createdBy: string;
  createdAt: unknown;
}

export interface SaleItem {
  medicineId: string;
  batchId: string;
  medicineName: string;
  batchNumber: string;
  expiryDate: string;
  quantity: number;
  unitSalePrice: number;
  unitCostPrice: number;
  lineTotal: number;
  lineCogs: number;
}

export interface Sale {
  id: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  saleDate: string;
  subtotal: number;
  discount: number;
  grandTotal: number;
  totalCogs: number;
  paymentType: 'Cash' | 'Partial' | 'Credit';
  paidAmount: number;
  changeReturned: number;
  remainingBalance: number;
  cashierName: string;
  items: SaleItem[];
  createdBy: string;
  createdAt: unknown;
}

export const EXPENSE_CATEGORIES = [
  'Shop Rent',
  'Electricity Bill',
  'Staff Salary',
  'Internet Bill',
  'Transportation',
  'Tea and Food',
  'Maintenance',
  'Other Expenses',
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export interface Expense {
  id: string;
  expenseDate: string;
  category: ExpenseCategory;
  description: string;
  amount: number;
  paymentMethod: string;
  createdBy: string;
  createdAt: unknown;
}

export type CashbookEntryType =
  | 'Cash Sale'
  | 'Cash Purchase'
  | 'Expense Payment'
  | 'Customer Payment'
  | 'Supplier Payment'
  | 'Cash In'
  | 'Cash Out'
  | 'Customer Return Refund'
  | 'Supplier Return Refund'
  | 'Opening Balance';

export interface CashbookEntry {
  id: string;
  entryDate: string;
  entryType: CashbookEntryType;
  direction: 'IN' | 'OUT';
  amount: number;
  referenceType: string;
  referenceId: string;
  description: string;
  createdBy: string;
  createdAt: unknown;
}

export type ReturnRecordType =
  | 'Customer Return'
  | 'Supplier Return'
  | 'Damaged'
  | 'Expired'
  | 'Stock Adjustment';

export interface ReturnAdjustment {
  id: string;
  recordType: ReturnRecordType;
  recordDate: string;
  medicineId: string;
  medicineName: string;
  batchId: string;
  batchNumber: string;
  quantity: number;
  unitValue: number;
  totalFinancialImpact: number;
  cashRefunded: number;
  customerId: string;
  customerName: string;
  supplierId: string;
  supplierName: string;
  reason: string;
  restockable: boolean;
  createdBy: string;
  createdAt: unknown;
}

export interface AuditLog {
  id: string;
  userId: string;
  username: string;
  userRole: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt: unknown;
}

export interface BackupLog {
  id: string;
  filename: string;
  backupType: 'auto' | 'manual';
  recordCount: number;
  sizeBytes: number;
  snapshotJson: string;
  createdBy: string;
  createdAt: unknown;
}

export type AppModule =
  | 'dashboard'
  | 'pos'
  | 'inventory'
  | 'purchases'
  | 'customers'
  | 'suppliers'
  | 'expenses'
  | 'profit_loss'
  | 'cashbook'
  | 'returns'
  | 'reports'
  | 'security';
