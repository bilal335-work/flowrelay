"use client";

import { useEffect, useRef } from "react";

/**
 * Fires a callback when an element enters/leaves the viewport or when tab visibility changes.
 * Triggers ZERO React state updates / re-renders during scroll!
 */
export function useVisibilityCallback(ref, onChange, rootMargin = "60px 0px") {
  const cbRef = useRef(onChange);
  useEffect(() => {
    cbRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      cbRef.current(true);
      return;
    }

    let visible = false;
    let lastEmitted = null;

    const emit = () => {
      const next = visible && !document.hidden;
      if (next !== lastEmitted) {
        lastEmitted = next;
        cbRef.current(next);
      }
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        emit();
      },
      { rootMargin }
    );
    observer.observe(el);
    document.addEventListener("visibilitychange", emit);

    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", emit);
    };
  }, [ref, rootMargin]);
}

/**
 * Plays a decorative looping <video> ONLY while visible in the viewport,
 * with zero React re-renders and a short settle delay so rapid scrolling
 * past below-the-fold videos never triggers video decode stalls.
 */
export function useViewportVideo(videoRef, { immediate = false, delayMs = 140 } = {}) {
  useEffect(() => {
    const v = videoRef.current;
    if (!v || typeof IntersectionObserver === "undefined") return;

    let visible = false;
    let playTimer = null;

    const sync = () => {
      clearTimeout(playTimer);
      playTimer = null;
      const shouldPlay = visible && !document.hidden;
      if (shouldPlay) {
        if (immediate) {
          v.play().catch(() => {});
        } else {
          playTimer = setTimeout(() => {
            if (visible && !document.hidden) {
              v.play().catch(() => {});
            }
          }, delayMs);
        }
      } else if (!v.paused) {
        v.pause();
      }
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        sync();
      },
      { rootMargin: "40px 0px" }
    );
    observer.observe(v);
    document.addEventListener("visibilitychange", sync);

    return () => {
      clearTimeout(playTimer);
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, [videoRef, immediate, delayMs]);
}

/**
 * Triggers FlowRelay's one-click demo workspace login and navigates to the destination route.
 */
export async function launchFlowRelayDemo(target = "/dashboard") {
  try {
    const res = await fetch("/api/auth/demo", { method: "POST" });
    if (res.ok) {
      window.location.href = target;
      return true;
    }
  } catch {
    // Fall back to /login
  }
  window.location.href = "/login";
  return false;
}
