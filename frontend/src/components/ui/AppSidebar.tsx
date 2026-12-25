"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { FileText, Globe2, LayoutGrid, LogIn, LogOut, Plus, Shield } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { PaperlessMark } from "./primitives";

export function AppSidebar({
  online,
  docCount,
  indianLangCount = 10,
}: {
  online: boolean | null;
  docCount: number;
  indianLangCount?: number;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, signOut } = useAuth();

  const navItems = [
    { href: "/dashboard", label: "Overview", icon: LayoutGrid, active: pathname === "/dashboard" },
    { href: "/dashboard#analyze", label: "Analyze document", icon: Plus, active: false },
    { href: "/dashboard#documents", label: "Recent documents", icon: FileText, count: docCount, active: false },
    { href: "/#languages", label: "Languages", icon: Globe2, count: indianLangCount, active: false },
  ];

  return (
    <aside className="hidden w-[232px] shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface)] lg:flex">
      <div className="flex h-14 items-center px-5">
        <Link href="/" className="flex items-center gap-2 text-[var(--text)]">
          <PaperlessMark className="h-[18px] w-[18px] text-[var(--text)]" />
          <span className="text-[15px] font-semibold tracking-[-0.02em]">paperless</span>
        </Link>
      </div>

      <nav className="flex-1 space-y-0.5 px-3 py-3">
        <div className="px-2.5 pb-2 text-[10px] font-medium uppercase tracking-[0.1em] text-[var(--text-dim)]">
          Workspace
        </div>
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              href={item.href}
              className={`flex items-center justify-between rounded-md px-2.5 py-2 text-[13px] transition-colors ${
                item.active
                  ? "bg-[var(--primary-soft)] font-medium text-[var(--primary)]"
                  : "text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="h-4 w-4 shrink-0" strokeWidth={1.65} />
                {item.label}
              </span>
              {typeof item.count === "number" && (
                <span className="font-mono text-[11px] tabular-nums text-[var(--text-dim)]">
                  {item.count}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="space-y-3 border-t border-[var(--border)] p-4">
        {user ? (
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate text-[12px] font-medium text-[var(--text)]">
                {user.displayName || user.email?.split("@")[0]}
              </div>
              <div className="truncate text-[10.5px] text-[var(--text-dim)]">
                {user.email}
              </div>
            </div>
            <button
              onClick={async () => {
                await signOut();
                router.push("/");
              }}
              title="Sign out"
              className="rounded p-1.5 text-[var(--text-dim)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            >
              <LogOut className="h-3.5 w-3.5" strokeWidth={1.7} />
            </button>
          </div>
        ) : (
          <Link
            href="/login"
            className="flex items-center justify-center gap-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 text-[12px] font-medium text-[var(--text)] transition hover:bg-[var(--surface-2)]"
          >
            <LogIn className="h-3.5 w-3.5 text-[var(--primary)]" strokeWidth={1.7} />
            Sign in
          </Link>
        )}

        <div className="flex items-center justify-between border-t border-[var(--border)] pt-3 text-[11px]">
          <span className="text-[var(--text-dim)]">Sarvam API</span>
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-[var(--text-muted)]">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                online === true
                  ? "bg-[var(--primary)]"
                  : online === false
                    ? "bg-[var(--danger)]"
                    : "bg-[var(--text-dim)]"
              }`}
            />
            {online === true ? "Connected" : online === false ? "Offline" : "Checking"}
          </span>
        </div>
        <div className="flex items-start gap-2 rounded-md bg-[var(--surface-2)] p-2.5 text-[11px] leading-relaxed text-[var(--text-dim)]">
          <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--primary)]" strokeWidth={1.6} />
          <span>Account-isolated. Not legal advice.</span>
        </div>
      </div>
    </aside>
  );
}
