import React, { useState } from 'react';
import { Lock, Unlock } from 'lucide-react';
import { hashPin } from '../utils/format';

interface LockScreenModalProps {
  expectedPinHash: string;
  operatorName: string;
  onUnlock: () => void;
  onSignOut: () => void;
}

export function LockScreenModal({
  expectedPinHash,
  operatorName,
  onUnlock,
  onSignOut,
}: LockScreenModalProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!pin.trim()) {
      setError('Enter your Store Terminal PIN.');
      return;
    }
    const hashed = await hashPin(pin);
    if (hashed === expectedPinHash) {
      setPin('');
      onUnlock();
    } else {
      setError('Incorrect Terminal PIN.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="max-w-sm w-full bg-white border border-slate-200 rounded-xl p-6 shadow-lg">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Terminal Locked</h2>
            <p className="text-xs text-slate-500">Operator: {operatorName}</p>
          </div>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Enter Store PIN to Unlock
            </label>
            <input
              type="password"
              autoFocus
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="••••"
              className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          {error && <p className="text-xs text-red-600">{error}</p>}
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="flex-1 py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-lg flex items-center justify-center gap-2 cursor-pointer"
            >
              <Unlock className="w-4 h-4" />
              <span>Unlock</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="py-2.5 px-3 border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-medium rounded-lg cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
