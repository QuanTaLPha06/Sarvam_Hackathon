"use client";

import Link from "next/link";
import { PaperlessMark } from "./ui/primitives";

export function BrandHeader({ rightSlot }: { rightSlot?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-[1680px] items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2 text-[var(--text)]">
          <PaperlessMark className="h-[18px] w-[18px] text-[var(--text)]" />
          <span className="text-[15px] font-semibold tracking-[-0.02em]">paperless</span>
          <span className="hidden h-3.5 w-px bg-[var(--border-strong)] sm:inline-block" />
          <span className="hidden text-[12px] text-[var(--text-dim)] sm:inline">
            Understand before you sign
          </span>
        </Link>
        <div className="flex items-center gap-2">{rightSlot}</div>
      </div>
    </header>
  );
}
