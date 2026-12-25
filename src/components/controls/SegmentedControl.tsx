"use client";

import { KeyboardEvent, useCallback, useEffect, useLayoutEffect, useRef } from "react";

export interface SegmentedOption<T extends string = string> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string = string> {
  options: Array<SegmentedOption<T>>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  className?: string;
}

export function SegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  ariaLabel,
  className = "",
}: SegmentedControlProps<T>) {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const pillRef = useRef<HTMLSpanElement | null>(null);
  const activeIndex = Math.max(
    0,
    options.findIndex((opt) => opt.value === value)
  );
  const prevIndexRef = useRef<number>(activeIndex);

  const positionPill = useCallback(
    (animate: boolean, direction: "left" | "right" | "none") => {
      const pill = pillRef.current;
      const activeTab = tabRefs.current[activeIndex];
      if (!pill || !activeTab) return;

      const reduced =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

      let transition = "none";
      if (animate && !reduced && direction !== "none") {
        // Front edge leads while the trailing edge catches up with a short delay.
        transition =
          direction === "right"
            ? "width 180ms cubic-bezier(0.22, 1, 0.36, 1) 0ms, left 220ms cubic-bezier(0.22, 1, 0.36, 1) 50ms"
            : "left 180ms cubic-bezier(0.22, 1, 0.36, 1) 0ms, width 220ms cubic-bezier(0.22, 1, 0.36, 1) 50ms";
      }

      pill.style.transition = transition;
      pill.style.left = `${activeTab.offsetLeft}px`;
      pill.style.width = `${activeTab.offsetWidth}px`;
      pill.style.opacity = "1";
    },
    [activeIndex]
  );

  useLayoutEffect(() => {
    const prevIndex = prevIndexRef.current;
    prevIndexRef.current = activeIndex;

    if (prevIndex === activeIndex) {
      positionPill(false, "none");
      return;
    }

    const direction = activeIndex > prevIndex ? "right" : "left";
    positionPill(true, direction);
  }, [activeIndex, positionPill]);

  useEffect(() => {
    const handleResize = () => positionPill(false, "none");
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [positionPill]);

  function handleKeyDown(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (options.length === 0) return;

    let nextIndex: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      nextIndex = (index + 1) % options.length;
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      nextIndex = (index - 1 + options.length) % options.length;
    } else if (e.key === "Home") {
      nextIndex = 0;
    } else if (e.key === "End") {
      nextIndex = options.length - 1;
    }

    if (nextIndex === null) return;
    e.preventDefault();
    onChange(options[nextIndex].value);
    tabRefs.current[nextIndex]?.focus();
  }

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`relative inline-flex items-center p-0.5 bg-[var(--bg-inset)] border border-[var(--border-hairline)] rounded-[var(--radius-control)] ${className}`}
    >
      <span
        ref={pillRef}
        aria-hidden="true"
        className="pointer-events-none absolute top-0.5 bottom-0.5 rounded-[var(--radius-chip)] bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-xs opacity-0"
      />
      {options.map((opt, idx) => {
        const isSelected = idx === activeIndex;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              tabRefs.current[idx] = el;
            }}
            type="button"
            role="tab"
            aria-selected={isSelected}
            tabIndex={isSelected ? 0 : -1}
            onClick={() => onChange(opt.value)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={`relative z-10 px-2.5 py-1 text-[12px] font-medium rounded-[var(--radius-chip)] cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg-inset)] ${
              isSelected
                ? "text-[var(--text-primary)] font-semibold"
                : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
