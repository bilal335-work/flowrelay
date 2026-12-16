"use client";

import { ReactNode, useId, useLayoutEffect, useRef } from "react";

interface SwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: ReactNode;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
}

export function Switch({
  checked,
  onChange,
  label,
  ariaLabel,
  disabled = false,
  className = "",
}: SwitchProps) {
  const id = useId();
  const knobRef = useRef<HTMLSpanElement | null>(null);
  const prevCheckedRef = useRef<boolean>(checked);
  const animRef = useRef<Animation | null>(null);

  useLayoutEffect(() => {
    const prevChecked = prevCheckedRef.current;
    prevCheckedRef.current = checked;
    if (prevChecked === checked) return;

    const knob = knobRef.current;
    if (!knob || typeof knob.animate !== "function") return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    animRef.current?.cancel();
    // Stretch along travel axis so the leading edge advances before the tail lands round.
    knob.style.transformOrigin = checked ? "right center" : "left center";
    const startX = checked ? "0px" : "14px";
    const midX = "7px";
    const endX = checked ? "14px" : "0px";

    animRef.current = knob.animate(
      [
        { transform: `translateX(${startX}) scaleX(1)` },
        { transform: `translateX(${midX}) scaleX(1.45)`, offset: 0.45 },
        { transform: `translateX(${endX}) scaleX(1)` },
      ],
      {
        duration: 240,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      }
    );
  }, [checked]);

  return (
    <div
      className={`inline-flex items-center gap-2.5 ${
        disabled ? "opacity-50 cursor-not-allowed" : ""
      } ${className}`}
    >
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full border p-[2px] transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)] ${
          disabled ? "cursor-not-allowed" : "cursor-pointer"
        } ${
          checked
            ? "bg-[var(--bg-raised)] border-[var(--border-strong)]"
            : "bg-[var(--bg-inset)] border-[var(--border-strong)]"
        }`}
      >
        <span
          ref={knobRef}
          aria-hidden="true"
          className={`block h-3 w-3 rounded-full transition-colors duration-200 ${
            checked
              ? "bg-[var(--primary-bg)] translate-x-[14px]"
              : "bg-[var(--text-muted)] translate-x-0"
          }`}
        />
      </button>
      <label
        htmlFor={id}
        className={`select-none ${disabled ? "cursor-not-allowed" : "cursor-pointer"}`}
      >
        {label}
      </label>
    </div>
  );
}
