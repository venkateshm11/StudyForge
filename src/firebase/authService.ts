import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  updateProfile,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from './config';
import { DEFAULT_TIMEZONE, BANKING_EXAMS } from '../lib/constants';
import type { UserProfile } from '../types/models';

function requireFirebase() {
  if (!isFirebaseConfigured || !auth || !db) {
    throw new Error(
      'Firebase is not configured yet. Add your VITE_FIREBASE_* keys to .env.local and restart.'
    );
  }
  return { auth, db };
}

export function mapAuthError(error: unknown): string {
  const code = (error as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/user-disabled':
      return 'This account has been disabled.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Incorrect email or password.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network error. Check your internet connection and try again.';
    default:
      return error instanceof Error ? error.message : 'Authentication failed.';
  }
}

export function subscribeToAuth(callback: (user: User | null) => void) {
  if (!auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}

export async function registerUser(email: string, password: string, displayName: string): Promise<User> {
  const { auth: fbAuth, db: fbDb } = requireFirebase();
  const credential = await createUserWithEmailAndPassword(fbAuth, email.trim(), password);
  const cleanName = displayName.trim() || email.split('@')[0];
  await updateProfile(credential.user, { displayName: cleanName });

  const now = Date.now();
  const profile: UserProfile = {
    uid: credential.user.uid,
    email: credential.user.email ?? email.trim(),
    displayName: cleanName,
    examTargets: [...BANKING_EXAMS.slice(0, 6)],
    timezone: DEFAULT_TIMEZONE,
    createdAt: now,
    updatedAt: now,
  };
  await setDoc(doc(fbDb, 'users', credential.user.uid), profile, { merge: true });
  return credential.user;
}

export async function loginUser(email: string, password: string): Promise<User> {
  const { auth: fbAuth } = requireFirebase();
  const credential = await signInWithEmailAndPassword(fbAuth, email.trim(), password);
  return credential.user;
}

export async function logoutUser(): Promise<void> {
  if (!auth) return;
  await signOut(auth);
}

export async function sendResetEmail(email: string): Promise<void> {
  const { auth: fbAuth } = requireFirebase();
  await sendPasswordResetEmail(fbAuth, email.trim());
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const { db: fbDb } = requireFirebase();
  const ref = doc(fbDb, 'users', user.uid);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    return snap.data() as UserProfile;
  }
  const now = Date.now();
  const profile: UserProfile = {
    uid: user.uid,
    email: user.email ?? '',
    displayName: user.displayName || (user.email ? user.email.split('@')[0] : 'Aspirant'),
    examTargets: [...BANKING_EXAMS.slice(0, 6)],
    timezone: DEFAULT_TIMEZONE,
    createdAt: now,
    updatedAt: now,
  };
  await setDoc(ref, profile);
  return profile;
}
