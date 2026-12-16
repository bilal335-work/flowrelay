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
    label: "RECEIVE",
    summary: "POST /api/ingest/:slug, raw body and headers stored",
    detail: "SQLITE LOG",
    offsetY: -40,
    offsetX: -10,
    rotateX: 1.5,
  },
  {
    step: "02",
    label: "VERIFY",
    summary: "HMAC signature checked, unsigned rejected with 401",
    detail: "X-FLOWRELAY-SIGNATURE",
    offsetY: -20,
    offsetX: 10,
    rotateX: 0.75,
  },
  {
    step: "03",
    label: "ROUTE",
    summary: "Filter rules and field mapping per destination",
    detail: "RULE ENGINE",
    offsetY: 0,
    offsetX: -6,
    rotateX: 0,
  },
  {
    step: "04",
    label: "RETRY",
    summary: "Exponential backoff with idempotency keys, SSRF guard on every attempt",
    detail: "WORKER QUEUE",
    offsetY: 20,
    offsetX: 10,
    rotateX: -0.75,
  },
  {
    step: "05",
    label: "DEAD LETTER",
    summary: "Parked after max attempts, replay when the receiver recovers",
    detail: "MANUAL REPLAY",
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
      className="border-t border-[#262b26] pt-8 pb-4"
    >
      <div>
        <div className="space-y-1.5">
          <h2
            id="pipeline-exploded-heading"
            className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#b7e04a]"
          >
            HOW A DELIVERY MOVES
          </h2>
          <p className="text-sm text-[#a7ada3] leading-relaxed max-w-[65ch]">
            Every inbound request passes through five discrete stages in SQLite before and during outbound dispatch.
          </p>
        </div>

        <div
          ref={stackRef}
          style={animated ? ({ perspective: "900px" } as CSSProperties) : undefined}
          className="relative mt-2 py-10 mx-2.5"
        >
          {/* Vertical connector rail and tick marks behind the stacked layers */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-5 top-2 bottom-2 w-px bg-[#262b26]"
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
                  className="relative bg-[#111411] border border-[#262b26] rounded-[4px] px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      aria-hidden="true"
                      className="w-2 h-px bg-[#b7e04a] shrink-0"
                    />
                    <span className="text-xs font-mono font-semibold text-[#b7e04a] tabular-nums shrink-0">
                      {layer.step}
                    </span>
                    <span className="text-xs font-mono font-semibold uppercase tracking-wider text-[#e8eae4] shrink-0 w-28">
                      {layer.label}
                    </span>
                    <span className="text-xs text-[#a7ada3]">
                      {layer.summary}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#7c8378] border border-[#262b26] bg-[#151815] px-2 py-0.5 rounded-[3px] shrink-0">
                    {layer.detail}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </section>
  );
}
