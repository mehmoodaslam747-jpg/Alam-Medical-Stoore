import React, { useMemo, useRef, useState } from 'react';
import {
  Barcode,
  ChevronDown,
  ChevronRight,
  Edit3,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { usePharmacy } from '../context/PharmacyContext';
import {
  addBatchToMedicine,
  deleteMedicineAndBatches,
  saveMedicineWithBatch,
  updateBatchDetails,
  updateMedicineMaster,
} from '../services/pharmacyService';
import { MedicineBatch, MedicineWithBatches } from '../types';
import { addDaysToDate, formatPKR, getPakistanToday } from '../utils/format';

export function InventoryModule() {
  const { medicinesWithBatches, batches, role, actor } = usePharmacy();
  const isAdmin = role === 'admin';
  const today = getPakistanToday();
  const nearExpiryCutoff = addDaysToDate(today, 90);

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'low_stock' | 'near_expiry' | 'expired'>('all');
  const [expandedMedId, setExpandedMedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [showAddModal, setShowAddModal] = useState(false);
  const [editingMed, setEditingMed] = useState<MedicineWithBatches | null>(null);
  const [addingBatchFor, setAddingBatchFor] = useState<MedicineWithBatches | null>(null);
  const [editingBatch, setEditingBatch] = useState<MedicineBatch | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<MedicineWithBatches | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);

  const filteredMedicines = useMemo(() => {
    const q = search.trim().toLowerCase();
    return medicinesWithBatches.filter((med) => {
      const matchesSearch =
        !q ||
        med.name.toLowerCase().includes(q) ||
        med.genericName.toLowerCase().includes(q) ||
        med.companyName.toLowerCase().includes(q) ||
        med.barcode.toLowerCase().includes(q) ||
        med.batches.some((b) => b.batchNumber.toLowerCase().includes(q));
      if (!matchesSearch) return false;

      if (filter === 'low_stock') {
        return (med.totalQuantity || 0) <= (med.minStockLevel || 0);
      }
      if (filter === 'expired') {
        return med.batches.some((b) => (b.quantity || 0) > 0 && b.expiryDate <= today);
      }
      if (filter === 'near_expiry') {
        return med.batches.some(
          (b) => (b.quantity || 0) > 0 && b.expiryDate > today && b.expiryDate <= nearExpiryCutoff,
        );
      }
      return true;
    });
  }, [medicinesWithBatches, search, filter, today, nearExpiryCutoff]);

  const handleBarcodeKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && search.trim()) {
      const exact = medicinesWithBatches.find(
        (m) => m.barcode && m.barcode.toLowerCase() === search.trim().toLowerCase(),
      );
      if (exact) {
        setExpandedMedId(exact.id);
      }
    }
  };

  const handleDeleteConfirm = async () => {
    if (!confirmDelete) return;
    try {
      await deleteMedicineAndBatches(
        confirmDelete.id,
        confirmDelete.name,
        confirmDelete.batches.map((b) => b.id),
        actor,
      );
      setFeedback({ type: 'success', text: `Deleted "${confirmDelete.name}" successfully.` });
      setConfirmDelete(null);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to delete medicine.',
      });
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Medicine Inventory & Batch Control</h2>
            <p className="text-xs text-slate-500">
              Separate batch tracking, expiry blocking, rack locations, and automatic stock updates
            </p>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-lg flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Medicine</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              ref={searchInputRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={handleBarcodeKeyDown}
              placeholder="Search medicine name, generic, company, batch, or scan barcode..."
              className="w-full pl-9 pr-10 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            <button
              type="button"
              title="Focus barcode scanner"
              onClick={() => searchInputRef.current?.focus()}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-emerald-700 cursor-pointer"
            >
              <Barcode className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {(
              [
                { id: 'all', label: 'All Stock' },
                { id: 'low_stock', label: 'Low Stock' },
                { id: 'near_expiry', label: 'Near Expiry (90d)' },
                { id: 'expired', label: 'Expired' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  filter === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {feedback && (
          <div
            className={`px-4 py-2.5 rounded-lg text-xs font-medium flex items-center justify-between border ${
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

      {/* Inventory Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredMedicines.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-700 mb-1">No medicines found</p>
            <p className="text-xs text-slate-500 mb-4">
              {medicinesWithBatches.length === 0
                ? 'Add your first medicine or record a supplier purchase to build your inventory.'
                : 'Try adjusting your search term or status filter.'}
            </p>
            {isAdmin && medicinesWithBatches.length === 0 && (
              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="px-4 py-2 bg-emerald-700 text-white text-xs font-semibold rounded-lg hover:bg-emerald-800 cursor-pointer"
              >
                Add First Medicine
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs text-slate-600">
                  <th className="py-3 px-4 font-semibold">Medicine & Generic</th>
                  <th className="py-3 px-3 font-semibold">Company · Category</th>
                  <th className="py-3 px-3 font-semibold">Barcode · Rack</th>
                  <th className="py-3 px-3 font-semibold text-right">Stock</th>
                  <th className="py-3 px-3 font-semibold text-right">Batches</th>
                  <th className="py-3 px-3 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredMedicines.map((med) => {
                  const isExpanded = expandedMedId === med.id;
                  const isLow = (med.totalQuantity || 0) <= (med.minStockLevel || 0);
                  const hasExpired = med.batches.some(
                    (b) => (b.quantity || 0) > 0 && b.expiryDate <= today,
                  );
                  const hasNearExp = med.batches.some(
                    (b) =>
                      (b.quantity || 0) > 0 &&
                      b.expiryDate > today &&
                      b.expiryDate <= nearExpiryCutoff,
                  );

                  return (
                    <React.Fragment key={med.id}>
                      <tr className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => setExpandedMedId(isExpanded ? null : med.id)}
                            className="flex items-start gap-2 text-left cursor-pointer"
                          >
                            {isExpanded ? (
                              <ChevronDown className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                            ) : (
                              <ChevronRight className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                            )}
                            <div>
                              <div className="font-semibold text-slate-900">{med.name}</div>
                              <div className="text-xs text-slate-500">
                                {med.genericName || 'No generic specified'}
                              </div>
                            </div>
                          </button>
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-600">
                          <div>{med.companyName || '—'}</div>
                          <div className="text-slate-400">{med.category}</div>
                        </td>
                        <td className="py-3 px-3 text-xs font-mono-num text-slate-600">
                          <div>{med.barcode || 'No barcode'}</div>
                          <div className="text-slate-400">Rack: {med.rackNumber || '—'}</div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num">
                          <div className={`font-bold ${isLow ? 'text-amber-700' : 'text-slate-900'}`}>
                            {med.totalQuantity}
                          </div>
                          <div className="text-[11px] text-slate-400">Min: {med.minStockLevel}</div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num text-xs text-slate-700">
                          {med.batches.length}
                        </td>
                        <td className="py-3 px-3 text-xs font-medium">
                          {hasExpired ? (
                            <span className="text-red-700">Expired Batch</span>
                          ) : hasNearExp ? (
                            <span className="text-amber-700">Near Expiry</span>
                          ) : isLow ? (
                            <span className="text-amber-700">Low Stock</span>
                          ) : (
                            <span className="text-emerald-700">In Stock</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {isAdmin && (
                              <>
                                <button
                                  type="button"
                                  title="Add new batch"
                                  onClick={() => setAddingBatchFor(med)}
                                  className="px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50 border border-emerald-200 rounded-md cursor-pointer"
                                >
                                  + Batch
                                </button>
                                <button
                                  type="button"
                                  title="Edit medicine"
                                  onClick={() => setEditingMed(med)}
                                  className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  title="Delete medicine"
                                  onClick={() => setConfirmDelete(med)}
                                  className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-slate-50/70">
                          <td colSpan={7} className="px-6 py-3">
                            <div className="text-xs font-semibold text-slate-700 mb-2">
                              Batches for {med.name}
                            </div>
                            {med.batches.length === 0 ? (
                              <p className="text-xs text-slate-500 py-2">No batches recorded.</p>
                            ) : (
                              <table className="w-full text-left border-collapse bg-white border border-slate-200 rounded-lg overflow-hidden">
                                <thead>
                                  <tr className="border-b border-slate-200 text-[11px] text-slate-500 bg-slate-50">
                                    <th className="py-2 px-3">Batch No</th>
                                    <th className="py-2 px-3">Mfg Date</th>
                                    <th className="py-2 px-3">Expiry Date</th>
                                    {isAdmin && <th className="py-2 px-3 text-right">Purchase Price</th>}
                                    <th className="py-2 px-3 text-right">Sale Price</th>
                                    <th className="py-2 px-3 text-right">Sellable Qty</th>
                                    <th className="py-2 px-3 text-right">Quarantine/Dmg</th>
                                    <th className="py-2 px-3">Status</th>
                                    {isAdmin && <th className="py-2 px-3 text-right">Edit</th>}
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 text-xs">
                                  {med.batches.map((b) => {
                                    const bExpired = b.expiryDate <= today;
                                    const bNear = !bExpired && b.expiryDate <= nearExpiryCutoff;
                                    return (
                                      <tr key={b.id}>
                                        <td className="py-2 px-3 font-mono-num font-medium text-slate-900">
                                          {b.batchNumber}
                                        </td>
                                        <td className="py-2 px-3 font-mono-num text-slate-500">
                                          {b.mfgDate || '—'}
                                        </td>
                                        <td className="py-2 px-3 font-mono-num text-slate-800">
                                          {b.expiryDate}
                                        </td>
                                        {isAdmin && (
                                          <td className="py-2 px-3 text-right font-mono-num text-slate-600">
                                            {formatPKR(b.purchasePrice, true)}
                                          </td>
                                        )}
                                        <td className="py-2 px-3 text-right font-mono-num font-semibold text-emerald-800">
                                          {formatPKR(b.salePrice, true)}
                                        </td>
                                        <td className="py-2 px-3 text-right font-mono-num font-semibold">
                                          {b.quantity}
                                        </td>
                                        <td className="py-2 px-3 text-right font-mono-num text-slate-500">
                                          {b.damagedQuantity || 0}
                                        </td>
                                        <td className="py-2 px-3 font-medium">
                                          {bExpired ? (
                                            <span className="text-red-700">Expired (Blocked)</span>
                                          ) : bNear ? (
                                            <span className="text-amber-700">Near Expiry</span>
                                          ) : b.quantity === 0 ? (
                                            <span className="text-slate-400">Out of Stock</span>
                                          ) : (
                                            <span className="text-emerald-700">Sellable</span>
                                          )}
                                        </td>
                                        {isAdmin && (
                                          <td className="py-2 px-3 text-right">
                                            <button
                                              type="button"
                                              onClick={() => setEditingBatch(b)}
                                              className="text-emerald-700 hover:underline font-medium cursor-pointer"
                                            >
                                              Edit
                                            </button>
                                          </td>
                                        )}
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            )}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add New Medicine + Initial Batch Modal */}
      {showAddModal && (
        <AddMedicineModal
          onClose={() => setShowAddModal(false)}
          onSaved={(msg) => {
            setShowAddModal(false);
            setFeedback({ type: 'success', text: msg });
          }}
          actor={actor}
        />
      )}

      {/* Edit Medicine Master Modal */}
      {editingMed && (
        <EditMedicineModal
          med={editingMed}
          onClose={() => setEditingMed(null)}
          onSaved={(msg) => {
            setEditingMed(null);
            setFeedback({ type: 'success', text: msg });
          }}
          actor={actor}
        />
      )}

      {/* Add New Batch Modal */}
      {addingBatchFor && (
        <AddBatchModal
          med={addingBatchFor}
          existingBatches={batches}
          onClose={() => setAddingBatchFor(null)}
          onSaved={(msg) => {
            setAddingBatchFor(null);
            setExpandedMedId(addingBatchFor.id);
            setFeedback({ type: 'success', text: msg });
          }}
          actor={actor}
        />
      )}

      {/* Edit Batch Modal */}
      {editingBatch && (
        <EditBatchModal
          batch={editingBatch}
          allBatchesForMed={batches.filter((b) => b.medicineId === editingBatch.medicineId)}
          onClose={() => setEditingBatch(null)}
          onSaved={(msg) => {
            setEditingBatch(null);
            setFeedback({ type: 'success', text: msg });
          }}
          actor={actor}
        />
      )}

      {/* Delete Confirmation Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 shadow-lg">
            <h3 className="text-base font-bold text-slate-900 mb-2">Delete Medicine</h3>
            <p className="text-sm text-slate-600 mb-5">
              Are you sure you want to delete <strong>{confirmDelete.name}</strong> and all{' '}
              {confirmDelete.batches.length} associated batch(es)? This action is logged in the audit trail.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 border border-slate-300 text-slate-700 text-sm font-medium rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold rounded-lg cursor-pointer"
              >
                Delete Medicine
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function AddMedicineModal({
  onClose,
  onSaved,
  actor,
}: {
  onClose: () => void;
  onSaved: (msg: string) => void;
  actor: { username: string; role: 'admin' | 'cashier' };
}) {
  const [name, setName] = useState('');
  const [genericName, setGenericName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [category, setCategory] = useState('Tablets');
  const [barcode, setBarcode] = useState('');
  const [minStockLevel, setMinStockLevel] = useState('10');
  const [rackNumber, setRackNumber] = useState('');

  const [batchNumber, setBatchNumber] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const [quantity, setQuantity] = useState('0');
  const [mfgDate, setMfgDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim() || !batchNumber.trim() || !expiryDate) {
      setError('Medicine Name, Batch Number, and Expiry Date are required.');
      return;
    }
    if (mfgDate && mfgDate >= expiryDate) {
      setError('Expiry date must be after manufacturing date.');
      return;
    }
    setSaving(true);
    try {
      await saveMedicineWithBatch(
        {
          name,
          genericName,
          companyName,
          category,
          barcode,
          minStockLevel: Number(minStockLevel) || 0,
          rackNumber,
        },
        {
          batchNumber,
          purchasePrice: Number(purchasePrice) || 0,
          salePrice: Number(salePrice) || 0,
          quantity: Number(quantity) || 0,
          mfgDate,
          expiryDate,
        },
        actor,
      );
      onSaved(`Added "${name.trim()}" with batch ${batchNumber.trim()}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save medicine.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell title="Add New Medicine & Initial Batch" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Medicine Name *" value={name} onChange={setName} required placeholder="e.g. Panadol 500mg" />
          <Field label="Generic Name" value={genericName} onChange={setGenericName} placeholder="e.g. Paracetamol" />
          <Field label="Company Name" value={companyName} onChange={setCompanyName} placeholder="e.g. GSK" />
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
            >
              {['Tablets', 'Capsules', 'Syrup', 'Injection', 'Drops', 'Cream/Ointment', 'Surgical', 'General'].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <Field label="Barcode" value={barcode} onChange={setBarcode} placeholder="Scan or enter barcode" />
          <Field label="Rack / Shelf Number" value={rackNumber} onChange={setRackNumber} placeholder="e.g. R-12" />
          <Field label="Minimum Stock Alert Level" type="number" value={minStockLevel} onChange={setMinStockLevel} />
        </div>

        <div className="border-t border-slate-200 pt-3">
          <div className="text-xs font-bold text-emerald-800 mb-2">Initial Batch Details</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Batch Number *" value={batchNumber} onChange={setBatchNumber} required placeholder="e.g. B-2026-01" />
            <Field label="Mfg Date" type="date" value={mfgDate} onChange={setMfgDate} />
            <Field label="Expiry Date *" type="date" value={expiryDate} onChange={setExpiryDate} required />
            <Field label="Purchase Price (PKR) *" type="number" step="0.01" value={purchasePrice} onChange={setPurchasePrice} required />
            <Field label="Sale Price (PKR) *" type="number" step="0.01" value={salePrice} onChange={setSalePrice} required />
            <Field label="Opening Quantity *" type="number" value={quantity} onChange={setQuantity} required />
          </div>
        </div>

        {error && <p className="text-xs text-red-600">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="px-4 py-2 border border-slate-300 rounded-lg text-sm font-medium text-slate-700 cursor-pointer">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-sm font-semibold cursor-pointer">
            {saving ? 'Saving...' : 'Save Medicine'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

function EditMedicineModal({
  med,
  onClose,
  onSaved,
  actor,
}: {
  med: MedicineWithBatches;
  onClose: () => void;
  onSaved: (msg: string) => void;
  actor: { username: string; role: 'admin' | 'cashier' };
}) {
  const [name, setName] = useState(med.name);
  const [genericName, setGenericName] = useState(med.genericName);
  const [companyName, setCompanyName] = useState(med.companyName);
  const [category, setCategory] = useState(med.category);
  const [barcode, setBarcode] = useState(med.barcode);
  const [minStockLevel, setMinStockLevel] = useState(String(med.minStockLevel));
  const [rackNumber, setRackNumber] = useState(med.rackNumber);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await updateMedicineMaster(
        med.id,
        {
          name,
          genericName,
          companyName,
          category,
          barcode,
          minStockLevel: Number(minStockLevel) || 0,
          rackNumber,
        },
        med.batches.map((b) => b.id),
        actor,
      );
      onSaved(`Updated "${name.trim()}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell title={`Edit Medicine — ${med.name}`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Medicine Name *" value={name} onChange={setName} required />
          <Field label="Generic Name" value={genericName} onChange={setGenericName} />
          <Field label="Company Name" value={companyName} onChange={setCompanyName} />
          <Field label="Category" value={category} onChange={setCategory} />
          <Field label="Barcode" value={barcode} onChange={setBarcode} />
          <Field label="Rack / Shelf Number" value={rackNumber} onChange={setRackNumber} />
          <Field label="Minimum Stock Level" type="number" value={minStockLevel} onChange={setMinStockLevel} />
        </div>
        {error && <p className="text-xs text-red-600">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="px-4 py-2 border border-slate-300 rounded-lg text-sm font-medium text-slate-700 cursor-pointer">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-sm font-semibold cursor-pointer">
            {saving ? 'Updating...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

function AddBatchModal({
  med,
  existingBatches,
  onClose,
  onSaved,
  actor,
}: {
  med: MedicineWithBatches;
  existingBatches: MedicineBatch[];
  onClose: () => void;
  onSaved: (msg: string) => void;
  actor: { username: string; role: 'admin' | 'cashier' };
}) {
  const [batchNumber, setBatchNumber] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const [quantity, setQuantity] = useState('0');
  const [mfgDate, setMfgDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await addBatchToMedicine(
        med.id,
        {
          batchNumber,
          purchasePrice: Number(purchasePrice) || 0,
          salePrice: Number(salePrice) || 0,
          quantity: Number(quantity) || 0,
          mfgDate,
          expiryDate,
        },
        existingBatches,
        actor,
      );
      onSaved(`Added batch ${batchNumber.trim()} to "${med.name}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add batch.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell title={`Add Batch — ${med.name}`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Batch Number *" value={batchNumber} onChange={setBatchNumber} required />
          <Field label="Quantity *" type="number" value={quantity} onChange={setQuantity} required />
          <Field label="Mfg Date" type="date" value={mfgDate} onChange={setMfgDate} />
          <Field label="Expiry Date *" type="date" value={expiryDate} onChange={setExpiryDate} required />
          <Field label="Purchase Price (PKR) *" type="number" step="0.01" value={purchasePrice} onChange={setPurchasePrice} required />
          <Field label="Sale Price (PKR) *" type="number" step="0.01" value={salePrice} onChange={setSalePrice} required />
        </div>
        {error && <p className="text-xs text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 border border-slate-300 rounded-lg text-sm font-medium text-slate-700 cursor-pointer">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-sm font-semibold cursor-pointer">
            {saving ? 'Saving...' : 'Add Batch'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

function EditBatchModal({
  batch,
  allBatchesForMed,
  onClose,
  onSaved,
  actor,
}: {
  batch: MedicineBatch;
  allBatchesForMed: MedicineBatch[];
  onClose: () => void;
  onSaved: (msg: string) => void;
  actor: { username: string; role: 'admin' | 'cashier' };
}) {
  const [batchNumber, setBatchNumber] = useState(batch.batchNumber);
  const [purchasePrice, setPurchasePrice] = useState(String(batch.purchasePrice));
  const [salePrice, setSalePrice] = useState(String(batch.salePrice));
  const [quantity, setQuantity] = useState(String(batch.quantity));
  const [mfgDate, setMfgDate] = useState(batch.mfgDate || '');
  const [expiryDate, setExpiryDate] = useState(batch.expiryDate);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await updateBatchDetails(
        batch.id,
        {
          batchNumber,
          purchasePrice: Number(purchasePrice) || 0,
          salePrice: Number(salePrice) || 0,
          quantity: Number(quantity) || 0,
          mfgDate,
          expiryDate,
        },
        allBatchesForMed,
        actor,
      );
      onSaved(`Updated batch ${batchNumber.trim()}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update batch.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell title={`Edit Batch — ${batch.medicineName}`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Batch Number *" value={batchNumber} onChange={setBatchNumber} required />
          <Field label="Sellable Quantity *" type="number" value={quantity} onChange={setQuantity} required />
          <Field label="Mfg Date" type="date" value={mfgDate} onChange={setMfgDate} />
          <Field label="Expiry Date *" type="date" value={expiryDate} onChange={setExpiryDate} required />
          <Field label="Purchase Price (PKR) *" type="number" step="0.01" value={purchasePrice} onChange={setPurchasePrice} required />
          <Field label="Sale Price (PKR) *" type="number" step="0.01" value={salePrice} onChange={setSalePrice} required />
        </div>
        {error && <p className="text-xs text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 border border-slate-300 rounded-lg text-sm font-medium text-slate-700 cursor-pointer">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-sm font-semibold cursor-pointer">
            {saving ? 'Updating...' : 'Save Batch'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

function ModalShell({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="max-w-2xl w-full bg-white border border-slate-200 rounded-xl p-6 shadow-xl my-8">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
          <h3 className="text-base font-bold text-slate-900">{title}</h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = 'text',
  required = false,
  placeholder,
  step,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  type?: string;
  required?: boolean;
  placeholder?: string;
  step?: string;
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-700 mb-1">{label}</label>
      <input
        type={type}
        step={step}
        required={required}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
      />
    </div>
  );
}
