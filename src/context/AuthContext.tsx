import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, signInWithGoogle, logOutFirebase } from '../lib/firebase';
import { apiRequest, setSessionToken, getSessionToken } from '../lib/api';
import type { AuthUser } from '../types/api';

export type AuthModalMode = 'login' | 'register' | 'forgot' | 'claim-admin';

interface SetupStatus {
  needsAdminClaim: boolean;
  adminExists: boolean;
  emailDeliveryConfigured: boolean;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  setupStatus: SetupStatus;
  authModalOpen: boolean;
  authModalMode: AuthModalMode;
  openAuthModal: (mode?: AuthModalMode) => void;
  closeAuthModal: () => void;
  setAuthModalMode: (mode: AuthModalMode) => void;
  loginWithPassword: (email: string, password: string) => Promise<void>;
  registerWithPassword: (payload: {
    email: string;
    password: string;
    displayName: string;
    ign?: string;
    ffUid?: string;
    phone?: string;
    referralCode?: string;
    accountType: 'participant' | 'captain';
  }) => Promise<void>;
  claimFirstAdmin: (payload: {
    email: string;
    displayName: string;
    password: string;
    passcode?: string;
  }) => Promise<void>;
  loginWithGooglePopup: () => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  refreshSetupStatus: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [setupStatus, setSetupStatus] = useState<SetupStatus>({
    needsAdminClaim: false,
    adminExists: true,
    emailDeliveryConfigured: false,
  });
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>('login');

  const refreshSetupStatus = useCallback(async () => {
    try {
      const data = await apiRequest<SetupStatus>('/api/auth/setup-status');
      setSetupStatus(data);
    } catch (err) {
      console.error('Setup status error:', err);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const data = await apiRequest<{ user: AuthUser }>('/api/auth/me');
      setUser(data.user);
    } catch {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    refreshSetupStatus();
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (getSessionToken()) {
        setLoading(false);
        return;
      }
      if (fbUser) {
        try {
          const data = await apiRequest<{ user: AuthUser }>('/api/auth/firebase-sync', {
            method: 'POST',
          });
          setUser(data.user);
        } catch (err) {
          console.error('Firebase user sync failed:', err);
          setUser(null);
        }
      } else {
        setUser(null);
      }
      setLoading(false);
    });
    return () => unsub();
  }, [refreshSetupStatus]);

  const openAuthModal = useCallback((mode: AuthModalMode = 'login') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const loginWithPassword = useCallback(async (email: string, password: string) => {
    const data = await apiRequest<{ user: AuthUser; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setSessionToken(data.token);
    setUser(data.user);
    setAuthModalOpen(false);
  }, []);

  const registerWithPassword = useCallback(
    async (payload: {
      email: string;
      password: string;
      displayName: string;
      ign?: string;
      ffUid?: string;
      phone?: string;
      referralCode?: string;
      accountType: 'participant' | 'captain';
    }) => {
      const data = await apiRequest<{ user: AuthUser; token: string }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setSessionToken(data.token);
      setUser(data.user);
      setAuthModalOpen(false);
    },
    [],
  );

  const claimFirstAdmin = useCallback(
    async (payload: {
      email: string;
      displayName: string;
      password: string;
      passcode?: string;
    }) => {
      const data = await apiRequest<{ user: AuthUser; token: string }>('/api/auth/claim-admin', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setSessionToken(data.token);
      setUser(data.user);
      setAuthModalOpen(false);
      await refreshSetupStatus();
    },
    [refreshSetupStatus],
  );

  const loginWithGooglePopup = useCallback(async () => {
    setSessionToken(null);
    await signInWithGoogle();
    const data = await apiRequest<{ user: AuthUser }>('/api/auth/firebase-sync', {
      method: 'POST',
    });
    setUser(data.user);
    setAuthModalOpen(false);
    await refreshSetupStatus();
  }, [refreshSetupStatus]);

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore logout network errors
    }
    setSessionToken(null);
    if (auth.currentUser) {
      await logOutFirebase();
    }
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        setupStatus,
        authModalOpen,
        authModalMode,
        openAuthModal,
        closeAuthModal,
        setAuthModalMode,
        loginWithPassword,
        registerWithPassword,
        claimFirstAdmin,
        loginWithGooglePopup,
        logout,
        refreshUser,
        refreshSetupStatus,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
