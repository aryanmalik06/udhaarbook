import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { AdminWorkspace } from './components/AdminWorkspace.tsx';
import { CustomerPublicLedger } from './components/CustomerPublicLedger.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { LandingAuthPage } from './components/LandingAuthPage.tsx';
import { ShopOnboardingModal } from './components/ShopOnboardingModal.tsx';
import { ShopkeeperWorkspace } from './components/ShopkeeperWorkspace.tsx';
import { AuthProvider, useAuth } from './contexts/AuthContext.tsx';
import { useOnlineStatus } from './hooks/useOnlineStatus.ts';

function getInitialLedgerToken(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const queryToken = params.get('ledger');
  if (queryToken) return queryToken;
  const match = window.location.pathname.match(/^\/ledger\/([a-zA-Z0-9_-]+)/);
  return match ? match[1] : null;
}

const OfflineBanner: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;
  return (
    <div className="fixed bottom-16 lg:bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white shadow-lg">
      <WifiOff className="w-3.5 h-3.5" />
      <span>Offline Mode — Cached views active</span>
    </div>
  );
};

const AppRouter: React.FC = () => {
  const {
    firebaseUser,
    activeShop,
    isSuperAdmin,
    workspaceMode,
    loading,
  } = useAuth();
  const [ledgerToken, setLedgerToken] = useState<string | null>(getInitialLedgerToken);

  useEffect(() => {
    const onPop = () => setLedgerToken(getInitialLedgerToken());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const openPublicLedger = (token: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set('ledger', token);
    window.history.pushState({}, '', url.toString());
    setLedgerToken(token);
  };

  const exitPublicLedger = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('ledger');
    window.history.pushState({}, '', url.pathname === '/' ? '/' : '/');
    setLedgerToken(null);
  };

  if (ledgerToken) {
    return <CustomerPublicLedger shareToken={ledgerToken} onExit={exitPublicLedger} />;
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
        <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
          Loading UdhaarBook...
        </p>
      </div>
    );
  }

  if (!firebaseUser) {
    return <LandingAuthPage onOpenLedgerToken={openPublicLedger} />;
  }

  if (isSuperAdmin && workspaceMode === 'admin') {
    return <AdminWorkspace />;
  }

  if (!activeShop) {
    return <ShopOnboardingModal />;
  }

  return (
    <ShopkeeperWorkspace
      shop={activeShop}
      onOpenPublicLedger={openPublicLedger}
    />
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppRouter />
        <OfflineBanner />
      </AuthProvider>
    </ErrorBoundary>
  );
}
