import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleAuthProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase.ts';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  ensureUserProfile,
} from '../services/udhaarService.ts';
import type { Shop, UserProfile } from '../types/udhaar.ts';

interface AuthContextValue {
  firebaseUser: User | null;
  userProfile: UserProfile | null;
  shops: Shop[];
  activeShop: Shop | null;
  setActiveShopId: (shopId: string) => void;
  isSuperAdmin: boolean;
  workspaceMode: 'shopkeeper' | 'admin';
  setWorkspaceMode: (mode: 'shopkeeper' | 'admin') => void;
  loading: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [shops, setShops] = useState<Shop[]>([]);
  const [activeShopId, setActiveShopId] = useState<string>('');
  const [workspaceMode, setWorkspaceMode] = useState<'shopkeeper' | 'admin'>('shopkeeper');
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthError(null);
      if (!user) {
        setUserProfile(null);
        setShops([]);
        setActiveShopId('');
        setWorkspaceMode('shopkeeper');
        setLoading(false);
        return;
      }

      try {
        const profile = await ensureUserProfile(user);
        setUserProfile(profile);
        if (profile.activeShopId) {
          setActiveShopId(profile.activeShopId);
        }
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Failed to load user profile.');
      } finally {
        setLoading(false);
      }
    });

    return () => unsubAuth();
  }, []);

  const isSuperAdmin = Boolean(
    firebaseUser?.emailVerified &&
      (firebaseUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL ||
        userProfile?.role === 'super_admin')
  );

  // Real-time shop subscription for the logged-in shopkeeper
  useEffect(() => {
    if (!firebaseUser || !userProfile) {
      setShops([]);
      return;
    }

    const q = query(
      collection(db, 'shops'),
      where('ownerUid', '==', firebaseUser.uid)
    );

    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const loaded = snapshot.docs.map((d) => d.data() as Shop);
        setShops(loaded);
        if (loaded.length > 0 && !loaded.some((s) => s.id === activeShopId)) {
          setActiveShopId(loaded[0].id);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'shops');
      }
    );

    return () => unsub();
  }, [firebaseUser, userProfile, activeShopId]);

  // Listen to userProfile updates in real time
  useEffect(() => {
    if (!firebaseUser) return;
    const unsub = onSnapshot(
      doc(db, 'users', firebaseUser.uid),
      (snap) => {
        if (snap.exists()) {
          setUserProfile(snap.data() as UserProfile);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `users/${firebaseUser.uid}`);
      }
    );
    return () => unsub();
  }, [firebaseUser]);

  const signInWithGoogle = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in cancelled or failed.');
    }
  };

  const signOutUser = async () => {
    await signOut(auth);
  };

  const activeShop = shops.find((s) => s.id === activeShopId) || shops[0] || null;

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        userProfile,
        shops,
        activeShop,
        setActiveShopId,
        isSuperAdmin,
        workspaceMode,
        setWorkspaceMode,
        loading,
        authError,
        signInWithGoogle,
        signOutUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
