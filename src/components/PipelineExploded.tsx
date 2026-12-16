"use client";

import { CSSProperties, useEffect, useRef, useSyncExternalStore } from "react";

interface PipelineLayer {
  step: string;
  label: string;
  summary: string;
  detail: string;
  offsetY: number;
  offsetX: number;
  rotateX: number;
}

const LAYERS: PipelineLayer[] = [
  {
    step: "01",
    label: "Receive",
    summary: "Raw body and headers persisted on ingest",
    detail: "POST /api/ingest/:slug",
    offsetY: -40,
    offsetX: -10,
    rotateX: 1.5,
  },
  {
    step: "02",
    label: "Verify",
    summary: "HMAC-SHA256 checked, invalid rejected with 401",
    detail: "X-FlowRelay-Signature",
    offsetY: -20,
    offsetX: 10,
    rotateX: 0.75,
  },
  {
    step: "03",
    label: "Route",
    summary: "Filter rules and field mapping evaluated per destination",
    detail: "Filter + Map",
    offsetY: 0,
    offsetX: -6,
    rotateX: 0,
  },
  {
    step: "04",
    label: "Retry",
    summary: "Exponential backoff with idempotency keys and SSRF checks",
    detail: "2s / 4s / 8s",
    offsetY: 20,
    offsetX: 10,
    rotateX: -0.75,
  },
  {
    step: "05",
    label: "Dead letter",
    summary: "Exhausted deliveries parked for manual replay after recovery",
    detail: "POST /replay",
    offsetY: 40,
    offsetX: -10,
    rotateX: -1.5,
  },
];

function subscribeViewportAndMotion(onStoreChange: () => void): () => void {
  const desktopQuery = window.matchMedia("(min-width: 1024px)");
  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  desktopQuery.addEventListener("change", onStoreChange);
  motionQuery.addEventListener("change", onStoreChange);
  return () => {
    desktopQuery.removeEventListener("change", onStoreChange);
    motionQuery.removeEventListener("change", onStoreChange);
  };
}

function getClientAnimatedSnapshot(): boolean {
  return (
    window.matchMedia("(min-width: 1024px)").matches &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function getServerAnimatedSnapshot(): boolean {
  return false;
}

export function PipelineExploded() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const stackRef = useRef<HTMLDivElement | null>(null);
  const animated = useSyncExternalStore(
    subscribeViewportAndMotion,
    getClientAnimatedSnapshot,
    getServerAnimatedSnapshot
  );

  useEffect(() => {
    const stackEl = stackRef.current;
    if (!animated) {
      if (stackEl) {
        stackEl.style.setProperty("--explode-spread", "0");
      }
      return;
    }

    let rafId: number | null = null;

    function updateSpread() {
      rafId = null;
      const currentSection = sectionRef.current;
      const currentStack = stackRef.current;
      if (!currentSection || !currentStack) return;

      const rect = currentSection.getBoundingClientRect();
      const vh = window.innerHeight || 1;
      // Progress as the section crosses the viewport, no tall wrapper, so
      // enabling the effect after hydration shifts nothing.
      const span = vh * 0.7 + rect.height;
      const raw = span > 0 ? (vh * 0.85 - rect.top) / span : 0;
      const progress = Math.min(1, Math.max(0, raw));
      const spread = Math.sin(progress * Math.PI);

      currentStack.style.setProperty("--explode-spread", spread.toFixed(4));
    }

    function scheduleUpdate() {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(updateSpread);
    }

    updateSpread();
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate, { passive: true });

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
    };
  }, [animated]);

  return (
    <section
      ref={sectionRef}
      aria-labelledby="pipeline-exploded-heading"
      className="border-t border-[var(--border-hairline)] pt-8 pb-4"
    >
      <div className="space-y-2">
        <h2
          id="pipeline-exploded-heading"
          className="text-[12px] font-semibold text-[var(--text-primary)] flex items-center gap-2"
        >
          <span aria-hidden="true" className="w-2 h-0.5 bg-[var(--accent)] inline-block" />
          <span>How a delivery moves</span>
        </h2>
        <p className="text-[14px] text-[var(--text-secondary)] leading-relaxed max-w-[62ch]">
          Every inbound request passes through five discrete stages in SQLite before and during outbound dispatch.
        </p>
      </div>

      <div
        ref={stackRef}
        style={animated ? ({ perspective: "900px" } as CSSProperties) : undefined}
        className="relative mt-4 py-8 mx-2"
      >
        {/* Vertical connector rail behind the stacked layers */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-5 top-2 bottom-2 w-px bg-[var(--border-hairline)]"
        />

        <ol className="relative space-y-2">
          {LAYERS.map((layer) => {
            const layerStyle: CSSProperties | undefined = animated
              ? {
                  transform: `translate3d(calc(var(--explode-spread, 0) * ${layer.offsetX}px), calc(var(--explode-spread, 0) * ${layer.offsetY}px), 0) rotateX(calc(var(--explode-spread, 0) * ${layer.rotateX}deg))`,
                  willChange: "transform",
                }
              : undefined;

            return (
              <li
                key={layer.step}
                style={layerStyle}
                className="relative bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-panel)] px-4 py-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    aria-hidden="true"
                    className="w-2 h-px bg-[var(--accent)] shrink-0"
                  />
                  <span className="text-[12px] font-mono font-semibold text-[var(--accent)] tabular-nums shrink-0">
                    {layer.step}
                  </span>
                  <span className="text-[13px] font-semibold text-[var(--text-primary)] shrink-0 w-24">
                    {layer.label}
                  </span>
                  <span className="text-[13px] text-[var(--text-secondary)]">
                    {layer.summary}
                  </span>
                </div>
                <span className="text-[11px] font-mono text-[var(--text-muted)] border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2 py-0.5 rounded-[var(--radius-chip)] shrink-0">
                  {layer.detail}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
