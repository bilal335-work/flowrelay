"use client";

import Lenis from "lenis";
import "lenis/dist/lenis.css";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ReactNode, useEffect, useRef, useState } from "react";
import { Logo } from "./Logo";

interface ConsoleShellProps {
  workspaceName: string;
  isDemo: boolean;
  userEmail: string;
  role: string;
  deadLetterCount?: number;
  allowLocalDestinations?: boolean;
  children: ReactNode;
}

const NAV_ITEMS = [
  { href: "/dashboard", label: "Overview" },
  { href: "/events", label: "Inspector" },
  { href: "/dead-letters", label: "Dead letters" },
  { href: "/endpoints", label: "Endpoints" },
  { href: "/test-sender", label: "Test sender" },
];

export function ConsoleShell({
  workspaceName,
  isDemo,
  userEmail,
  role,
  deadLetterCount = 0,
  allowLocalDestinations = true,
  children,
}: ConsoleShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [pendingNav, setPendingNav] = useState<{ from: string; to: string } | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const lenisRef = useRef<Lenis | null>(null);

  const pendingHref = pendingNav && pendingNav.from === pathname ? pendingNav.to : null;

  // Fast, silky Lenis smooth scrolling across all console pages
  useEffect(() => {
    const lenis = new Lenis({
      lerp: 0.16,
      smoothWheel: true,
      wheelMultiplier: 1.45,
      touchMultiplier: 1.8,
      syncTouch: false,
      autoRaf: true,
      respectReducedMotion: false,
    });
    lenisRef.current = lenis;
    return () => {
      lenisRef.current = null;
      lenis.destroy();
    };
  }, []);

  // Warm-prefetch all primary console tabs so switching feels instantaneous
  useEffect(() => {
    for (const item of NAV_ITEMS) {
      router.prefetch(item.href);
    }
  }, [router]);

  // Reset scroll cleanly on route arrival
  useEffect(() => {
    if (lenisRef.current) {
      lenisRef.current.scrollTo(0, { immediate: true });
    } else {
      window.scrollTo(0, 0);
    }
  }, [pathname]);

  // Close profile menu on outside click & handle Cmd/Ctrl+K quick jump
  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        setSearchOpen(false);
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus();
  }, [searchOpen]);

  async function handleLogout() {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  const initials = (userEmail || "FR")
    .split("@")[0]
    .split(/[._-]/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "FR";

  const quickLinks = [
    { label: "Overview Dashboard", desc: "Pipeline funnel, delivery rate, and recent events", href: "/dashboard" },
    { label: "Event Inspector", desc: "Inspect raw JSON payloads, headers, and attempts", href: "/events" },
    { label: "Dead Letter Queue", desc: "Replay failed deliveries that exhausted retries", href: "/dead-letters" },
    { label: "Inbound Endpoints", desc: "Manage ingest slugs, signing secrets, and routing rules", href: "/endpoints" },
    { label: "Test Sender", desc: "Fire signed, tampered, or deduplicated test webhooks", href: "/test-sender" },
    { label: "Landing Page", desc: "Return to the public FlowRelay showcase", href: "/" },
  ].filter(
    (item) =>
      !searchQuery.trim() ||
      item.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.desc.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      <a href="#main" className="fr-skip-link">Skip to content</a>

      {/* Zentra-style Top Horizontal Navigation Bar (full width, no width lock) */}
      <header className="sticky top-0 z-30 bg-[var(--bg-canvas)]/92 backdrop-blur-md border-b border-[var(--border-hairline)]/80">
        <div className="w-full px-5 sm:px-8 lg:px-10 h-[68px] flex items-center justify-between gap-4">
          {/* Left: Brand mark */}
          <Link
            href="/dashboard"
            className="flex items-center gap-2.5 font-semibold text-[16.5px] tracking-[-0.03em] text-[var(--text-primary)] shrink-0"
          >
            <Logo size={30} className="shadow-[0_4px_12px_-3px_rgba(37,99,235,0.45)] rounded-[9px]" />
            <span>FlowRelay</span>
          </Link>

          {/* Center: Horizontal pill nav (desktop) */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-1"
          >
            {NAV_ITEMS.map((item) => {
              const effectivePath = pendingHref ?? pathname;
              const isActive =
                item.href === "/dashboard"
                  ? effectivePath === "/dashboard"
                  : effectivePath === item.href || effectivePath.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={true}
                  onClick={() => {
                    if (item.href !== pathname) setPendingNav({ from: pathname, to: item.href });
                  }}
                  aria-current={isActive ? "page" : undefined}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[13.5px] transition-colors duration-75 whitespace-nowrap ${
                    isActive
                      ? "bg-[#141518] text-white font-medium shadow-[0_2px_8px_rgba(20,21,24,0.18)]"
                      : "text-[#4b5160] hover:text-[#111318] hover:bg-white/80 font-normal"
                  }`}
                >
                  <span>{item.label}</span>
                  {item.href === "/dead-letters" && deadLetterCount > 0 && (
                    <span
                      aria-label={`${deadLetterCount} dead letters`}
                      className={`px-1.5 py-0.5 rounded-full text-[10.5px] font-semibold tabular-nums leading-none ${
                        isActive
                          ? "bg-[#e11d48] text-white"
                          : "bg-[#fff1f2] text-[#e11d48] border border-[#fecdd3]"
                      }`}
                    >
                      {deadLetterCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Right: Circular Zentra utility buttons + Workspace avatar */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Quick jump (Cmd+K)"
              title="Quick jump (Cmd+K)"
              className="w-10 h-10 rounded-full bg-white border border-[var(--border-hairline)] hover:border-[var(--border-strong)] shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex items-center justify-center text-[#3f4554] hover:text-[#111318] cursor-pointer"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
            </button>

            <Link
              href="/dead-letters"
              aria-label={deadLetterCount > 0 ? `${deadLetterCount} dead letters need review` : "Dead letters"}
              title={deadLetterCount > 0 ? `${deadLetterCount} dead letters` : "Dead letters"}
              className="relative w-10 h-10 rounded-full bg-white border border-[var(--border-hairline)] hover:border-[var(--border-strong)] shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex items-center justify-center text-[#3f4554] hover:text-[#111318]"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
              {deadLetterCount > 0 && (
                <span className="absolute top-2 right-2.5 w-2 h-2 rounded-full bg-[#ef4444] ring-2 ring-white" />
              )}
            </Link>

            {/* Profile / Workspace popover trigger with subtle iridescent ring */}
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                aria-expanded={menuOpen}
                aria-label="Workspace menu"
                className="p-[2px] rounded-full cursor-pointer shadow-[0_1px_4px_rgba(15,23,42,0.08)]"
                style={{
                  background: "linear-gradient(135deg, #2563eb 0%, #f97316 55%, #ec4899 100%)",
                }}
              >
                <span className="w-9 h-9 rounded-full bg-white flex items-center justify-center text-[12px] font-semibold text-[#111318] tracking-tight">
                  {initials}
                </span>
              </button>

              {menuOpen && (
                <div className="fr-handoff-in absolute right-0 mt-2 w-[268px] rounded-[20px] bg-white border border-[var(--border-hairline)] shadow-[0_18px_40px_-12px_rgba(15,23,42,0.16)] p-4 space-y-3 z-50">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13.5px] font-semibold text-[var(--text-primary)] truncate">
                        {workspaceName}
                      </span>
                      {isDemo && (
                        <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-[#eff6ff] text-[#2563eb] shrink-0">
                          Demo
                        </span>
                      )}
                    </div>
                    <div className="text-[12px] text-[var(--text-muted)] truncate">
                      {userEmail}
                    </div>
                    <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                      Role: {role.charAt(0) + role.slice(1).toLowerCase()}
                      {allowLocalDestinations ? " · Local dev mode" : ""}
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-[var(--border-hairline)] flex flex-col gap-1">
                    <Link
                      href="/"
                      onClick={() => setMenuOpen(false)}
                      className="px-3 py-2 rounded-[10px] text-[13px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-raised)] transition-colors"
                    >
                      View public landing page
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      disabled={signingOut}
                      className="w-full text-left px-3 py-2 rounded-[10px] text-[13px] font-medium text-[#e11d48] hover:bg-[#fff1f2] cursor-pointer disabled:opacity-50"
                    >
                      {signingOut ? "Signing out..." : "Sign out"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Mobile scrollable pill nav */}
        <nav
          aria-label="Mobile navigation"
          className="md:hidden border-t border-[var(--border-hairline)] px-4 py-2 flex items-center gap-1.5 overflow-x-auto bg-white/80"
        >
          {NAV_ITEMS.map((item) => {
            const effectivePath = pendingHref ?? pathname;
            const isActive =
              item.href === "/dashboard"
                ? effectivePath === "/dashboard"
                : effectivePath === item.href || effectivePath.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                onClick={() => {
                  if (item.href !== pathname) setPendingNav({ from: pathname, to: item.href });
                }}
                aria-current={isActive ? "page" : undefined}
                className={`px-3.5 py-1.5 rounded-full inline-flex items-center gap-1.5 text-[12.5px] whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? "bg-[#141518] text-white font-medium"
                    : "text-[#4b5160] hover:text-[#111318]"
                }`}
              >
                <span>{item.label}</span>
                {item.href === "/dead-letters" && deadLetterCount > 0 && (
                  <span className="text-[11px] font-semibold tabular-nums text-[#e11d48]">
                    {deadLetterCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </header>

      {/* Main Content Container (full width with instant smooth dissolve transition) */}
      <main id="main" className="flex-1 w-full px-5 sm:px-8 lg:px-10 py-7">
        <div
          key={pathname}
          className={`fr-page-dissolve transition-opacity duration-150 ease-out ${
            pendingHref && pendingHref !== pathname ? "opacity-35" : "opacity-100"
          }`}
        >
          {children}
        </div>
      </main>

      {/* Quick Jump Modal (Cmd/Ctrl+K) */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0f172a]/25 backdrop-blur-[3px] flex items-start justify-center pt-[14vh] px-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSearchOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-label="Quick jump"
            className="fr-handoff-in w-full max-w-[540px] rounded-[22px] bg-white border border-[var(--border-hairline)] shadow-[0_24px_60px_-16px_rgba(15,23,42,0.22)] overflow-hidden"
          >
            <div className="px-4 py-3.5 border-b border-[var(--border-hairline)] flex items-center gap-3">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#8b92a1" strokeWidth="2">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Jump to Overview, Inspector, Dead letters, Endpoints..."
                className="fr-search-input flex-1 bg-transparent border-0 outline-none text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
              <kbd className="px-2 py-0.5 rounded-md bg-[var(--bg-raised)] text-[11px] font-mono text-[var(--text-muted)]">
                ESC
              </kbd>
            </div>
            <div className="p-2 max-h-[340px] overflow-y-auto divide-y divide-[var(--border-hairline)]/60">
              {quickLinks.length === 0 ? (
                <div className="p-4 text-[13px] text-[var(--text-muted)] text-center">
                  No matching views.
                </div>
              ) : (
                quickLinks.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => {
                      setSearchOpen(false);
                      setSearchQuery("");
                    }}
                    className="flex items-center justify-between gap-3 px-3.5 py-3 rounded-[12px] hover:bg-[var(--bg-raised)] transition-colors"
                  >
                    <div>
                      <div className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                        {item.label}
                      </div>
                      <div className="text-[12px] text-[var(--text-muted)]">{item.desc}</div>
                    </div>
                    <span className="text-[12px] text-[var(--text-muted)]">→</span>
                  </Link>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
