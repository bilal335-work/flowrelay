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

  return (
    <div className="min-h-screen flex flex-col bg-[#0a0c0a] text-[#e8eae4]">
      <header className="bg-[#111411] border-b border-[#262b26]">
        <div className="max-w-[1380px] mx-auto px-4 h-11 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6 min-w-0">
            <Link
              href="/"
              className="flex items-center gap-2 font-semibold text-sm tracking-tight text-[#e8eae4] shrink-0"
            >
              <Logo size={18} />
              <span>FlowRelay</span>
            </Link>

            <nav className="hidden md:flex items-center gap-4 h-11">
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
                    className={`h-full inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider border-b-2 transition-colors whitespace-nowrap ${
                      isActive
                        ? "border-[#b7e04a] text-[#e8eae4] font-semibold"
                        : "border-transparent text-[#9aa294] hover:text-[#e8eae4]"
                    }`}
                  >
                    <span>{item.label}</span>
                    {item.href === "/dead-letters" && deadLetterCount > 0 && (
                      <span className="px-1 py-0 text-[10px] font-mono bg-[#2b1414] text-[#f87171] border border-[#5c2424] rounded-[2px]">
                        {deadLetterCount}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0 min-w-0">
            <div className="hidden lg:flex items-center gap-2 text-[11px] font-mono text-[#7c8378] border-r border-[#262b26] pr-3 min-w-0">
              <span className="truncate max-w-[190px] text-[#9aa294]">
                {workspaceName}
              </span>
              {isDemo ? (
                <span className="px-1.5 py-0.5 text-[10px] font-mono uppercase bg-[#2a2110] text-[#fbbf24] border border-[#57451a] rounded-[2px] shrink-0">
                  Fictional Demo
                </span>
              ) : (
                <span className="px-1.5 py-0.5 text-[10px] font-mono uppercase bg-[#151815] text-[#9aa294] border border-[#262b26] rounded-[2px] shrink-0">
                  {role}
                </span>
              )}
            </div>
            <span className="hidden sm:inline text-[11px] font-mono text-[#7c8378] truncate max-w-[200px]">
              {userEmail}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              disabled={signingOut}
              className="px-2.5 py-1 text-[11px] font-mono text-[#a7ada3] hover:text-[#e8eae4] border border-[#262b26] hover:border-[#3a403a] bg-[#151815] rounded-[3px] cursor-pointer disabled:opacity-50"
            >
              {signingOut ? "Signing out..." : "Sign out"}
            </button>
          </div>
        </div>

        <nav className="md:hidden border-t border-[#262b26] px-2 flex items-center gap-2.5 overflow-x-auto">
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
                className={`py-2 inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-normal border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? "border-[#b7e04a] text-[#e8eae4] font-semibold"
                    : "border-transparent text-[#9aa294] hover:text-[#e8eae4]"
                }`}
              >
                <span>{item.label}</span>
                {item.href === "/dead-letters" && deadLetterCount > 0 && (
                  <span className="px-1 py-0 text-[10px] font-mono bg-[#2b1414] text-[#f87171] border border-[#5c2424] rounded-[2px]">
                    {deadLetterCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {allowLocalDestinations && (
          <div className="bg-[#131613] border-t border-[#1d211d] px-4 py-1 text-[11px] font-mono text-[#7c8378]">
            <div className="max-w-[1380px] mx-auto flex flex-wrap items-center justify-between gap-2">
              <span>
                Local dev mode: loopback destinations are allowed for built-in simulated receivers. Private LAN and cloud metadata IPs stay blocked.
              </span>
              {isDemo && (
                <span className="text-[10px] text-[#7c8378]">
                  WORKSPACE: NORTHFIELD MILLWORK (FICTIONAL DATA)
                </span>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1 max-w-[1380px] w-full mx-auto px-4 py-5">{children}</main>
    </div>
  );
}
