import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  runTransaction,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  AuditLog,
  CashbookEntry,
  CashbookEntryType,
  Customer,
  Expense,
  ExpenseCategory,
  Medicine,
  MedicineBatch,
  Purchase,
  ReturnAdjustment,
  ReturnRecordType,
  Sale,
  SaleItem,
  StaffMember,
  StoreSetting,
  Supplier,
  UserRole,
} from '../types';
import { generateId, generateInvoiceNo, getPakistanToday, round2 } from '../utils/format';

function requireUser() {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required');
  return user;
}

export async function ensureStoreSettings(userEmail: string): Promise<StoreSetting> {
  const ref = doc(db, 'store_settings', 'main');
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return { id: snap.id, ...(snap.data() as Omit<StoreSetting, 'id'>) };
    }
    const user = requireUser();
    const initial: Omit<StoreSetting, 'id'> = {
      storeName: 'ALAM MEDICAL STORE',
      storeAddress: 'Pakistan',
      storePhone: '',
      openingCashBalance: 0,
      lastAutoBackupDate: '',
      terminalPinHash: '',
      updatedBy: user.uid,
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, initial);
    return { id: 'main', ...initial, updatedAt: new Date().toISOString() };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'store_settings/main');
  }
}

export async function updateStoreSettings(
  updates: Pick<StoreSetting, 'storeName' | 'storeAddress' | 'storePhone' | 'openingCashBalance' | 'terminalPinHash'>,
  actor: { username: string; role: UserRole },
): Promise<void> {
  const user = requireUser();
  const ref = doc(db, 'store_settings', 'main');
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const existing = snap.exists() ? (snap.data() as StoreSetting) : null;
      tx.set(ref, {
        storeName: updates.storeName.trim() || 'ALAM MEDICAL STORE',
        storeAddress: updates.storeAddress.trim(),
        storePhone: updates.storePhone.trim(),
        openingCashBalance: round2(Math.max(0, updates.openingCashBalance)),
        lastAutoBackupDate: existing?.lastAutoBackupDate || '',
        terminalPinHash: updates.terminalPinHash,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
      const logRef = doc(db, 'audit_logs', generateId('log'));
      tx.set(logRef, {
        userId: user.uid,
        username: actor.username,
        userRole: actor.role,
        action: 'UPDATE_SETTINGS',
        entityType: 'store_settings',
        entityId: 'main',
        details: `Updated store settings (Opening Cash: PKR ${round2(updates.openingCashBalance)})`,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'store_settings/main');
  }
}

export async function saveMedicineWithBatch(
  medInput: {
    name: string;
    genericName: string;
    companyName: string;
    category: string;
    barcode: string;
    minStockLevel: number;
    rackNumber: string;
  },
  batchInput: {
    batchNumber: string;
    purchasePrice: number;
    salePrice: number;
    quantity: number;
    mfgDate: string;
    expiryDate: string;
  },
  actor: { username: string; role: UserRole },
): Promise<string> {
  const user = requireUser();
  const medId = generateId('med');
  const batchId = generateId('bat');
  try {
    await runTransaction(db, async (tx) => {
      const qty = Math.max(0, Math.floor(batchInput.quantity));
      tx.set(doc(db, 'medicines', medId), {
        name: medInput.name.trim(),
        genericName: medInput.genericName.trim(),
        companyName: medInput.companyName.trim(),
        category: medInput.category.trim() || 'General',
        barcode: medInput.barcode.trim(),
        minStockLevel: Math.max(0, Math.floor(medInput.minStockLevel)),
        rackNumber: medInput.rackNumber.trim(),
        totalQuantity: qty,
        totalDamagedQuantity: 0,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      tx.set(doc(db, 'batches', batchId), {
        medicineId: medId,
        medicineName: medInput.name.trim(),
        batchNumber: batchInput.batchNumber.trim(),
        purchasePrice: round2(Math.max(0, batchInput.purchasePrice)),
        salePrice: round2(Math.max(0, batchInput.salePrice)),
        quantity: qty,
        damagedQuantity: 0,
        mfgDate: batchInput.mfgDate || '',
        expiryDate: batchInput.expiryDate,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      tx.set(doc(db, 'audit_logs', generateId('log')), {
        userId: user.uid,
        username: actor.username,
        userRole: actor.role,
        action: 'CREATE_MEDICINE',
        entityType: 'medicines',
        entityId: medId,
        details: `Added medicine "${medInput.name.trim()}" with batch ${batchInput.batchNumber.trim()} (Qty: ${qty})`,
        createdAt: serverTimestamp(),
      });
    });
    return medId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `medicines/${medId}`);
  }
}

export async function addBatchToMedicine(
  medicineId: string,
  batchInput: {
    batchNumber: string;
    purchasePrice: number;
    salePrice: number;
    quantity: number;
    mfgDate: string;
    expiryDate: string;
  },
  existingBatches: MedicineBatch[],
  actor: { username: string; role: UserRole },
): Promise<string> {
  const user = requireUser();
  const cleanBatchNo = batchInput.batchNumber.trim();
  if (!cleanBatchNo) throw new Error('Batch number is required.');
  if (!batchInput.expiryDate) throw new Error('Expiry date is required.');
  if (batchInput.mfgDate && batchInput.mfgDate >= batchInput.expiryDate) {
    throw new Error('Expiry date must be after manufacturing date.');
  }
  const duplicate = existingBatches.find(
    (b) => b.medicineId === medicineId && b.batchNumber.toLowerCase() === cleanBatchNo.toLowerCase(),
  );
  if (duplicate) {
    throw new Error(`Batch "${cleanBatchNo}" already exists for this medicine. Edit the existing batch or record a purchase.`);
  }
  const batchId = generateId('bat');
  try {
    await runTransaction(db, async (tx) => {
      const medRef = doc(db, 'medicines', medicineId);
      const medSnap = await tx.get(medRef);
      if (!medSnap.exists()) throw new Error('Medicine not found');
      const med = medSnap.data() as Medicine;
      const qty = Math.max(0, Math.floor(batchInput.quantity));

      tx.set(doc(db, 'batches', batchId), {
        medicineId,
        medicineName: med.name,
        batchNumber: cleanBatchNo,
        purchasePrice: round2(Math.max(0, batchInput.purchasePrice)),
        salePrice: round2(Math.max(0, batchInput.salePrice)),
        quantity: qty,
        damagedQuantity: 0,
        mfgDate: batchInput.mfgDate || '',
        expiryDate: batchInput.expiryDate,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      tx.update(medRef, {
        totalQuantity: (med.totalQuantity || 0) + qty,
        updatedAt: serverTimestamp(),
      });
      tx.set(doc(db, 'audit_logs', generateId('log')), {
        userId: user.uid,
        username: actor.username,
        userRole: actor.role,
        action: 'ADD_BATCH',
        entityType: 'batches',
        entityId: batchId,
        details: `Added batch ${cleanBatchNo} to "${med.name}" (Qty: ${qty})`,
        createdAt: serverTimestamp(),
      });
    });
    return batchId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `batches/${batchId}`);
  }
}

export async function updateMedicineMaster(
  medicineId: string,
  updates: {
    name: string;
    genericName: string;
    companyName: string;
    category: string;
    barcode: string;
    minStockLevel: number;
    rackNumber: string;
  },
  childBatchIds: string[],
  actor: { username: string; role: UserRole },
): Promise<void> {
  const user = requireUser();
  const cleanName = updates.name.trim();
  if (!cleanName) throw new Error('Medicine name is required.');
  try {
    await runTransaction(db, async (tx) => {
      const medRef = doc(db, 'medicines', medicineId);
      const snap = await tx.get(medRef);
      if (!snap.exists()) throw new Error('Medicine not found');
      const batchSnaps = [];
      for (const bid of childBatchIds) {
        const bSnap = await tx.get(doc(db, 'batches', bid));
        if (bSnap.exists()) batchSnaps.push(bid);
      }

      tx.update(medRef, {
        name: cleanName,
        genericName: updates.genericName.trim(),
        companyName: updates.companyName.trim(),
        category: updates.category.trim() || 'General',
        barcode: updates.barcode.trim(),
        minStockLevel: Math.max(0, Math.floor(updates.minStockLevel)),
        rackNumber: updates.rackNumber.trim(),
        updatedAt: serverTimestamp(),
      });
      for (const bid of batchSnaps) {
        tx.update(doc(db, 'batches', bid), {
          medicineName: cleanName,
          updatedAt: serverTimestamp(),
        });
      }
      tx.set(doc(db, 'audit_logs', generateId('log')), {
        userId: user.uid,
        username: actor.username,
        userRole: actor.role,
        action: 'UPDATE_MEDICINE',
        entityType: 'medicines',
        entityId: medicineId,
        details: `Updated medicine details for "${cleanName}"`,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `medicines/${medicineId}`);
  }
}

export async function updateBatchDetails(
  batchId: string,
  updates: {
    batchNumber: string;
    purchasePrice: number;
    salePrice: number;
    quantity: number;
    mfgDate: string;
    expiryDate: string;
  },
  allBatchesForMed: MedicineBatch[],
  actor: { username: string; role: UserRole },
): Promise<void> {
  const user = requireUser();
  try {
    await runTransaction(db, async (tx) => {
      const batchRef = doc(db, 'batches', batchId);
      const bSnap = await tx.get(batchRef);
      if (!bSnap.exists()) throw new Error('Batch not found');
      const prevBatch = bSnap.data() as MedicineBatch;
      const medRef = doc(db, 'medicines', prevBatch.medicineId);
      const mSnap = await tx.get(medRef);
      if (!mSnap.exists()) throw new Error('Medicine not found');

      const newQty = Math.max(0, Math.floor(updates.quantity));
      const otherQty = allBatchesForMed
        .filter((b) => b.id !== batchId)
        .reduce((s, b) => s + (b.quantity || 0), 0);

      tx.update(batchRef, {
        batchNumber: updates.batchNumber.trim(),
        purchasePrice: round2(Math.max(0, updates.purchasePrice)),
        salePrice: round2(Math.max(0, updates.salePrice)),
        quantity: newQty,
        mfgDate: updates.mfgDate || '',
        expiryDate: updates.expiryDate,
        updatedAt: serverTimestamp(),
      });
      tx.update(medRef, {
        totalQuantity: otherQty + newQty,
        updatedAt: serverTimestamp(),
      });
      tx.set(doc(db, 'audit_logs', generateId('log')), {
        userId: user.uid,
        username: actor.username,
        userRole: actor.role,
        action: 'UPDATE_BATCH',
        entityType: 'batches',
        entityId: batchId,
        details: `Updated batch ${updates.batchNumber.trim()} (${prevBatch.medicineName}) Qty: ${prevBatch.quantity} -> ${newQty}`,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `batches/${batchId}`);
  }
}

export async function deleteMedicineAndBatches(
  medicineId: string,
  medicineName: string,
  batchIds: string[],
  actor: { username: string; role: UserRole },
): Promise<void> {
  const user = requireUser();
  try {
    const batch = writeBatch(db);
    for (const bid of batchIds) {
      batch.delete(doc(db, 'batches', bid));
    }
    batch.delete(doc(db, 'medicines', medicineId));
    batch.set(doc(db, 'audit_logs', generateId('log')), {
      userId: user.uid,
      username: actor.username,
      userRole: actor.role,
      action: 'DELETE_MEDICINE',
      entityType: 'medicines',
      entityId: medicineId,
      details: `Deleted medicine "${medicineName}" and ${batchIds.length} batch(es)`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `medicines/${medicineId}`);
  }
}

export async function saveSupplier(
  input: { id?: string; name: string; contactNumber: string; address: string },
  actor: { username: string; role: UserRole },
): Promise<string> {
  const user = requireUser();
  const id = input.id || generateId('sup');
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'suppliers', id);
      const snap = await tx.get(ref);
      if (snap.exists()) {
        tx.update(ref, {
          name: input.name.trim(),
          contactNumber: input.contactNumber.trim(),
          address: input.address.trim(),
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(ref, {
          name: input.name.trim(),
          contactNumber: input.contactNumber.trim(),
          address: input.address.trim(),
          totalPurchases: 0,
          totalPaid: 0,
          totalReturned: 0,
          outstandingBalance: 0,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      tx.set(doc(db, 'audit_logs', generateId('log')), {
        userId: user.uid,
        username: actor.username,
        userRole: actor.role,
        action: snap.exists() ? 'UPDATE_SUPPLIER' : 'CREATE_SUPPLIER',
        entityType: 'suppliers',
        entityId: id,
        details: `${snap.exists() ? 'Updated' : 'Added'} supplier "${input.name.trim()}"`,
        createdAt: serverTimestamp(),
      });
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `suppliers/${id}`);
  }
}

export async function saveCustomer(
  input: { id?: string; name: string; phone: string; address: string },
  actor: { username: string; role: UserRole },
): Promise<string> {
  const user = requireUser();
  const id = input.id || generateId('cus');
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'customers', id);
      const snap = await tx.get(ref);
      if (snap.exists()) {
        tx.update(ref, {
          name: input.name.trim(),
          phone: input.phone.trim(),
          address: input.address.trim(),
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(ref, {
          name: input.name.trim(),
          phone: input.phone.trim(),
          address: input.address.trim(),
          totalPurchases: 0,
          totalPaid: 0,
          totalReturned: 0,
          outstandingBalance: 0,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      tx.set(doc(db, 'audit_logs', generateId('log')), {
        userId: user.uid,
        username: actor.username,
        userRole: actor.role,
        action: snap.exists() ? 'UPDATE_CUSTOMER' : 'CREATE_CUSTOMER',
        entityType: 'customers',
        entityId: id,
        details: `${snap.exists() ? 'Updated' : 'Added'} customer "${input.name.trim()}"`,
        createdAt: serverTimestamp(),
      });
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `customers/${id}`);
  }
}

export async function createPurchaseTransaction(
  input: {
    invoiceNumber: string;
    supplierId: string;
    purchaseDate: string;
    discount: number;
    paidAmount: number;
    paymentMethod: string;
    notes: string;
    items: Array<{
      medicineId: string;
      batchNumber: string;
      mfgDate: string;
      expiryDate: string;
      quantity: number;
      freeQuantity: number;
      purchaseRate: number;
      salePrice: number;
    }>;
  },
  existingBatches: MedicineBatch[],
  actor: { username: string; role: UserRole },
): Promise<string> {
  const user = requireUser();
  if (input.items.length === 0) throw new Error('Add at least one medicine item to purchase.');
  const todayPKT = getPakistanToday();
  for (const item of input.items) {
    if (!item.batchNumber.trim()) throw new Error('Every purchase item requires a batch number.');
    if (!item.expiryDate) throw new Error('Every purchase item requires an expiry date.');
    if (item.expiryDate <= todayPKT) {
      throw new Error(`Cannot purchase already-expired batch "${item.batchNumber}" (Expiry: ${item.expiryDate}).`);
    }
    if (item.mfgDate && item.mfgDate >= item.expiryDate) {
      throw new Error(`Batch "${item.batchNumber}": expiry date must be after manufacturing date.`);
    }
  }
  const purchaseId = generateId('pur');

  try {
    await runTransaction(db, async (tx) => {
      const supRef = doc(db, 'suppliers', input.supplierId);
      const supSnap = await tx.get(supRef);
      if (!supSnap.exists()) throw new Error('Supplier not found');
      const supplier = supSnap.data() as Supplier;

      const uniqueMedIds = Array.from(new Set(input.items.map((i) => i.medicineId)));
      const medMap = new Map<string, Medicine>();
      for (const mid of uniqueMedIds) {
        const mSnap = await tx.get(doc(db, 'medicines', mid));
        if (!mSnap.exists()) throw new Error(`Medicine ${mid} not found`);
        medMap.set(mid, mSnap.data() as Medicine);
      }

      // Check matching existing batches by (medicineId, batchNumber)
      const batchSnapMap = new Map<string, MedicineBatch>();
      for (const item of input.items) {
        const match = existingBatches.find(
          (b) =>
            b.medicineId === item.medicineId &&
            b.batchNumber.toLowerCase() === item.batchNumber.trim().toLowerCase(),
        );
        if (match && !batchSnapMap.has(match.id)) {
          const bSnap = await tx.get(doc(db, 'batches', match.id));
          if (bSnap.exists()) {
            batchSnapMap.set(match.id, { id: match.id, ...(bSnap.data() as Omit<MedicineBatch, 'id'>) });
          }
        }
      }

      const subtotal = round2(
        input.items.reduce((sum, item) => sum + round2(item.quantity * item.purchaseRate), 0),
      );
      const discount = round2(Math.max(0, Math.min(subtotal, input.discount)));
      const totalAmount = round2(Math.max(0, subtotal - discount));
      const paidAmount = round2(Math.max(0, Math.min(totalAmount, input.paidAmount)));
      const remainingBalance = round2(Math.max(0, totalAmount - paidAmount));

      const medQtyDelta = new Map<string, number>();
      const preparedItems: Purchase['items'] = [];

      for (const item of input.items) {
        const qty = Math.max(0, Math.floor(item.quantity));
        const freeQty = Math.max(0, Math.floor(item.freeQuantity));
        const addedUnits = qty + freeQty;
        if (addedUnits <= 0) throw new Error('Quantity + Free Quantity must be greater than zero.');

        const med = medMap.get(item.medicineId)!;
        const lineTotal = round2(qty * item.purchaseRate);
        const effectiveCost = round2(lineTotal / addedUnits);

        medQtyDelta.set(item.medicineId, (medQtyDelta.get(item.medicineId) || 0) + addedUnits);

        const match = Array.from(batchSnapMap.values()).find(
          (b) =>
            b.medicineId === item.medicineId &&
            b.batchNumber.toLowerCase() === item.batchNumber.trim().toLowerCase(),
        );

        let batchId: string;
        if (match) {
          batchId = match.id;
          const prevQty = match.quantity || 0;
          const newQty = prevQty + addedUnits;
          const weightedCost =
            newQty > 0
              ? round2((prevQty * match.purchasePrice + lineTotal) / newQty)
              : effectiveCost;
          match.quantity = newQty;
          match.purchasePrice = weightedCost;
          tx.update(doc(db, 'batches', batchId), {
            quantity: newQty,
            purchasePrice: weightedCost,
            salePrice: round2(item.salePrice),
            mfgDate: item.mfgDate || match.mfgDate || '',
            expiryDate: item.expiryDate,
            updatedAt: serverTimestamp(),
          });
        } else {
          batchId = generateId('bat');
          const newBatch: MedicineBatch = {
            id: batchId,
            medicineId: item.medicineId,
            medicineName: med.name,
            batchNumber: item.batchNumber.trim(),
            purchasePrice: effectiveCost,
            salePrice: round2(item.salePrice),
            quantity: addedUnits,
            damagedQuantity: 0,
            mfgDate: item.mfgDate || '',
            expiryDate: item.expiryDate,
            createdBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          batchSnapMap.set(batchId, newBatch);
          tx.set(doc(db, 'batches', batchId), {
            medicineId: newBatch.medicineId,
            medicineName: newBatch.medicineName,
            batchNumber: newBatch.batchNumber,
            purchasePrice: newBatch.purchasePrice,
            salePrice: newBatch.salePrice,
            quantity: newBatch.quantity,
            damagedQuantity: 0,
            mfgDate: newBatch.mfgDate,
            expiryDate: newBatch.expiryDate,
            createdBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        preparedItems.push({
          medicineId: item.medicineId,
          medicineName: med.name,
          batchId,
          batchNumber: item.batchNumber.trim(),
          mfgDate: item.mfgDate || '',
          expiryDate: item.expiryDate,
          quantity: qty,
          freeQuantity: freeQty,
          purchaseRate: round2(item.purchaseRate),
          salePrice: round2(item.salePrice),
          lineTotal,
        });
      }

      for (const [mid, delta] of medQtyDelta.entries()) {
        const med = medMap.get(mid)!;
        tx.update(doc(db, 'medicines', mid), {
          totalQuantity: (med.totalQuantity || 0) + delta,
          updatedAt: serverTimestamp(),
        });
      }

      const invoiceNo = input.invoiceNumber.trim() || generateInvoiceNo('PUR');
      tx.set(doc(db, 'purchases', purchaseId), {
        invoiceNumber: invoiceNo,
        supplierId: input.supplierId,
        supplierName: supplier.name,
        purchaseDate: input.purchaseDate,
        subtotal,
        discount,
        totalAmount,
        paidAmount,
        remainingBalance,
        paymentMethod: input.paymentMethod,
        notes: input.notes.trim(),
        items: preparedItems,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });

      tx.update(supRef, {
        totalPurchases: round2((supplier.totalPurchases || 0) + totalAmount),
        totalPaid: round2((supplier.totalPaid || 0) + paidAmount),
        outstandingBalance: round2((supplier.outstandingBalance || 0) + remainingBalance),
        updatedAt: serverTimestamp(),
      });

      if (paidAmount > 0 && input.paymentMethod === 'Cash') {
        tx.set(doc(db, 'cashbook', generateId('cb')), {
          entryDate: input.purchaseDate,
          entryType: 'Cash Purchase',
          direction: 'OUT',
          amount: paidAmount,
          referenceType: 'purchase',
          referenceId: purchaseId,
          description: `Purchase ${invoiceNo} (${supplier.name})`,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
        });
      }

      tx.set(doc(db, 'audit_logs', generateId('log')), {
        userId: user.uid,
        username: actor.username,
        userRole: actor.role,
        action: 'CREATE_PURCHASE',
        entityType: 'purchases',
        entityId: purchaseId,
        details: `Purchase ${invoiceNo} from ${supplier.name}: PKR ${totalAmount} (Paid: PKR ${paidAmount})`,
        createdAt: serverTimestamp(),
      });
    });
    return purchaseId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `purchases/${purchaseId}`);
  }
}

export async function createSaleTransaction(
  input: {
    customerId: string;
    customerName: string;
    saleDate: string;
    discount: number;
    paymentType: 'Cash' | 'Partial' | 'Credit';
    paidAmount: number;
    items: Array<{
      batchId: string;
      quantity: number;
      unitSalePrice: number;
    }>;
  },
  actor: { username: string; role: UserRole },
): Promise<Sale> {
  const user = requireUser();
  if (input.items.length === 0) throw new Error('Cart is empty.');
  const todayPKT = getPakistanToday();
  const saleId = generateId('sale');
  const invoiceNumber = generateInvoiceNo('INV');

  try {
    let createdSale!: Sale;
    await runTransaction(db, async (tx) => {
      let customerSnapData: Customer | null = null;
      const customerRef = input.customerId ? doc(db, 'customers', input.customerId) : null;
      if (customerRef) {
        const cSnap = await tx.get(customerRef);
        if (!cSnap.exists()) throw new Error('Selected customer not found');
        customerSnapData = cSnap.data() as Customer;
      }

      // Read all batches and parent medicines first
      const batchMap = new Map<string, MedicineBatch>();
      const medMap = new Map<string, Medicine>();
      for (const item of input.items) {
        if (!batchMap.has(item.batchId)) {
          const bSnap = await tx.get(doc(db, 'batches', item.batchId));
          if (!bSnap.exists()) throw new Error('Medicine batch not found');
          const bData = { id: bSnap.id, ...(bSnap.data() as Omit<MedicineBatch, 'id'>) };
          batchMap.set(item.batchId, bData);
          if (!medMap.has(bData.medicineId)) {
            const mSnap = await tx.get(doc(db, 'medicines', bData.medicineId));
            if (!mSnap.exists()) throw new Error('Medicine record not found');
            medMap.set(bData.medicineId, mSnap.data() as Medicine);
          }
        }
      }

      // Aggregate quantities per batch in case the same batch appears multiple times
      const batchRequestedQty = new Map<string, number>();
      for (const item of input.items) {
        const qty = Math.floor(item.quantity);
        if (qty <= 0) throw new Error('Quantity must be greater than zero');
        batchRequestedQty.set(item.batchId, (batchRequestedQty.get(item.batchId) || 0) + qty);
      }

      for (const [bid, reqQty] of batchRequestedQty.entries()) {
        const batch = batchMap.get(bid)!;
        if (batch.expiryDate <= todayPKT) {
          throw new Error(
            `Expired medicine blocked: "${batch.medicineName}" (Batch ${batch.batchNumber}, Expired ${batch.expiryDate}) cannot be sold.`,
          );
        }
        if (batch.quantity < reqQty) {
          throw new Error(
            `Insufficient stock for "${batch.medicineName}" (Batch ${batch.batchNumber}). Available: ${batch.quantity}, Requested: ${reqQty}.`,
          );
        }
      }

      const saleItems: SaleItem[] = [];
      let subtotal = 0;
      let totalCogs = 0;
      const medQtyDelta = new Map<string, number>();

      for (const item of input.items) {
        const batch = batchMap.get(item.batchId)!;
        const qty = Math.floor(item.quantity);
        const unitSalePrice = round2(Math.max(0, item.unitSalePrice));
        const unitCostPrice = round2(batch.purchasePrice);
        const lineTotal = round2(qty * unitSalePrice);
        const lineCogs = round2(qty * unitCostPrice);
        subtotal = round2(subtotal + lineTotal);
        totalCogs = round2(totalCogs + lineCogs);
        medQtyDelta.set(batch.medicineId, (medQtyDelta.get(batch.medicineId) || 0) + qty);

        saleItems.push({
          medicineId: batch.medicineId,
          batchId: batch.id,
          medicineName: batch.medicineName,
          batchNumber: batch.batchNumber,
          expiryDate: batch.expiryDate,
          quantity: qty,
          unitSalePrice,
          unitCostPrice,
          lineTotal,
          lineCogs,
        });
      }

      const discount = round2(Math.max(0, Math.min(subtotal, input.discount)));
      const grandTotal = round2(Math.max(0, subtotal - discount));

      let paidAmount = round2(Math.max(0, input.paidAmount));
      if (input.paymentType === 'Credit') {
        paidAmount = 0;
      }
      if (input.paymentType !== 'Cash' && !customerRef) {
        throw new Error('Please select a registered customer for Partial or Credit (Udhaar) sales.');
      }
      if (input.paymentType === 'Cash' && paidAmount < grandTotal) {
        throw new Error('Cash tendered cannot be less than Grand Total for Cash sales.');
      }

      const changeReturned = paidAmount > grandTotal ? round2(paidAmount - grandTotal) : 0;
      const netPaid = round2(Math.min(paidAmount, grandTotal));
      const remainingBalance = round2(Math.max(0, grandTotal - netPaid));

      // Apply stock deductions
      for (const [bid, reqQty] of batchRequestedQty.entries()) {
        const batch = batchMap.get(bid)!;
        tx.update(doc(db, 'batches', bid), {
          quantity: batch.quantity - reqQty,
          updatedAt: serverTimestamp(),
        });
      }
      for (const [mid, delta] of medQtyDelta.entries()) {
        const med = medMap.get(mid)!;
        tx.update(doc(db, 'medicines', mid), {
          totalQuantity: Math.max(0, (med.totalQuantity || 0) - delta),
          updatedAt: serverTimestamp(),
        });
      }

      const salePayload = {
        invoiceNumber,
        customerId: input.customerId || '',
        customerName: customerSnapData ? customerSnapData.name : input.customerName || 'Walk-in Customer',
        saleDate: input.saleDate,
        subtotal,
        discount,
        grandTotal,
        totalCogs,
        paymentType: input.paymentType,
        paidAmount,
        changeReturned,
        remainingBalance,
        cashierName: actor.username,
        items: saleItems,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      };
      tx.set(doc(db, 'sales', saleId), salePayload);

      if (customerRef && customerSnapData) {
        tx.update(customerRef, {
          totalPurchases: round2((customerSnapData.totalPurchases || 0) + grandTotal),
          totalPaid: round2((customerSnapData.totalPaid || 0) + netPaid),
          outstandingBalance: round2((customerSnapData.outstandingBalance || 0) + remainingBalance),
          updatedAt: serverTimestamp(),
        });
      }

      if (netPaid > 0) {
        tx.set(doc(db, 'cashbook', generateId('cb')), {
          entryDate: input.saleDate,
          entryType: 'Cash Sale',
          direction: 'IN',
          amount: netPaid,
          referenceType: 'sale',
          referenceId: saleId,
          description: `Sale ${invoiceNumber} (${salePayload.customerName})`,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
        });
      }

      tx.set(doc(db, 'audit_logs', generateId('log')), {
        userId: user.uid,
        username: actor.username,
        userRole: actor.role,
        action: 'CREATE_SALE',
        entityType: 'sales',
        entityId: saleId,
        details: `Sale ${invoiceNumber}: PKR ${grandTotal} (COGS: PKR ${totalCogs}, ${input.paymentType})`,
        createdAt: serverTimestamp(),
      });

      createdSale = {
        id: saleId,
        ...salePayload,
        createdAt: new Date().toISOString(),
      };
    });
    return createdSale;
  } catch (error) {
    if (error instanceof Error && (error.message.includes('Expired') || error.message.includes('Insufficient') || error.message.includes('Cash tendered') || error.message.includes('registered customer'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, `sales/${saleId}`);
  }
}

export async function createExpenseTransaction(
  input: {
    expenseDate: string;
    category: ExpenseCategory;
    description: string;
    amount: number;
    paymentMethod: string;
  },
  actor: { username: string; role: UserRole },
): Promise<string> {
  const user = requireUser();
  const expenseId = generateId('exp');
  const amount = round2(input.amount);
  if (amount <= 0) throw new Error('Expense amount must be greater than zero.');

  try {
    await runTransaction(db, async (tx) => {
      tx.set(doc(db, 'expenses', expenseId), {
        expenseDate: input.expenseDate,
        category: input.category,
        description: input.description.trim(),
        amount,
        paymentMethod: input.paymentMethod,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });

      if (input.paymentMethod === 'Cash') {
        tx.set(doc(db, 'cashbook', generateId('cb')), {
          entryDate: input.expenseDate,
          entryType: 'Expense Payment',
          direction: 'OUT',
          amount,
          referenceType: 'expense',
          referenceId: expenseId,
          description: `${input.category}: ${input.description.trim()}`,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
        });
      }

      tx.set(doc(db, 'audit_logs', generateId('log')), {
        userId: user.uid,
        username: actor.username,
        userRole: actor.role,
        action: 'CREATE_EXPENSE',
        entityType: 'expenses',
        entityId: expenseId,
        details: `Expense [${input.category}] PKR ${amount} — ${input.description.trim()}`,
        createdAt: serverTimestamp(),
      });
    });
    return expenseId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `expenses/${expenseId}`);
  }
}

export async function deleteExpenseEntry(
  expenseId: string,
  description: string,
  actor: { username: string; role: UserRole },
): Promise<void> {
  const user = requireUser();
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'expenses', expenseId));
    batch.set(doc(db, 'audit_logs', generateId('log')), {
      userId: user.uid,
      username: actor.username,
      userRole: actor.role,
      action: 'DELETE_EXPENSE',
      entityType: 'expenses',
      entityId: expenseId,
      details: `Deleted expense: ${description}`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `expenses/${expenseId}`);
  }
}

export async function recordCustomerPaymentTransaction(
  input: {
    customerId: string;
    paymentDate: string;
    amount: number;
    paymentMethod: string;
    referenceNote: string;
  },
  actor: { username: string; role: UserRole },
): Promise<string> {
  const user = requireUser();
  const paymentId = generateId('cpay');
  const amount = round2(input.amount);
  if (amount <= 0) throw new Error('Payment amount must be positive.');

  try {
    await runTransaction(db, async (tx) => {
      const custRef = doc(db, 'customers', input.customerId);
      const cSnap = await tx.get(custRef);
      if (!cSnap.exists()) throw new Error('Customer not found');
      const cust = cSnap.data() as Customer;

      tx.set(doc(db, 'customer_payments', paymentId), {
        customerId: input.customerId,
        customerName: cust.name,
        paymentDate: input.paymentDate,
        amount,
        paymentMethod: input.paymentMethod,
        referenceNote: input.referenceNote.trim(),
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });

      tx.update(custRef, {
        totalPaid: round2((cust.totalPaid || 0) + amount),
        outstandingBalance: round2((cust.outstandingBalance || 0) - amount),
        updatedAt: serverTimestamp(),
      });

      if (input.paymentMethod === 'Cash') {
        tx.set(doc(db, 'cashbook', generateId('cb')), {
          entryDate: input.paymentDate,
          entryType: 'Customer Payment',
          direction: 'IN',
          amount,
          referenceType: 'customer_payment',
          referenceId: paymentId,
          description: `Received from ${cust.name}${input.referenceNote ? ' (' + input.referenceNote.trim() + ')' : ''}`,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
        });
      }

      tx.set(doc(db, 'audit_logs', generateId('log')), {
        userId: user.uid,
        username: actor.username,
        userRole: actor.role,
        action: 'CUSTOMER_PAYMENT',
        entityType: 'customer_payments',
        entityId: paymentId,
        details: `Collected PKR ${amount} from customer ${cust.name}`,
        createdAt: serverTimestamp(),
      });
    });
    return paymentId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `customer_payments/${paymentId}`);
  }
}

export async function recordSupplierPaymentTransaction(
  input: {
    supplierId: string;
    paymentDate: string;
    amount: number;
    paymentMethod: string;
    referenceNote: string;
  },
  actor: { username: string; role: UserRole },
): Promise<string> {
  const user = requireUser();
  const paymentId = generateId('spay');
  const amount = round2(input.amount);
  if (amount <= 0) throw new Error('Payment amount must be positive.');

  try {
    await runTransaction(db, async (tx) => {
      const supRef = doc(db, 'suppliers', input.supplierId);
      const sSnap = await tx.get(supRef);
      if (!sSnap.exists()) throw new Error('Supplier not found');
      const sup = sSnap.data() as Supplier;

      tx.set(doc(db, 'supplier_payments', paymentId), {
        supplierId: input.supplierId,
        supplierName: sup.name,
        paymentDate: input.paymentDate,
        amount,
        paymentMethod: input.paymentMethod,
        referenceNote: input.referenceNote.trim(),
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });

      tx.update(supRef, {
        totalPaid: round2((sup.totalPaid || 0) + amount),
        outstandingBalance: round2((sup.outstandingBalance || 0) - amount),
        updatedAt: serverTimestamp(),
      });

      if (input.paymentMethod === 'Cash') {
        tx.set(doc(db, 'cashbook', generateId('cb')), {
          entryDate: input.paymentDate,
          entryType: 'Supplier Payment',
          direction: 'OUT',
          amount,
          referenceType: 'supplier_payment',
          referenceId: paymentId,
          description: `Paid to ${sup.name}${input.referenceNote ? ' (' + input.referenceNote.trim() + ')' : ''}`,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
        });
      }

      tx.set(doc(db, 'audit_logs', generateId('log')), {
        userId: user.uid,
        username: actor.username,
        userRole: actor.role,
        action: 'SUPPLIER_PAYMENT',
        entityType: 'supplier_payments',
        entityId: paymentId,
        details: `Paid PKR ${amount} to supplier ${sup.name}`,
        createdAt: serverTimestamp(),
      });
    });
    return paymentId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `supplier_payments/${paymentId}`);
  }
}

export async function addCashbookManualEntry(
  input: {
    entryDate: string;
    entryType: Extract<CashbookEntryType, 'Cash In' | 'Cash Out'>;
    amount: number;
    description: string;
  },
  actor: { username: string; role: UserRole },
): Promise<string> {
  const user = requireUser();
  const id = generateId('cb');
  const amount = round2(input.amount);
  if (amount <= 0) throw new Error('Amount must be greater than zero.');

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'cashbook', id), {
      entryDate: input.entryDate,
      entryType: input.entryType,
      direction: input.entryType === 'Cash In' ? 'IN' : 'OUT',
      amount,
      referenceType: 'manual',
      referenceId: '',
      description: input.description.trim(),
      createdBy: user.uid,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'audit_logs', generateId('log')), {
      userId: user.uid,
      username: actor.username,
      userRole: actor.role,
      action: 'CASHBOOK_MANUAL',
      entityType: 'cashbook',
      entityId: id,
      details: `${input.entryType}: PKR ${amount} — ${input.description.trim()}`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `cashbook/${id}`);
  }
}

export async function createReturnAdjustmentTransaction(
  input: {
    recordType: ReturnRecordType;
    recordDate: string;
    batchId: string;
    quantity: number;
    unitValue: number;
    cashRefunded: number;
    customerId: string;
    supplierId: string;
    reason: string;
    adjustmentDirection?: 'add' | 'remove';
  },
  actor: { username: string; role: UserRole },
): Promise<string> {
  const user = requireUser();
  const returnId = generateId('ret');
  const qty = Math.floor(Math.abs(input.quantity));
  if (qty <= 0) throw new Error('Quantity must be greater than zero.');

  try {
    await runTransaction(db, async (tx) => {
      const batchRef = doc(db, 'batches', input.batchId);
      const bSnap = await tx.get(batchRef);
      if (!bSnap.exists()) throw new Error('Medicine batch not found');
      const batchData = bSnap.data() as MedicineBatch;

      const medRef = doc(db, 'medicines', batchData.medicineId);
      const mSnap = await tx.get(medRef);
      if (!mSnap.exists()) throw new Error('Medicine not found');
      const medData = mSnap.data() as Medicine;

      let custData: Customer | null = null;
      const custRef = input.customerId ? doc(db, 'customers', input.customerId) : null;
      if (custRef) {
        const cs = await tx.get(custRef);
        if (cs.exists()) custData = cs.data() as Customer;
      }

      let supData: Supplier | null = null;
      const supRef = input.supplierId ? doc(db, 'suppliers', input.supplierId) : null;
      if (supRef) {
        const ss = await tx.get(supRef);
        if (ss.exists()) supData = ss.data() as Supplier;
      }

      const unitVal = round2(Math.max(0, input.unitValue));
      const totalImpact = round2(qty * unitVal);
      const cashRefunded = round2(Math.max(0, input.cashRefunded));
      let signedQty = qty;
      let restockable = false;

      if (input.recordType === 'Customer Return') {
        // Returned medicines go strictly into damaged/quarantine stock, NEVER sellable stock!
        restockable = false;
        tx.update(batchRef, {
          damagedQuantity: (batchData.damagedQuantity || 0) + qty,
          updatedAt: serverTimestamp(),
        });
        tx.update(medRef, {
          totalDamagedQuantity: (medData.totalDamagedQuantity || 0) + qty,
          updatedAt: serverTimestamp(),
        });

        if (custRef && custData) {
          const creditAdjustment = round2(Math.max(0, totalImpact - cashRefunded));
          tx.update(custRef, {
            totalReturned: round2((custData.totalReturned || 0) + totalImpact),
            outstandingBalance: round2((custData.outstandingBalance || 0) - creditAdjustment),
            updatedAt: serverTimestamp(),
          });
        }
        if (cashRefunded > 0) {
          tx.set(doc(db, 'cashbook', generateId('cb')), {
            entryDate: input.recordDate,
            entryType: 'Customer Return Refund',
            direction: 'OUT',
            amount: cashRefunded,
            referenceType: 'return',
            referenceId: returnId,
            description: `Customer Return Refund: ${medData.name} (${qty} units)`,
            createdBy: user.uid,
            createdAt: serverTimestamp(),
          });
        }
      } else if (input.recordType === 'Supplier Return') {
        restockable = false;
        let deductSellable = 0;
        let deductDamaged = 0;
        if ((batchData.damagedQuantity || 0) >= qty) {
          deductDamaged = qty;
        } else if ((batchData.quantity || 0) >= qty) {
          deductSellable = qty;
        } else {
          throw new Error('Insufficient quantity in batch to return to supplier.');
        }

        tx.update(batchRef, {
          quantity: (batchData.quantity || 0) - deductSellable,
          damagedQuantity: (batchData.damagedQuantity || 0) - deductDamaged,
          updatedAt: serverTimestamp(),
        });
        tx.update(medRef, {
          totalQuantity: Math.max(0, (medData.totalQuantity || 0) - deductSellable),
          totalDamagedQuantity: Math.max(0, (medData.totalDamagedQuantity || 0) - deductDamaged),
          updatedAt: serverTimestamp(),
        });

        if (supRef && supData) {
          const balanceReduction = round2(Math.max(0, totalImpact - cashRefunded));
          tx.update(supRef, {
            totalReturned: round2((supData.totalReturned || 0) + totalImpact),
            outstandingBalance: round2((supData.outstandingBalance || 0) - balanceReduction),
            updatedAt: serverTimestamp(),
          });
        }
        if (cashRefunded > 0) {
          tx.set(doc(db, 'cashbook', generateId('cb')), {
            entryDate: input.recordDate,
            entryType: 'Supplier Return Refund',
            direction: 'IN',
            amount: cashRefunded,
            referenceType: 'return',
            referenceId: returnId,
            description: `Supplier Return Refund: ${medData.name} (${qty} units)`,
            createdBy: user.uid,
            createdAt: serverTimestamp(),
          });
        }
      } else if (input.recordType === 'Damaged' || input.recordType === 'Expired') {
        if ((batchData.quantity || 0) < qty) {
          throw new Error(`Available sellable stock (${batchData.quantity}) is less than ${qty}.`);
        }
        restockable = false;
        tx.update(batchRef, {
          quantity: batchData.quantity - qty,
          damagedQuantity: (batchData.damagedQuantity || 0) + qty,
          updatedAt: serverTimestamp(),
        });
        tx.update(medRef, {
          totalQuantity: Math.max(0, (medData.totalQuantity || 0) - qty),
          totalDamagedQuantity: (medData.totalDamagedQuantity || 0) + qty,
          updatedAt: serverTimestamp(),
        });
      } else if (input.recordType === 'Stock Adjustment') {
        const dir = input.adjustmentDirection || 'remove';
        signedQty = dir === 'add' ? qty : -qty;
        if (dir === 'remove' && (batchData.quantity || 0) < qty) {
          throw new Error(`Cannot deduct ${qty} from batch with only ${batchData.quantity} units.`);
        }
        restockable = dir === 'add';
        tx.update(batchRef, {
          quantity: (batchData.quantity || 0) + signedQty,
          updatedAt: serverTimestamp(),
        });
        tx.update(medRef, {
          totalQuantity: Math.max(0, (medData.totalQuantity || 0) + signedQty),
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(doc(db, 'returns', returnId), {
        recordType: input.recordType,
        recordDate: input.recordDate,
        medicineId: batchData.medicineId,
        medicineName: medData.name,
        batchId: input.batchId,
        batchNumber: batchData.batchNumber,
        quantity: signedQty,
        unitValue: unitVal,
        totalFinancialImpact: totalImpact,
        cashRefunded,
        customerId: input.customerId || '',
        customerName: custData ? custData.name : '',
        supplierId: input.supplierId || '',
        supplierName: supData ? supData.name : '',
        reason: input.reason.trim(),
        restockable,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });

      tx.set(doc(db, 'audit_logs', generateId('log')), {
        userId: user.uid,
        username: actor.username,
        userRole: actor.role,
        action: 'RETURN_ADJUSTMENT',
        entityType: 'returns',
        entityId: returnId,
        details: `${input.recordType}: ${medData.name} (${batchData.batchNumber}) Qty ${signedQty} — ${input.reason.trim()}`,
        createdAt: serverTimestamp(),
      });
    });
    return returnId;
  } catch (error) {
    if (error instanceof Error && (error.message.includes('Insufficient') || error.message.includes('Available') || error.message.includes('Cannot deduct'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, `returns/${returnId}`);
  }
}

export async function saveStaffMember(
  input: { email: string; fullName: string; role: UserRole; active: boolean },
  actor: { username: string; role: UserRole },
): Promise<void> {
  const user = requireUser();
  const normalizedEmail = input.email.trim().toLowerCase();
  const ref = doc(db, 'staff', normalizedEmail);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (snap.exists()) {
        tx.update(ref, {
          fullName: input.fullName.trim(),
          role: input.role,
          active: input.active,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(ref, {
          email: normalizedEmail,
          fullName: input.fullName.trim(),
          role: input.role,
          active: input.active,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      tx.set(doc(db, 'audit_logs', generateId('log')), {
        userId: user.uid,
        username: actor.username,
        userRole: actor.role,
        action: snap.exists() ? 'UPDATE_STAFF' : 'CREATE_STAFF',
        entityType: 'staff',
        entityId: normalizedEmail,
        details: `${snap.exists() ? 'Updated' : 'Added'} staff ${normalizedEmail} (${input.role}, ${input.active ? 'Active' : 'Disabled'})`,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `staff/${normalizedEmail}`);
  }
}

export async function deleteStaffMember(
  email: string,
  actor: { username: string; role: UserRole },
): Promise<void> {
  const user = requireUser();
  const normalizedEmail = email.trim().toLowerCase();
  try {
    await deleteDoc(doc(db, 'staff', normalizedEmail));
    await setDoc(doc(db, 'audit_logs', generateId('log')), {
      userId: user.uid,
      username: actor.username,
      userRole: actor.role,
      action: 'DELETE_STAFF',
      entityType: 'staff',
      entityId: normalizedEmail,
      details: `Removed staff access for ${normalizedEmail}`,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `staff/${normalizedEmail}`);
  }
}

export interface BackupSnapshotPayload {
  version: number;
  store: string;
  exportedAt: string;
  collections: Record<string, Array<{ id: string; data: Record<string, unknown> }>>;
}

const BACKUP_COLLECTIONS = [
  'store_settings',
  'medicines',
  'batches',
  'suppliers',
  'supplier_payments',
  'customers',
  'customer_payments',
  'purchases',
  'sales',
  'expenses',
  'cashbook',
  'returns',
] as const;

export async function createBackupSnapshot(
  backupType: 'auto' | 'manual',
  actor: { username: string; role: UserRole },
): Promise<{ backupId: string; payload: BackupSnapshotPayload; savedToCloud: boolean }> {
  const user = requireUser();
  const payload: BackupSnapshotPayload = {
    version: 1,
    store: 'ALAM MEDICAL STORE',
    exportedAt: new Date().toISOString(),
    collections: {},
  };

  let totalRecords = 0;
  try {
    for (const colName of BACKUP_COLLECTIONS) {
      const snap = await getDocs(collection(db, colName));
      const docsList = snap.docs.map((d) => ({
        id: d.id,
        data: d.data() as Record<string, unknown>,
      }));
      payload.collections[colName] = docsList;
      totalRecords += docsList.length;
    }

    const snapshotJson = JSON.stringify(payload);
    const sizeBytes = new Blob([snapshotJson]).size;
    const todayPKT = getPakistanToday();
    const filename = `alam_medical_${backupType}_${todayPKT}.json`;
    const backupId =
      backupType === 'auto'
        ? `auto_${todayPKT.replace(/-/g, '')}`
        : generateId('bak');

    let savedToCloud = false;
    if (sizeBytes <= 820000) {
      await setDoc(doc(db, 'backups', backupId), {
        filename,
        backupType,
        recordCount: totalRecords,
        sizeBytes,
        snapshotJson,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });
      savedToCloud = true;
    }

    if (backupType === 'auto') {
      const settingsRef = doc(db, 'store_settings', 'main');
      const sSnap = await getDoc(settingsRef);
      if (sSnap.exists()) {
        const current = sSnap.data() as StoreSetting;
        await setDoc(settingsRef, {
          storeName: current.storeName,
          storeAddress: current.storeAddress,
          storePhone: current.storePhone,
          openingCashBalance: current.openingCashBalance,
          lastAutoBackupDate: todayPKT,
          terminalPinHash: current.terminalPinHash || '',
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      }
    }

    await setDoc(doc(db, 'audit_logs', generateId('log')), {
      userId: user.uid,
      username: actor.username,
      userRole: actor.role,
      action: backupType === 'auto' ? 'AUTO_BACKUP' : 'MANUAL_BACKUP',
      entityType: 'backups',
      entityId: backupId,
      details: `${backupType.toUpperCase()} backup created (${totalRecords} records, ${Math.round(sizeBytes / 1024)} KB)`,
      createdAt: serverTimestamp(),
    });

    return { backupId, payload, savedToCloud };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'backups');
  }
}

export async function restoreFromBackupPayload(
  payload: BackupSnapshotPayload,
  actor: { username: string; role: UserRole },
): Promise<number> {
  const user = requireUser();
  if (!payload || payload.store !== 'ALAM MEDICAL STORE' || !payload.collections) {
    throw new Error('Invalid backup file format for ALAM MEDICAL STORE.');
  }

  let restoredCount = 0;
  try {
    // Restore in dependency order so Firestore rules (exists()) pass cleanly
    const orderedCols = [
      'store_settings',
      'medicines',
      'suppliers',
      'customers',
      'batches',
      'purchases',
      'sales',
      'expenses',
      'supplier_payments',
      'customer_payments',
      'cashbook',
      'returns',
    ];

    for (const colName of orderedCols) {
      const items = payload.collections[colName] || [];
      for (let i = 0; i < items.length; i += 350) {
        const chunk = items.slice(i, i + 350);
        const batch = writeBatch(db);
        for (const item of chunk) {
          const cleanData: Record<string, unknown> = { ...item.data };
          if ('createdAt' in cleanData) cleanData.createdAt = serverTimestamp();
          if ('updatedAt' in cleanData) cleanData.updatedAt = serverTimestamp();
          if ('createdBy' in cleanData) cleanData.createdBy = user.uid;
          if ('updatedBy' in cleanData) cleanData.updatedBy = user.uid;
          batch.set(doc(db, colName, item.id), cleanData);
          restoredCount += 1;
        }
        await batch.commit();
      }
    }

    await setDoc(doc(db, 'audit_logs', generateId('log')), {
      userId: user.uid,
      username: actor.username,
      userRole: actor.role,
      action: 'RESTORE_BACKUP',
      entityType: 'backups',
      entityId: 'restore',
      details: `Restored ${restoredCount} records from backup exported ${payload.exportedAt}`,
      createdAt: serverTimestamp(),
    });
    return restoredCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'backups/restore');
  }
}
