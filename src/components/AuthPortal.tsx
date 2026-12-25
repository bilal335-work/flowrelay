"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { Logo } from "./Logo";

interface AuthPortalProps {
  initialMode?: "login" | "signup";
}

export function AuthPortal({ initialMode = "login" }: AuthPortalProps) {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [workspaceName, setWorkspaceName] = useState("");
  const [keepSignedIn, setKeepSignedIn] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [showResetInfo, setShowResetInfo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);

  function switchMode(nextMode: "login" | "signup") {
    if (nextMode === mode) return;
    setMode(nextMode);
    setError(null);
    setShowResetInfo(false);
    const targetPath = nextMode === "signup" ? "/signup" : "/login";
    if (typeof window !== "undefined" && window.location.pathname !== targetPath) {
      window.history.replaceState(null, "", targetPath);
    }
  }

  async function handleDemoLogin() {
    setError(null);
    setDemoBusy(true);
    try {
      const res = await fetch("/api/auth/demo", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not start demo session.");
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Network error while starting demo session.");
    } finally {
      setDemoBusy(false);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);

    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/signup";
      const payload =
        mode === "login"
          ? { email, password }
          : { name, email, password, workspaceName };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Authentication failed.");
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Network error while submitting form.");
    } finally {
      setBusy(false);
    }
  }

  const isWorking = busy || demoBusy;

  return (
    <div className="min-h-screen w-full bg-white text-[#111318] grid grid-cols-1 lg:grid-cols-2">
      <a href="#main" className="fr-skip-link">
        Skip to content
      </a>

      {/* Left Half: Pure White Auth Column */}
      <div className="flex flex-col min-h-screen bg-white px-6 sm:px-12 lg:px-16 py-7">
        {/* Minimal Top Brand Bar */}
        <header className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 text-[16px] font-semibold tracking-[-0.03em] text-[#111318] hover:opacity-85 transition-opacity"
          >
            <Logo size={30} className="shadow-[0_4px_12px_-3px_rgba(37,99,235,0.45)] rounded-[9px]" />
            <span>FlowRelay</span>
          </Link>

          <Link
            href="/"
            className="text-[13px] font-medium text-[#6b7280] hover:text-[#111318] transition-colors"
          >
            ← Back to home
          </Link>
        </header>

        {/* Vertically Centered Auth Form */}
        <main
          id="main"
          className="flex-1 flex items-center justify-center py-10"
        >
          <div key={mode} className="fr-page-dissolve w-full max-w-[430px]">
            <div className="mb-8">
              <h1 className="text-[42px] sm:text-[48px] font-medium tracking-[-0.04em] leading-[1.06] text-[#111318]">
                {mode === "login" ? "Welcome" : "Create account"}
              </h1>
              <p className="mt-3 text-[15px] leading-relaxed text-[#6b7280]">
                {mode === "login"
                  ? "Sign in to inspect deliveries, replay dead letters, and manage endpoints."
                  : "Set up a self-hosted workspace with SQLite storage and HMAC verification."}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-5 px-4 py-3 text-[13px] font-medium rounded-[14px] bg-[#fff1f2] border border-[#fecdd3] text-[#e11d48]"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === "signup" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="auth-name"
                      className="block text-[13px] font-medium text-[#5a606e] mb-2"
                    >
                      Your Name
                    </label>
                    <input
                      id="auth-name"
                      name="name"
                      autoComplete="name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Samira Patel"
                      className="w-full h-[50px] px-4 text-[14.5px] bg-[#f7f8fa] text-[#111318] placeholder:text-[#9ca3af] border border-[#e5e7eb] focus:bg-white focus:border-[#2563eb] rounded-[14px] transition-colors outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="auth-workspace"
                      className="block text-[13px] font-medium text-[#5a606e] mb-2"
                    >
                      Workspace Name
                    </label>
                    <input
                      id="auth-workspace"
                      name="workspaceName"
                      autoComplete="organization"
                      type="text"
                      required
                      value={workspaceName}
                      onChange={(e) => setWorkspaceName(e.target.value)}
                      placeholder="Harbor Freight Ops"
                      className="w-full h-[50px] px-4 text-[14.5px] bg-[#f7f8fa] text-[#111318] placeholder:text-[#9ca3af] border border-[#e5e7eb] focus:bg-white focus:border-[#2563eb] rounded-[14px] transition-colors outline-none"
                    />
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-[13px] font-medium text-[#5a606e] mb-2"
                >
                  Email Address
                </label>
                <input
                  id="auth-email"
                  name="email"
                  autoComplete="email"
                  inputMode="email"
                  spellCheck={false}
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your email address"
                  className="w-full h-[50px] px-4 text-[14.5px] bg-[#f7f8fa] text-[#111318] placeholder:text-[#9ca3af] border border-[#e5e7eb] focus:bg-white focus:border-[#2563eb] rounded-[14px] transition-colors outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-[13px] font-medium text-[#5a606e] mb-2"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    name="password"
                    autoComplete={
                      mode === "signup" ? "new-password" : "current-password"
                    }
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={mode === "signup" ? 8 : 1}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      mode === "signup"
                        ? "At least 8 characters"
                        : "Enter your password"
                    }
                    aria-describedby={
                      mode === "signup" ? "auth-password-hint" : undefined
                    }
                    className="w-full h-[50px] pl-4 pr-12 text-[14.5px] bg-[#f7f8fa] text-[#111318] placeholder:text-[#9ca3af] border border-[#e5e7eb] focus:bg-white focus:border-[#2563eb] rounded-[14px] transition-colors outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center text-[#8b92a1] hover:text-[#111318] hover:bg-[#eceef2]/70 cursor-pointer"
                  >
                    {showPassword ? (
                      <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                        <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                        <line x1="1" y1="1" x2="23" y2="23" />
                      </svg>
                    ) : (
                      <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                    )}
                  </button>
                </div>
                {mode === "signup" && (
                  <p
                    id="auth-password-hint"
                    className="mt-1.5 text-[12px] text-[#8b92a1]"
                  >
                    Use at least 8 characters. Stored with per-user salted scrypt hashing.
                  </p>
                )}
              </div>

              {mode === "login" && (
                <div className="pt-1 flex items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={keepSignedIn}
                      onClick={() => setKeepSignedIn((v) => !v)}
                      className={`w-[18px] h-[18px] rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                        keepSignedIn
                          ? "bg-[#141518] border-[#141518] text-white"
                          : "bg-white border-[#cbd2dc] text-transparent"
                      }`}
                    >
                      <svg
                        width="10"
                        height="10"
                        viewBox="0 0 12 12"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M2.2 6.3 4.8 8.9 9.8 3.5" />
                      </svg>
                    </button>
                    <span className="text-[13.5px] font-medium text-[#111318]">
                      Keep me signed in
                    </span>
                  </label>

                  <button
                    type="button"
                    onClick={() => setShowResetInfo((prev) => !prev)}
                    className="text-[13.5px] font-medium text-[#4f46e5] hover:text-[#2563eb] cursor-pointer"
                  >
                    Reset password
                  </button>
                </div>
              )}

              {mode === "login" && showResetInfo && (
                <div className="fr-handoff-in px-4 py-3 rounded-[14px] bg-[#f4f6fb] border border-[#dce4f5] text-[12.5px] leading-relaxed text-[#3b4a6b]">
                  FlowRelay runs locally on SQLite without an outbound email server. Use the built-in{" "}
                  <button
                    type="button"
                    onClick={handleDemoLogin}
                    className="font-semibold text-[#2563eb] underline cursor-pointer"
                  >
                    Demo Workspace
                  </button>{" "}
                  below or create a new local workspace.
                </div>
              )}

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isWorking}
                  className="w-full h-[52px] rounded-[14px] bg-[#141518] hover:bg-[#27292f] text-white text-[15px] font-medium shadow-[0_4px_14px_-2px_rgba(20,21,24,0.22)] cursor-pointer disabled:opacity-55"
                >
                  {busy
                    ? mode === "login"
                      ? "Signing in..."
                      : "Creating workspace..."
                    : mode === "login"
                      ? "Sign In"
                      : "Create Account"}
                </button>
              </div>
            </form>

            {/* Divider */}
            <div className="my-6 flex items-center gap-3.5">
              <span className="flex-1 h-px bg-[#eaecef]" />
              <span className="text-[12.5px] text-[#8b92a1]">
                Or continue with
              </span>
              <span className="flex-1 h-px bg-[#eaecef]" />
            </div>

            {/* Instant Demo Workspace CTA */}
            <button
              type="button"
              onClick={handleDemoLogin}
              disabled={isWorking}
              className="w-full h-[52px] px-4 rounded-[14px] bg-white hover:bg-[#f7f8fa] border border-[#e2e5eb] hover:border-[#cfd5df] text-[#111318] text-[14.5px] font-medium inline-flex items-center justify-center gap-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] cursor-pointer disabled:opacity-55"
            >
              <Logo size={20} className="rounded-[6px]" />
              <span>
                {demoBusy
                  ? "Opening demo workspace..."
                  : "Continue with Demo Workspace"}
              </span>
            </button>

            {/* Bottom Switch */}
            <p className="mt-7 text-center text-[14px] text-[#6b7280]">
              {mode === "login" ? (
                <>
                  New to FlowRelay?{" "}
                  <button
                    type="button"
                    onClick={() => switchMode("signup")}
                    className="font-medium text-[#4f46e5] hover:text-[#2563eb] cursor-pointer"
                  >
                    Create Account
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{" "}
                  <button
                    type="button"
                    onClick={() => switchMode("login")}
                    className="font-medium text-[#4f46e5] hover:text-[#2563eb] cursor-pointer"
                  >
                    Sign In
                  </button>
                </>
              )}
            </p>
          </div>
        </main>

        {/* Subtle Footer Scope Note */}
        <footer className="text-[12px] text-[#9ca3af] flex flex-wrap items-center justify-between gap-2">
          <span>Self-hosted SQLite + WAL · HMAC-SHA256 · SSRF Guard</span>
          <span className="font-mono text-[11.5px]">Demo: Northfield Millwork</span>
        </footer>
      </div>

      {/* Right Half: Full-Bleed Sculptural Artwork + Frosted Glass Card */}
      <aside className="hidden lg:block p-4 bg-white">
        <div
          className="relative w-full h-full min-h-[calc(100vh-32px)] rounded-[28px] overflow-hidden"
          style={{
            background:
              "linear-gradient(135deg, #27377d 0%, #5b79e8 48%, #c9685b 100%)",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/auth-visual.jpg"
            alt=""
            className="absolute inset-0 w-full h-full object-cover object-center select-none pointer-events-none"
          />

          {/* Subtle ambient depth gradient for card readability */}
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                "linear-gradient(180deg, rgba(15, 23, 42, 0.04) 0%, rgba(15, 23, 42, 0.14) 70%, rgba(15, 23, 42, 0.34) 100%)",
            }}
          />

          {/* Floating Frosted Glass Workspace Card */}
          <div className="absolute bottom-8 right-10 w-[316px] rounded-[22px] p-5 bg-[#1a2238]/42 backdrop-blur-xl border border-white/25 text-white shadow-[0_24px_48px_-14px_rgba(15,23,42,0.45)]">
            <div className="flex items-center gap-3">
              <Logo size={38} className="rounded-[11px] shadow-[0_8px_20px_rgba(15,23,42,0.3)]" />
              <div className="min-w-0">
                <div className="text-[14.5px] font-semibold leading-tight text-white truncate">
                  Northfield Millwork
                </div>
                <div className="text-[12.5px] text-white/75 font-mono truncate">
                  @northfield-demo
                </div>
              </div>
            </div>
            <p className="mt-3.5 text-[14px] leading-[1.55] text-white/92">
              Pre-seeded with Order Desk, Yard Tracker, local retry receivers, and a 502 dead letter ready to replay.
            </p>
          </div>
        </div>
      </aside>
    </div>
  );
}
