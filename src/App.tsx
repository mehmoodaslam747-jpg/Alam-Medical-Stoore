import React, { useState } from 'react';
import {
  BarChart3,
  BookOpen,
  FileSpreadsheet,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Package,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Truck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { CashbookModule } from './components/CashbookModule';
import { CustomersModule } from './components/CustomersModule';
import { DashboardModule } from './components/DashboardModule';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExpenseModule } from './components/ExpenseModule';
import { InventoryModule } from './components/InventoryModule';
import { LockScreenModal } from './components/LockScreenModal';
import { LoginScreen } from './components/LoginScreen';
import { PosModule } from './components/PosModule';
import { ProfitLossModule } from './components/ProfitLossModule';
import { PurchaseModule } from './components/PurchaseModule';
import { ReportsModule } from './components/ReportsModule';
import { ReturnsModule } from './components/ReturnsModule';
import { SecurityBackupModule } from './components/SecurityBackupModule';
import { SuppliersModule } from './components/SuppliersModule';
import { PharmacyProvider, usePharmacy } from './context/PharmacyContext';
import { TRANSLATIONS } from './i18n';
import { AppModule } from './types';

function PharmacyShell() {
  const {
    authReady,
    user,
    isAuthorized,
    role,
    staffProfile,
    lang,
    setLang,
    signOutUser,
    storeSettings,
    dataLoading,
  } = usePharmacy();

  const [activeModule, setActiveModule] = useState<AppModule>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [terminalLocked, setTerminalLocked] = useState(false);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8FAF9] flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl px-6 py-5 text-sm text-slate-600">
          Loading Alam Medical Store...
        </div>
      </div>
    );
  }

  if (!user || !isAuthorized || !role) {
    return <LoginScreen />;
  }

  const t = TRANSLATIONS[lang];
  const isAdmin = role === 'admin';

  const navItems: Array<{
    id: AppModule;
    label: string;
    icon: React.ReactNode;
    adminOnly?: boolean;
  }> = [
    { id: 'dashboard', label: t.dashboard, icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'pos', label: t.posBilling, icon: <ShoppingCart className="w-4 h-4" /> },
    { id: 'inventory', label: t.inventory, icon: <Package className="w-4 h-4" /> },
    { id: 'purchases', label: t.purchases, icon: <ShoppingBag className="w-4 h-4" />, adminOnly: true },
    { id: 'customers', label: t.customers, icon: <Users className="w-4 h-4" /> },
    { id: 'suppliers', label: t.suppliers, icon: <Truck className="w-4 h-4" />, adminOnly: true },
    { id: 'expenses', label: t.expenses, icon: <Wallet className="w-4 h-4" />, adminOnly: true },
    { id: 'profit_loss', label: t.profitLoss, icon: <BarChart3 className="w-4 h-4" />, adminOnly: true },
    { id: 'cashbook', label: t.cashbook, icon: <BookOpen className="w-4 h-4" />, adminOnly: true },
    { id: 'returns', label: t.returns, icon: <RotateCcw className="w-4 h-4" /> },
    { id: 'reports', label: t.reports, icon: <FileSpreadsheet className="w-4 h-4" />, adminOnly: true },
    { id: 'security', label: t.security, icon: <ShieldCheck className="w-4 h-4" />, adminOnly: true },
  ];

  const visibleNav = navItems.filter((item) => !item.adminOnly || isAdmin);
  const currentNav = visibleNav.find((n) => n.id === activeModule) || visibleNav[0];

  const selectModule = (id: AppModule) => {
    setActiveModule(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#F8FAF9] text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col w-64 shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-emerald-700 text-white flex items-center justify-center font-bold text-base shrink-0">
            A
          </div>
          <div className="min-w-0">
            <div className="text-sm font-extrabold tracking-tight text-slate-900 truncate">
              {t.storeName}
            </div>
            <div className="text-[11px] text-slate-500 truncate">{t.storeSubtitle}</div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {visibleNav.map((item) => {
            const active = currentNav.id === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectModule(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-emerald-700 text-white'
                    : 'text-slate-700 hover:bg-emerald-50/70 hover:text-emerald-900'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="text-xs">
            <div className="font-semibold text-slate-900 truncate">
              {staffProfile?.fullName || user.email}
            </div>
            <div className="text-slate-500">
              {isAdmin ? t.adminRole : t.cashierRole} · {user.email}
            </div>
          </div>
          <button
            type="button"
            onClick={signOutUser}
            className="w-full py-2 px-3 border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium rounded-lg flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t.logout}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-50 w-72 bg-white h-full flex flex-col border-r border-slate-200 shadow-xl">
            <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <span className="text-sm font-extrabold text-slate-900">{t.storeName}</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {visibleNav.map((item) => {
                const active = currentNav.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectModule(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium cursor-pointer ${
                      active ? 'bg-emerald-700 text-white' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200">
              <button
                type="button"
                onClick={signOutUser}
                className="w-full py-2 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{t.logout}</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="no-print bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 border border-slate-200 rounded-lg text-slate-700 cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-sm font-bold text-slate-900 truncate whitespace-nowrap">
              {currentNav.label}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLang(lang === 'en' ? 'ur' : 'en')}
              className="px-3 py-1.5 border border-slate-200 hover:bg-slate-50 rounded-lg text-xs font-medium text-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {lang === 'en' ? 'اردو' : 'English'}
            </button>

            {storeSettings?.terminalPinHash && (
              <button
                type="button"
                onClick={() => setTerminalLocked(true)}
                className="px-3 py-1.5 border border-slate-200 hover:bg-slate-50 rounded-lg text-xs font-medium text-slate-700 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t.lockScreen}</span>
              </button>
            )}

            {currentNav.id !== 'pos' && (
              <button
                type="button"
                onClick={() => selectModule('pos')}
                className="px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                POS Billing
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {dataLoading ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              Synchronizing Alam Medical Store records...
            </div>
          ) : (
            <>
              {currentNav.id === 'dashboard' && <DashboardModule onNavigate={selectModule} />}
              {currentNav.id === 'pos' && <PosModule />}
              {currentNav.id === 'inventory' && <InventoryModule />}
              {currentNav.id === 'purchases' && isAdmin && <PurchaseModule />}
              {currentNav.id === 'customers' && <CustomersModule />}
              {currentNav.id === 'suppliers' && isAdmin && <SuppliersModule />}
              {currentNav.id === 'expenses' && isAdmin && <ExpenseModule />}
              {currentNav.id === 'profit_loss' && isAdmin && <ProfitLossModule />}
              {currentNav.id === 'cashbook' && isAdmin && <CashbookModule />}
              {currentNav.id === 'returns' && <ReturnsModule />}
              {currentNav.id === 'reports' && isAdmin && <ReportsModule />}
              {currentNav.id === 'security' && isAdmin && <SecurityBackupModule />}
            </>
          )}
        </main>
      </div>

      {terminalLocked && storeSettings?.terminalPinHash && (
        <LockScreenModal
          expectedPinHash={storeSettings.terminalPinHash}
          operatorName={staffProfile?.fullName || user.email || 'Operator'}
          onUnlock={() => setTerminalLocked(false)}
          onSignOut={signOutUser}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PharmacyProvider>
        <PharmacyShell />
      </PharmacyProvider>
    </ErrorBoundary>
  );
}
