"use client";

import Link from "next/link";
import { ShieldCheck } from "lucide-react";

export function BrandHeader({ rightSlot }: { rightSlot?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg)]/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1600px] items-center justify-between px-4 sm:px-6">
        <Link href="/" className="group flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md border border-[var(--amber)]/40 bg-[var(--amber-soft)] text-[var(--amber)] transition group-hover:border-[var(--amber)]">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div className="leading-none">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold tracking-[0.14em] text-[var(--text)]">
                PAPERLESS
              </span>
              <span className="hidden rounded border border-[var(--border-strong)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)] sm:inline">
                SARVAM AI
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-[var(--text-dim)]">
              Understand Before You Sign
            </p>
          </div>
        </Link>
        <div className="flex items-center gap-2">{rightSlot}</div>
      </div>
    </header>
  );
}
