import React, { useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { usePharmacy } from '../context/PharmacyContext';

export function LoginScreen() {
  const { signInGoogle, authError, lang, setLang } = usePharmacy();
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleLogin = async () => {
    setLoading(true);
    setLocalError(null);
    try {
      await signInGoogle();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Sign-in failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAF9] flex flex-col justify-between p-6">
      <div className="max-w-md w-full mx-auto my-auto bg-white border border-slate-200 rounded-xl p-8">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-emerald-700 text-white flex items-center justify-center font-bold text-lg">
              A
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900">
                {lang === 'ur' ? 'عالم میڈیکل اسٹور' : 'ALAM MEDICAL STORE'}
              </h1>
              <p className="text-xs text-slate-500">
                {lang === 'ur' ? 'فارمیسی مینجمنٹ سسٹم · پاکستان' : 'Pharmacy Management System · Pakistan (PKR)'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLang(lang === 'en' ? 'ur' : 'en')}
            className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            {lang === 'en' ? 'اردو' : 'English'}
          </button>
        </div>

        <div className="border-t border-slate-100 pt-6">
          <div className="flex items-center gap-2 text-emerald-800 text-sm font-semibold mb-2">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>{lang === 'ur' ? 'محفوظ ایڈمن اور کیشیئر لاگ ان' : 'Secure Staff Sign-In (Admin & Cashier)'}</span>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed mb-6">
            {lang === 'ur'
              ? 'اسٹور ریکارڈز، سیلز بلنگ، اسٹاک اور کھاتوں تک رسائی کے لیے اپنے منظور شدہ گوگل اکاؤنٹ سے سائن ان کریں۔'
              : 'Sign in with your authorized Google account to access POS billing, medicine inventory, purchases, ledgers, and financial reports.'}
          </p>

          {(authError || localError) && (
            <div className="mb-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 leading-relaxed">
              {authError || localError}
            </div>
          )}

          <button
            type="button"
            onClick={handleLogin}
            disabled={loading}
            className="w-full py-3 px-4 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-semibold text-sm rounded-lg transition-colors flex items-center justify-center gap-2.5 cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            <span>
              {loading
                ? lang === 'ur'
                  ? 'سائن ان ہو رہا ہے...'
                  : 'Signing in...'
                : lang === 'ur'
                ? 'گوگل کے ذریعے لاگ ان کریں'
                : 'Sign In with Google'}
            </span>
          </button>

          <p className="mt-5 text-xs text-slate-500 text-center">
            {lang === 'ur'
              ? 'کیشیئر اکاؤنٹس ایڈمن کے ذریعے سیکیورٹی ماڈیول سے شامل کیے جاتے ہیں۔'
              : 'Role-based access: Admin manages staff, inventory, purchases & accounts. Cashiers operate POS & customer collections.'}
          </p>
        </div>
      </div>

      <footer className="text-center text-xs text-slate-400">
        ALAM MEDICAL STORE · Pakistan · PKR Ledger System
      </footer>
    </div>
  );
}
