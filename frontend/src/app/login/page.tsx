"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Loader2 } from "lucide-react";
import { formatAuthError, useAuth } from "@/components/AuthProvider";
import { Button, PaperlessMark } from "@/components/ui/primitives";

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const { user, loading, configured, signInWithEmail, signUpWithEmail, signInWithGoogle, resetPassword } =
    useAuth();

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && user) {
      router.replace("/dashboard");
    }
  }, [loading, user, router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      if (mode === "signin") {
        await signInWithEmail(email, password);
      } else {
        await signUpWithEmail(name, email, password);
      }
      router.push("/dashboard");
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogle() {
    setError(null);
    setNotice(null);
    setGoogleBusy(true);
    try {
      await signInWithGoogle();
      router.push("/dashboard");
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setGoogleBusy(false);
    }
  }

  async function handleForgot() {
    if (!email.trim()) {
      setError("Enter your email address above first, then click Forgot password.");
      return;
    }
    setError(null);
    setNotice(null);
    try {
      await resetPassword(email);
      setNotice("Password reset link sent. Check your inbox.");
    } catch (err) {
      setError(formatAuthError(err));
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg)] text-[var(--text)]">
      {/* Minimal top link */}
      <header className="flex h-14 items-center justify-between px-4 sm:px-8">
        <Link href="/" className="flex items-center gap-2 text-[var(--text)]">
          <PaperlessMark className="h-[18px] w-[18px]" />
          <span className="text-[15px] font-semibold tracking-[-0.02em]">paperless</span>
        </Link>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-[12.5px] text-[var(--text-muted)] transition hover:text-[var(--text)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.7} />
          Back
        </Link>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 pb-16 pt-6">
        <div className="w-full max-w-[400px]">
          <div className="mb-7">
            <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-[var(--primary)]">
              Account
            </p>
            <h1 className="font-editorial mt-2 text-[32px] font-normal leading-tight tracking-[-0.025em] text-[var(--text)]">
              {mode === "signin" ? "Sign in to paperless." : "Create your account."}
            </h1>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-[var(--text-muted)]">
              Keep your analyzed documents isolated to your account across sessions.
            </p>
          </div>

          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-6 shadow-[var(--shadow-subtle)]">
            {!configured && (
              <div className="mb-4 rounded-md border border-[var(--warning)]/45 bg-[var(--warning-soft)] px-3 py-2 text-[12px] text-[var(--warning-text)]">
                Firebase environment variables are missing. Add them to{" "}
                <code className="font-mono">frontend/.env.local</code>.
              </div>
            )}

            <Button
              type="button"
              variant="secondary"
              onClick={() => void handleGoogle()}
              disabled={googleBusy || submitting || !configured}
              className="h-10 w-full justify-center"
            >
              {googleBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <GoogleMark />}
              Continue with Google
            </Button>

            <div className="relative my-5 flex items-center">
              <div className="h-px flex-1 bg-[var(--border)]" />
              <span className="px-3 text-[11px] text-[var(--text-dim)]">or with email</span>
              <div className="h-px flex-1 bg-[var(--border)]" />
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
              {mode === "signup" && (
                <label className="block">
                  <span className="mb-1 block text-[11.5px] font-medium text-[var(--text-muted)]">
                    Full name
                  </span>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ananya Deshmukh"
                    className="h-9 w-full rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-[13px] text-[var(--text)] placeholder:text-[var(--text-dim)] outline-none focus:border-[var(--primary)]"
                  />
                </label>
              )}

              <label className="block">
                <span className="mb-1 block text-[11.5px] font-medium text-[var(--text-muted)]">
                  Email address
                </span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="h-9 w-full rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-[13px] text-[var(--text)] placeholder:text-[var(--text-dim)] outline-none focus:border-[var(--primary)]"
                />
              </label>

              <label className="block">
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-[11.5px] font-medium text-[var(--text-muted)]">
                    Password
                  </span>
                  {mode === "signin" && (
                    <button
                      type="button"
                      onClick={() => void handleForgot()}
                      className="text-[11px] text-[var(--primary)] hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="h-9 w-full rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-[13px] text-[var(--text)] placeholder:text-[var(--text-dim)] outline-none focus:border-[var(--primary)]"
                />
              </label>

              {error && (
                <p className="rounded-md border border-[var(--danger)]/35 bg-[var(--danger-soft)] px-3 py-2 text-[12px] text-[var(--danger-text)]">
                  {error}
                </p>
              )}
              {notice && (
                <p className="rounded-md border border-[var(--primary)]/30 bg-[var(--primary-soft)] px-3 py-2 text-[12px] text-[var(--primary)]">
                  {notice}
                </p>
              )}

              <Button
                type="submit"
                variant="primary"
                disabled={submitting || googleBusy || !configured}
                className="h-10 w-full"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {mode === "signin" ? "Sign in" : "Create account"}
              </Button>
            </form>

            <p className="mt-5 text-center text-[12.5px] text-[var(--text-muted)]">
              {mode === "signin" ? (
                <>
                  New to paperless?{" "}
                  <button
                    onClick={() => {
                      setMode("signup");
                      setError(null);
                      setNotice(null);
                    }}
                    className="font-medium text-[var(--primary)] hover:underline"
                  >
                    Create an account
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{" "}
                  <button
                    onClick={() => {
                      setMode("signin");
                      setError(null);
                      setNotice(null);
                    }}
                    className="font-medium text-[var(--primary)] hover:underline"
                  >
                    Sign in
                  </button>
                </>
              )}
            </p>
          </div>

          <p className="mt-5 text-center text-[12px] text-[var(--text-dim)]">
            Just exploring?{" "}
            <Link href="/dashboard" className="text-[var(--text-muted)] underline-offset-2 hover:text-[var(--text)] hover:underline">
              Continue as guest →
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
