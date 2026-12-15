"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ReactNode, useState } from "react";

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
    <div className="min-h-screen flex flex-col bg-[#f4f4f1] text-[#16181d]">
      <header className="bg-[#ffffff] border-b border-[#dcdcd6]">
        <div className="max-w-[1380px] mx-auto px-4 h-12 flex items-center justify-between gap-4">
          <div className="flex items-center gap-5 min-w-0">
            <Link
              href="/"
              className="flex items-center gap-2 font-semibold text-sm tracking-tight text-[#16181d] shrink-0"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 20 20"
                fill="none"
                aria-hidden="true"
                className="text-[#0f766e]"
              >
                <rect
                  x="1.5"
                  y="1.5"
                  width="17"
                  height="17"
                  rx="2.5"
                  stroke="currentColor"
                  strokeWidth="1.6"
                />
                <path
                  d="M5 7H11.5M11.5 7L9.25 4.75M11.5 7L9.25 9.25"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M15 13H8.5M8.5 13L10.75 10.75M8.5 13L10.75 15.25"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span>FlowRelay</span>
            </Link>

            <div className="hidden md:flex items-center gap-2 border-l border-[#dcdcd6] pl-4 min-w-0">
              <span className="text-xs font-medium text-[#16181d] truncate max-w-[230px]">
                {workspaceName}
              </span>
              {isDemo ? (
                <span className="px-1.5 py-0.5 text-[10px] font-mono uppercase bg-[#fffbeb] text-[#92400e] border border-[#fde68a] rounded-[3px] shrink-0">
                  Fictional Demo
                </span>
              ) : (
                <span className="px-1.5 py-0.5 text-[10px] font-mono uppercase bg-[#f9f9f6] text-[#535865] border border-[#dcdcd6] rounded-[3px] shrink-0">
                  {role}
                </span>
              )}
            </div>

            <nav className="flex items-center gap-1 ml-2 overflow-x-auto">
              {NAV_ITEMS.map((item) => {
                const isActive =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-[3px] transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                      isActive
                        ? "bg-[#16181d] text-[#ffffff]"
                        : "text-[#4e5461] hover:text-[#16181d] hover:bg-[#f4f4f1]"
                    }`}
                  >
                    <span>{item.label}</span>
                    {item.href === "/dead-letters" && deadLetterCount > 0 && (
                      <span
                        className={`px-1 py-0 text-[10px] font-mono rounded-[2px] ${
                          isActive
                            ? "bg-[#991b1b] text-[#ffffff]"
                            : "bg-[#fef2f2] text-[#991b1b] border border-[#fecaca]"
                        }`}
                      >
                        {deadLetterCount}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-xs font-mono text-[#535865]">
              {userEmail}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              disabled={signingOut}
              className="px-2.5 py-1 text-xs font-medium text-[#4e5461] hover:text-[#16181d] border border-[#dcdcd6] hover:border-[#c4c4bc] bg-[#ffffff] rounded-[3px] cursor-pointer disabled:opacity-50"
            >
              {signingOut ? "Signing out..." : "Sign out"}
            </button>
          </div>
        </div>

        {allowLocalDestinations && (
          <div className="bg-[#f9f9f6] border-t border-[#ecece6] px-4 py-1 text-[11px] text-[#535865]">
            <div className="max-w-[1380px] mx-auto flex flex-wrap items-center justify-between gap-2">
              <span>
                Local dev mode: loopback destinations are allowed for built-in simulated receivers. Private LAN and cloud metadata IPs stay blocked.
              </span>
              {isDemo && (
                <span className="font-mono text-[10px] text-[#707684]">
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
