"use client";

import { MouseEventHandler, ReactNode } from "react";

interface ProgressButtonProps {
  busy: boolean;
  busyLabel: string;
  children: ReactNode;
  className?: string;
  type?: "button" | "submit" | "reset";
  disabled?: boolean;
  onClick?: MouseEventHandler<HTMLButtonElement>;
}

export function ProgressButton({
  busy,
  busyLabel,
  children,
  className = "",
  type = "button",
  disabled = false,
  onClick,
}: ProgressButtonProps) {
  const isDisabled = busy || disabled;

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={busy}
      onClick={onClick}
      className={`relative overflow-hidden inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)] ${
        busy
          ? "fr-progress-busy cursor-progress"
          : isDisabled
            ? "opacity-50 cursor-not-allowed"
            : "cursor-pointer"
      } ${className}`}
    >
      {busy && (
        <span
          aria-hidden="true"
          className="fr-progress-track pointer-events-none absolute inset-0"
        >
          <span className="fr-progress-sweep block h-full w-2/5" />
        </span>
      )}
      <span className="relative z-10 whitespace-nowrap">
        {busy ? busyLabel : children}
      </span>
    </button>
  );
}
