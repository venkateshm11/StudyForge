import React, { createContext, useContext, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { isFirebaseConfigured } from '../firebase/config';
import {
  ensureUserProfile,
  loginUser,
  logoutUser,
  registerUser,
  sendResetEmail,
  subscribeToAuth,
} from '../firebase/authService';
import { bootstrapNewAccountData } from '../firebase/dataService';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  configured: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, displayName: string) => Promise<void>;
  logout: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setLoading(false);
      return;
    }
    const unsub = subscribeToAuth(async (fbUser) => {
      setUser(fbUser);
      if (fbUser) {
        try {
          await ensureUserProfile(fbUser);
          await bootstrapNewAccountData(fbUser.uid);
        } catch {
          // Offline or transient Firestore error — user stays authenticated locally
        }
      }
      setLoading(false);
    });
    return unsub;
  }, []);

  const login = async (email: string, password: string) => {
    await loginUser(email, password);
  };

  const register = async (email: string, password: string, displayName: string) => {
    const newUser = await registerUser(email, password, displayName);
    await bootstrapNewAccountData(newUser.uid);
  };

  const logout = async () => {
    await logoutUser();
  };

  const resetPassword = async (email: string) => {
    await sendResetEmail(email);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        configured: isFirebaseConfigured,
        login,
        register,
        logout,
        resetPassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
