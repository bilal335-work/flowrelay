"use client";

import {
  KeyboardEvent,
  MouseEvent,
  PointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";

interface HoldToConfirmButtonProps {
  label: string;
  armedLabel: string;
  onConfirm: () => void | Promise<void>;
  className?: string;
  ariaLabel?: string;
}

const HOLD_DURATION_MS = 900;
const DRAIN_DURATION_MS = 200;
const ARM_TIMEOUT_MS = 3000;

export function HoldToConfirmButton({
  label,
  armedLabel,
  onConfirm,
  className = "",
  ariaLabel,
}: HoldToConfirmButtonProps) {
  const [holding, setHolding] = useState(false);
  const [armed, setArmed] = useState(false);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const armTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressClickRef = useRef(false);

  function clearHoldTimer() {
    if (holdTimerRef.current !== null) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }

  function clearArmTimer() {
    if (armTimerRef.current !== null) {
      clearTimeout(armTimerRef.current);
      armTimerRef.current = null;
    }
  }

  function disarm() {
    clearArmTimer();
    setArmed(false);
  }

  useEffect(() => {
    return () => {
      clearHoldTimer();
      clearArmTimer();
    };
  }, []);

  function handlePointerDown(e: PointerEvent<HTMLButtonElement>) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    suppressClickRef.current = false;
    disarm();
    clearHoldTimer();
    setHolding(true);

    holdTimerRef.current = setTimeout(() => {
      holdTimerRef.current = null;
      suppressClickRef.current = true;
      setHolding(false);
      void onConfirm();
    }, HOLD_DURATION_MS);
  }

  function cancelHold() {
    if (holdTimerRef.current !== null) {
      clearHoldTimer();
    }
    setHolding(false);
  }

  function handleClick(e: MouseEvent<HTMLButtonElement>) {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      e.preventDefault();
      return;
    }

    // detail === 0 indicates keyboard or assistive activation; pointer clicks require holding.
    if (e.detail !== 0) {
      return;
    }

    if (!armed) {
      clearArmTimer();
      setArmed(true);
      armTimerRef.current = setTimeout(() => {
        armTimerRef.current = null;
        setArmed(false);
      }, ARM_TIMEOUT_MS);
      return;
    }

    disarm();
    void onConfirm();
  }

  function handleKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key === "Escape" && armed) {
      e.preventDefault();
      disarm();
    }
  }

  const baseAria = ariaLabel ?? label;
  const fullAriaLabel = armed
    ? armedLabel
    : baseAria.toLowerCase().includes("hold to confirm")
      ? baseAria
      : `${baseAria}, hold to confirm`;

  return (
    <button
      type="button"
      aria-label={fullAriaLabel}
      onPointerDown={handlePointerDown}
      onPointerUp={cancelHold}
      onPointerCancel={cancelHold}
      onPointerLeave={cancelHold}
      onContextMenu={(e) => e.preventDefault()}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      onBlur={() => {
        cancelHold();
        disarm();
      }}
      className={`relative overflow-hidden select-none touch-none inline-flex items-center justify-center whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--status-failed)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)] ${
        armed ? "bg-[var(--status-failed-bg)] border-[var(--status-failed)]" : ""
      } ${className}`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[var(--status-failed)]/30 origin-left"
        style={{
          transform: holding ? "scaleX(1)" : "scaleX(0)",
          transition: holding
            ? `transform ${HOLD_DURATION_MS}ms linear`
            : `transform ${DRAIN_DURATION_MS}ms ease-out`,
        }}
      />
      <span className="relative z-10">{armed ? armedLabel : label}</span>
    </button>
  );
}
