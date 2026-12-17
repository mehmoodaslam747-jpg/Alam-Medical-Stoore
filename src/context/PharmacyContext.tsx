import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { collection, doc, getDoc, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  AuditLog,
  BackupLog,
  CashbookEntry,
  Customer,
  CustomerPayment,
  Expense,
  LangMode,
  Medicine,
  MedicineBatch,
  MedicineWithBatches,
  Purchase,
  ReturnAdjustment,
  Sale,
  StaffMember,
  StoreSetting,
  Supplier,
  SupplierPayment,
  UserRole,
} from '../types';
import { createBackupSnapshot, ensureStoreSettings } from '../services/pharmacyService';
import { getPakistanToday } from '../utils/format';

interface PharmacyContextValue {
  authReady: boolean;
  user: User | null;
  role: UserRole | null;
  isAuthorized: boolean;
  staffProfile: StaffMember | null;
  lang: LangMode;
  setLang: (lang: LangMode) => void;
  signInGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  authError: string | null;
  dataLoading: boolean;
  storeSettings: StoreSetting | null;
  medicines: Medicine[];
  batches: MedicineBatch[];
  medicinesWithBatches: MedicineWithBatches[];
  suppliers: Supplier[];
  supplierPayments: SupplierPayment[];
  customers: Customer[];
  customerPayments: CustomerPayment[];
  purchases: Purchase[];
  sales: Sale[];
  expenses: Expense[];
  cashbook: CashbookEntry[];
  returns: ReturnAdjustment[];
  auditLogs: AuditLog[];
  backups: BackupLog[];
  staffList: StaffMember[];
  actor: { username: string; role: UserRole };
}

const PharmacyContext = createContext<PharmacyContextValue | null>(null);

export function PharmacyProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [staffProfile, setStaffProfile] = useState<StaffMember | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [lang, setLang] = useState<LangMode>('en');
  const [dataLoading, setDataLoading] = useState(true);

  const [storeSettings, setStoreSettings] = useState<StoreSetting | null>(null);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [batches, setBatches] = useState<MedicineBatch[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [supplierPayments, setSupplierPayments] = useState<SupplierPayment[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customerPayments, setCustomerPayments] = useState<CustomerPayment[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [cashbook, setCashbook] = useState<CashbookEntry[]>([]);
  const [returns, setReturns] = useState<ReturnAdjustment[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [backups, setBackups] = useState<BackupLog[]>([]);
  const [staffList, setStaffList] = useState<StaffMember[]>([]);

  const autoBackupRanRef = useRef<string>('');

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthError(null);

      if (!firebaseUser || !firebaseUser.email) {
        setRole(null);
        setIsAuthorized(false);
        setStaffProfile(null);
        setAuthReady(true);
        setDataLoading(false);
        return;
      }

      const emailLower = firebaseUser.email.toLowerCase();
      try {
        if (emailLower === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
          setRole('admin');
          setIsAuthorized(true);
          setStaffProfile({
            id: emailLower,
            email: emailLower,
            fullName: firebaseUser.displayName || 'Store Owner (Admin)',
            role: 'admin',
            active: true,
            createdBy: firebaseUser.uid,
            createdAt: '',
            updatedAt: '',
          });
        } else {
          const staffSnap = await getDoc(doc(db, 'staff', emailLower));
          if (staffSnap.exists()) {
            const sData = staffSnap.data() as Omit<StaffMember, 'id'>;
            if (sData.active) {
              setRole(sData.role);
              setIsAuthorized(true);
              setStaffProfile({ id: staffSnap.id, ...sData });
            } else {
              setRole(null);
              setIsAuthorized(false);
              setStaffProfile(null);
              setAuthError('Your staff account is currently deactivated. Contact Store Admin.');
            }
          } else {
            setRole(null);
            setIsAuthorized(false);
            setStaffProfile(null);
            setAuthError(
              `Account ${emailLower} is not registered as authorized staff for Alam Medical Store. Ask the Admin (${BOOTSTRAPPED_ADMIN_EMAIL}) to add your email in Security & Staff Access.`,
            );
          }
        }
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Unable to verify staff permissions.');
        setIsAuthorized(false);
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  // Subscribe to authorized collections
  useEffect(() => {
    if (!authReady || !user || !isAuthorized || !role) {
      return;
    }

    setDataLoading(true);
    ensureStoreSettings(user.email || '').then((s) => setStoreSettings(s)).catch(console.error);

    const unsubs: Array<() => void> = [];

    const subscribeCol = <T,>(
      colName: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>,
      maxRows = 500,
      orderField?: string,
    ) => {
      const q = orderField
        ? query(collection(db, colName), orderBy(orderField, 'desc'), limit(maxRows))
        : query(collection(db, colName), limit(maxRows));
      const u = onSnapshot(
        q,
        (snap) => {
          setter(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) }) as T));
        },
        (error) => handleFirestoreError(error, OperationType.LIST, colName),
      );
      unsubs.push(u);
    };

    // Settings live listener
    unsubs.push(
      onSnapshot(
        doc(db, 'store_settings', 'main'),
        (snap) => {
          if (snap.exists()) {
            setStoreSettings({ id: snap.id, ...(snap.data() as Omit<StoreSetting, 'id'>) });
          }
        },
        (error) => handleFirestoreError(error, OperationType.GET, 'store_settings/main'),
      ),
    );

    // Collections accessible to all active staff (Admin + Cashier)
    subscribeCol<Medicine>('medicines', setMedicines, 800);
    subscribeCol<MedicineBatch>('batches', setBatches, 1500);
    subscribeCol<Customer>('customers', setCustomers, 600);
    subscribeCol<CustomerPayment>('customer_payments', setCustomerPayments, 500, 'createdAt');
    subscribeCol<Sale>('sales', setSales, 600, 'createdAt');
    subscribeCol<ReturnAdjustment>('returns', setReturns, 500, 'createdAt');

    // Admin-only collections
    if (role === 'admin') {
      subscribeCol<Supplier>('suppliers', setSuppliers, 400);
      subscribeCol<SupplierPayment>('supplier_payments', setSupplierPayments, 500, 'createdAt');
      subscribeCol<Purchase>('purchases', setPurchases, 500, 'createdAt');
      subscribeCol<Expense>('expenses', setExpenses, 500, 'createdAt');
      subscribeCol<CashbookEntry>('cashbook', setCashbook, 800, 'createdAt');
      subscribeCol<AuditLog>('audit_logs', setAuditLogs, 400, 'createdAt');
      subscribeCol<BackupLog>('backups', setBackups, 60, 'createdAt');
      subscribeCol<StaffMember>('staff', setStaffList, 100);
    }

    setDataLoading(false);

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, user, isAuthorized, role]);

  // Daily Automatic Backup for Admin
  useEffect(() => {
    if (!isAuthorized || role !== 'admin' || !storeSettings) return;
    const todayPKT = getPakistanToday();
    if (storeSettings.lastAutoBackupDate === todayPKT) return;
    if (autoBackupRanRef.current === todayPKT) return;
    autoBackupRanRef.current = todayPKT;

    const timer = setTimeout(() => {
      createBackupSnapshot('auto', {
        username: staffProfile?.fullName || user?.email || 'Admin',
        role: 'admin',
      }).catch((err) => console.error('Auto backup skipped:', err));
    }, 4000);

    return () => clearTimeout(timer);
  }, [isAuthorized, role, storeSettings, staffProfile, user]);

  const medicinesWithBatches = useMemo<MedicineWithBatches[]>(() => {
    const batchMap = new Map<string, MedicineBatch[]>();
    for (const b of batches) {
      const arr = batchMap.get(b.medicineId) || [];
      arr.push(b);
      batchMap.set(b.medicineId, arr);
    }
    return medicines
      .map((m) => {
        const medBatches = (batchMap.get(m.id) || []).sort((a, b) =>
          a.expiryDate.localeCompare(b.expiryDate),
        );
        return {
          ...m,
          batches: medBatches,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [medicines, batches]);

  const signInGoogle = async () => {
    setAuthError(null);
    await signInWithPopup(auth, googleProvider);
  };

  const signOutUser = async () => {
    await signOut(auth);
  };

  const actor = useMemo(
    () => ({
      username: staffProfile?.fullName || user?.email || 'Operator',
      role: role || 'cashier',
    }),
    [staffProfile, user, role],
  );

  return (
    <PharmacyContext.Provider
      value={{
        authReady,
        user,
        role,
        isAuthorized,
        staffProfile,
        lang,
        setLang,
        signInGoogle,
        signOutUser,
        authError,
        dataLoading,
        storeSettings,
        medicines,
        batches,
        medicinesWithBatches,
        suppliers,
        supplierPayments,
        customers,
        customerPayments,
        purchases,
        sales,
        expenses,
        cashbook,
        returns,
        auditLogs,
        backups,
        staffList,
        actor,
      }}
    >
      {children}
    </PharmacyContext.Provider>
  );
}

export function usePharmacy() {
  const ctx = useContext(PharmacyContext);
  if (!ctx) throw new Error('usePharmacy must be used inside PharmacyProvider');
  return ctx;
}
