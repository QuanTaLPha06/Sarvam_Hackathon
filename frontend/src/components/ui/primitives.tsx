import type { ButtonHTMLAttributes, ReactNode } from "react";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
type ButtonSize = "sm" | "md";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: ReactNode;
}

export function Button({
  variant = "secondary",
  size = "md",
  className = "",
  children,
  ...props
}: ButtonProps) {
  const base =
    "inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap";

  const sizes: Record<ButtonSize, string> = {
    sm: "h-8 px-2.5 text-xs",
    md: "h-9 px-3.5 text-[13px]",
  };

  const variants: Record<ButtonVariant, string> = {
    primary:
      "bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] border border-transparent shadow-[var(--shadow-subtle)]",
    secondary:
      "bg-[var(--surface)] text-[var(--text)] border border-[var(--border-strong)] hover:bg-[var(--surface-2)]",
    ghost:
      "bg-transparent text-[var(--text-muted)] border border-transparent hover:bg-[var(--surface-2)] hover:text-[var(--text)]",
    danger:
      "bg-[var(--surface)] text-[var(--danger-text)] border border-[var(--border-strong)] hover:bg-[var(--danger-soft)] hover:border-[var(--danger)]/40",
  };

  return (
    <button className={`${base} ${sizes[size]} ${variants[variant]} ${className}`} {...props}>
      {children}
    </button>
  );
}

export function SeverityIndicator({
  severity,
  label,
}: {
  severity: "high" | "medium" | "low" | "verified" | "minimal";
  label?: string;
}) {
  const styles: Record<string, { dot: string; text: string; defaultLabel: string }> = {
    high: { dot: "bg-[var(--danger)]", text: "text-[var(--danger-text)]", defaultLabel: "High" },
    medium: { dot: "bg-[var(--warning)]", text: "text-[var(--warning-text)]", defaultLabel: "Medium" },
    low: { dot: "bg-[var(--primary)]", text: "text-[var(--primary)]", defaultLabel: "Low" },
    verified: { dot: "bg-[var(--primary)]", text: "text-[var(--primary)]", defaultLabel: "Verified" },
    minimal: { dot: "bg-[var(--primary)]", text: "text-[var(--primary)]", defaultLabel: "Minimal" },
  };
  const s = styles[severity] ?? styles.medium;
  return (
    <span className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${s.text}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {label ?? s.defaultLabel}
    </span>
  );
}

export function SectionLabel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <h3
      className={`text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-dim)] ${className}`}
    >
      {children}
    </h3>
  );
}

export function PaperlessMark({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="4"
        y="3"
        width="16"
        height="18"
        rx="2"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <line x1="8" y1="8.5" x2="16" y2="8.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="8" y1="12.5" x2="13.5" y2="12.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="15.5" cy="15.5" r="1.5" fill="var(--primary)" />
    </svg>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-[var(--border-strong)] bg-[var(--surface)] px-6 py-10 text-center">
      <p className="text-sm font-medium text-[var(--text)]">{title}</p>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-[var(--text-dim)]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
