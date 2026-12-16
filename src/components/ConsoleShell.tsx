"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ReactNode, useState } from "react";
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
  { href: "/", label: "Dashboard" },
  { href: "/events", label: "Inspector" },
  { href: "/dead-letters", label: "Dead Letters" },
  { href: "/endpoints", label: "Endpoints" },
  { href: "/test-sender", label: "Test Sender" },
];

function getPageContext(pathname: string): string {
  if (pathname === "/") return "Dashboard";
  if (pathname.startsWith("/events")) return "Event Inspector";
  if (pathname.startsWith("/dead-letters")) return "Dead Letters";
  if (pathname === "/endpoints") return "Endpoints";
  if (pathname.startsWith("/endpoints/")) return "Endpoint Settings";
  if (pathname.startsWith("/test-sender")) return "Test Sender";
  return "Console";
}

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

  async function handleLogout() {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  const pageContext = getPageContext(pathname);

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <a href="#main" className="fr-skip-link">Skip to content</a>
      {/* Desktop 216px left rail */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[216px] lg:shrink-0 bg-[var(--bg-rail)] border-r border-[var(--border-hairline)] lg:sticky lg:top-0 lg:h-screen justify-between">
        <div className="flex flex-col min-h-0">
          <div className="h-12 px-4 flex items-center border-b border-[var(--border-hairline)]">
            <Link
              href="/"
              className="flex items-center gap-2.5 font-semibold text-[15px] tracking-tight text-[var(--text-primary)]"
            >
              <Logo size={18} />
              <span>FlowRelay</span>
            </Link>
          </div>

          <nav aria-label="Primary console navigation" className="relative py-3 px-2">
            {/* Vertical signal trace rail behind tick markers */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-[18px] top-5 bottom-5 w-px bg-[var(--border-hairline)]"
            />
            <ul className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const isActive =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={isActive ? "page" : undefined}
                      className={`relative flex items-center justify-between gap-2 pl-3 pr-2.5 py-2 text-[13px] rounded-[var(--radius-control)] transition-colors ${
                        isActive
                          ? "bg-[var(--bg-raised)] text-[var(--text-primary)] font-semibold"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] font-normal"
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          aria-hidden="true"
                          className={`relative z-10 w-1.5 h-1.5 rounded-[1px] shrink-0 ${
                            isActive
                              ? "bg-[var(--accent)]"
                              : "bg-[var(--border-strong)]"
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.href === "/dead-letters" && deadLetterCount > 0 && (
                        <span
                          aria-label={`${deadLetterCount} dead letters`}
                          className="font-mono text-[11px] font-semibold tabular-nums text-[var(--status-failed)] shrink-0"
                        >
                          {deadLetterCount}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>

        {/* Rail foot: workspace, demo/role, email, sign out */}
        <div className="border-t border-[var(--border-hairline)] p-4 space-y-3">
          <div className="space-y-1.5 min-w-0">
            <div
              className="text-[12px] font-semibold leading-snug text-[var(--text-primary)]"
              title={workspaceName}
            >
              {workspaceName}
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {isDemo ? (
                <span className="px-1.5 py-0.5 text-[11px] font-medium bg-[var(--status-retrying-bg)] text-[var(--status-retrying)] border border-[var(--status-retrying-border)] rounded-[var(--radius-chip)]">
                  Fictional demo
                </span>
              ) : null}
              <span className="px-1.5 py-0.5 text-[11px] font-mono bg-[var(--bg-inset)] text-[var(--text-secondary)] border border-[var(--border-hairline)] rounded-[var(--radius-chip)]">
                {role}
              </span>
            </div>
            <div
              className="text-[11px] font-mono text-[var(--text-muted)] truncate"
              title={userEmail}
            >
              {userEmail}
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            disabled={signingOut}
            className="w-full px-3 py-1.5 text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-[var(--bg-surface)] hover:bg-[var(--bg-raised)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] rounded-[var(--radius-control)] cursor-pointer disabled:opacity-50 text-left"
          >
            {signingOut ? "Signing out..." : "Sign out"}
          </button>
        </div>
      </aside>

      {/* Mobile top bar + horizontally scrollable nav */}
      <header className="lg:hidden bg-[var(--bg-rail)] border-b border-[var(--border-hairline)] sticky top-0 z-20">
        <div className="px-4 h-12 flex items-center justify-between gap-3">
          <Link
            href="/"
            className="flex items-center gap-2 font-semibold text-[15px] tracking-tight text-[var(--text-primary)] shrink-0"
          >
            <Logo size={18} />
            <span>FlowRelay</span>
          </Link>
          <div className="flex items-center gap-2 min-w-0">
            {isDemo && (
              <span className="hidden sm:inline-flex px-1.5 py-0.5 text-[11px] font-medium bg-[var(--status-retrying-bg)] text-[var(--status-retrying)] border border-[var(--status-retrying-border)] rounded-[var(--radius-chip)] shrink-0">
                Fictional demo
              </span>
            )}
            <button
              type="button"
              onClick={handleLogout}
              disabled={signingOut}
              className="px-2.5 py-1 text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-control)] cursor-pointer disabled:opacity-50 shrink-0"
            >
              {signingOut ? "Signing out..." : "Sign out"}
            </button>
          </div>
        </div>
        <nav
          aria-label="Mobile console navigation"
          className="border-t border-[var(--border-hairline)] px-3 flex items-center gap-3 overflow-x-auto"
        >
          {NAV_ITEMS.map((item) => {
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`py-2.5 inline-flex items-center gap-1.5 text-[12px] border-b-2 whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? "border-[var(--accent)] text-[var(--text-primary)] font-semibold"
                    : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <span>{item.label}</span>
                {item.href === "/dead-letters" && deadLetterCount > 0 && (
                  <span className="font-mono text-[11px] font-semibold tabular-nums text-[var(--status-failed)]">
                    {deadLetterCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </header>

      {/* Main content column: left-aligned max 1240px */}
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
          <div className="max-w-[1240px] w-full px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-[12px]">
              <span className="text-[var(--text-muted)]">Console</span>
              <span className="text-[var(--border-strong)]">/</span>
              <span className="font-semibold text-[var(--text-primary)]">
                {pageContext}
              </span>
            </div>

            {allowLocalDestinations && (
              <div className="bg-[var(--bg-inset)] border border-[var(--border-hairline)] rounded-[var(--radius-control)] px-2.5 py-1 text-[11px] text-[var(--text-muted)] flex flex-wrap items-center gap-2">
                <span>
                  Local dev mode: loopback receivers allowed; private LAN and metadata IPs stay blocked.
                </span>
                {isDemo && (
                  <span className="font-mono text-[var(--text-secondary)]">
                    Northfield Millwork (fictional)
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        <main id="main" className="flex-1 max-w-[1240px] w-full px-4 sm:px-6 lg:px-8 py-6">
          {children}
        </main>
      </div>
    </div>
  );
}
