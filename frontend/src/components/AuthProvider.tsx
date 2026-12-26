"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from "firebase/auth";
import { getFirebaseAuth, googleProvider, isFirebaseConfigured } from "@/lib/firebase";
import { setActiveSessionOwner, setAuthTokenProvider } from "@/lib/api";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  configured: boolean;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function formatAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? "";
  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Incorrect email or password.";
    case "auth/email-already-in-use":
      return "An account with this email already exists. Try signing in.";
    case "auth/weak-password":
      return "Password must be at least 6 characters.";
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/popup-closed-by-user":
      return "Sign-in window was closed before completing.";
    case "auth/operation-not-allowed":
      return "This sign-in method isn't enabled yet in Firebase Console → Authentication → Sign-in method.";
    case "auth/unauthorized-domain":
      return "This domain isn't authorized yet in Firebase Console → Authentication → Settings → Authorized domains.";
    case "auth/network-request-failed":
      return "Network error while contacting Firebase Auth.";
    default:
      return err instanceof Error ? err.message : "Authentication failed.";
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const configured = isFirebaseConfigured();

  useEffect(() => {
    const auth = getFirebaseAuth();
    if (!auth) {
      setActiveSessionOwner(null);
      setLoading(false);
      return;
    }
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setActiveSessionOwner(nextUser?.uid ?? null);
      setAuthTokenProvider(nextUser ? () => nextUser.getIdToken() : null);
      setLoading(false);
    });
    return () => {
      unsub();
      setAuthTokenProvider(null);
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      configured,
      async signInWithEmail(email: string, password: string) {
        const auth = getFirebaseAuth();
        if (!auth) throw new Error("Firebase is not configured.");
        await signInWithEmailAndPassword(auth, email.trim(), password);
      },
      async signUpWithEmail(name: string, email: string, password: string) {
        const auth = getFirebaseAuth();
        if (!auth) throw new Error("Firebase is not configured.");
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (name.trim()) {
          await updateProfile(cred.user, { displayName: name.trim() });
        }
      },
      async signInWithGoogle() {
        const auth = getFirebaseAuth();
        if (!auth) throw new Error("Firebase is not configured.");
        await signInWithPopup(auth, googleProvider);
      },
      async resetPassword(email: string) {
        const auth = getFirebaseAuth();
        if (!auth) throw new Error("Firebase is not configured.");
        await sendPasswordResetEmail(auth, email.trim());
      },
      async signOut() {
        const auth = getFirebaseAuth();
        setAuthTokenProvider(null);
        setActiveSessionOwner(null);
        if (!auth) return;
        await firebaseSignOut(auth);
      },
    }),
    [user, loading, configured]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>.");
  return ctx;
}
