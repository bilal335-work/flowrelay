"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { Logo } from "./Logo";
import { PipelineExploded } from "./PipelineExploded";

export function AuthPortal() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [workspaceName, setWorkspaceName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleDemoLogin() {
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/auth/demo", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not start demo session.");
        return;
      }
      router.refresh();
    } catch {
      setError("Network error while starting demo session.");
    } finally {
      setBusy(false);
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
      router.refresh();
    } catch {
      setError("Network error while submitting form.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#0a0c0a] text-[#e8eae4] flex flex-col">
      <header className="bg-[#111411] border-b border-[#262b26]">
        <div className="max-w-5xl mx-auto px-5 h-11 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-semibold text-sm text-[#e8eae4]">
            <Logo size={18} />
            <span>FlowRelay</span>
          </div>
          <span className="text-[11px] font-mono text-[#7c8378] truncate">
            LOCAL WEBHOOK &amp; RETRY CONSOLE
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-5 py-10 space-y-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <section className="lg:col-span-7 space-y-5">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-[#e8eae4]">
              Receive webhooks once, verify them, and deliver with retries.
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-[#a7ada3] max-w-[65ch]">
              FlowRelay sits between upstream tools and your internal endpoints. It verifies HMAC signatures, logs raw headers and payloads to SQLite, applies filter and field-mapping rules, and forwards deliveries with exponential backoff, idempotency keys, and SSRF checks.
            </p>
          </div>

          <div className="bg-[#111411] border border-[#262b26] rounded-[4px] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-[#9aa294]">
                  Fictional Demo Workspace
                </div>
                <div className="text-sm font-semibold text-[#e8eae4] mt-0.5">
                  Northfield Millwork (Fictional Company)
                </div>
              </div>
              <button
                type="button"
                onClick={handleDemoLogin}
                disabled={busy}
                className="px-3.5 py-2 text-xs font-medium bg-[#b7e04a] hover:bg-[#c9ec6d] text-[#0a0c0a] rounded-[3px] cursor-pointer disabled:opacity-50 shrink-0"
              >
                {busy ? "Opening..." : "One-Click Demo Login"}
              </button>
            </div>
            <p className="text-xs text-[#9aa294] leading-relaxed max-w-[65ch]">
              Pre-seeded with fictional endpoints (<span className="font-mono text-[#e8eae4]">Order Desk</span> and <span className="font-mono text-[#e8eae4]">Yard Tracker</span>), local simulated receivers (including a flaky receiver that fails first and passes on retry, plus a dead-lettered delivery ready to replay), and a built-in test sender.
            </p>
            <div className="border-t border-[#1d211d] pt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-mono text-[#9aa294]">
              <div className="truncate">
                <span className="text-[#7c8378]">DEMO USER: </span>
                hannah.reid@northfield-demo.example
              </div>
              <div>
                <span className="text-[#7c8378]">ROLE: </span>
                OWNER
              </div>
            </div>
          </div>

          <div className="bg-[#111411] border border-[#262b26] rounded-[4px] overflow-hidden">
            <div className="px-3.5 py-2 bg-[#151815] border-b border-[#262b26] flex items-center justify-between">
              <span className="text-[11px] font-mono font-medium text-[#9aa294]">
                DELIVERY PIPELINE TRACE
              </span>
              <span className="text-[11px] font-mono text-[#7c8378]">
                SQLITE + WORKER
              </span>
            </div>
            <div className="divide-y divide-[#1d211d] text-xs font-mono">
              <div className="px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[#e8eae4]">1. POST /api/ingest/:slug</span>
                <span className="text-[#9aa294]">Verify HMAC + store raw body</span>
              </div>
              <div className="px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[#e8eae4]">2. Filter &amp; field map</span>
                <span className="text-[#9aa294]">Evaluate rules per destination</span>
              </div>
              <div className="px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[#e8eae4]">3. SSRF-guarded dispatch</span>
                <span className="text-[#9aa294]">Backoff retries -&gt; Dead Letters</span>
              </div>
            </div>
          </div>
        </section>

        <section className="lg:col-span-5 bg-[#111411] border border-[#262b26] rounded-[4px] p-5">
          <div className="flex border-b border-[#262b26] mb-4">
            <button
              type="button"
              aria-pressed={mode === "login"}
              onClick={() => {
                setMode("login");
                setError(null);
              }}
              className={`pb-2.5 pr-4 text-xs font-mono uppercase tracking-wider border-b-2 cursor-pointer ${
                mode === "login"
                  ? "border-[#b7e04a] text-[#e8eae4] font-semibold"
                  : "border-transparent text-[#7c8378] hover:text-[#e8eae4]"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              aria-pressed={mode === "signup"}
              onClick={() => {
                setMode("signup");
                setError(null);
              }}
              className={`pb-2.5 px-4 text-xs font-mono uppercase tracking-wider border-b-2 cursor-pointer ${
                mode === "signup"
                  ? "border-[#b7e04a] text-[#e8eae4] font-semibold"
                  : "border-transparent text-[#7c8378] hover:text-[#e8eae4]"
              }`}
            >
              Create Workspace
            </button>
          </div>

          {error && (
            <div className="mb-4 px-3 py-2 text-xs bg-[#2b1414] text-[#f87171] border border-[#5c2424] rounded-[3px]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === "signup" && (
              <>
                <div>
                  <label htmlFor="auth-name" className="block text-xs font-medium text-[#e8eae4] mb-1">
                    Your name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Samira Patel"
                    className="w-full px-2.5 py-1.5 text-sm bg-[#0d0f0d] text-[#e8eae4] placeholder:text-[#7c8378] border border-[#262b26] focus:border-[#b7e04a] focus:outline-none rounded-[3px]"
                  />
                </div>
                <div>
                  <label htmlFor="auth-workspace" className="block text-xs font-medium text-[#e8eae4] mb-1">
                    Workspace name
                  </label>
                  <input
                    id="auth-workspace"
                    type="text"
                    required
                    value={workspaceName}
                    onChange={(e) => setWorkspaceName(e.target.value)}
                    placeholder="Harbor Freight Ops"
                    className="w-full px-2.5 py-1.5 text-sm bg-[#0d0f0d] text-[#e8eae4] placeholder:text-[#7c8378] border border-[#262b26] focus:border-[#b7e04a] focus:outline-none rounded-[3px]"
                  />
                </div>
              </>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-medium text-[#e8eae4] mb-1">
                Email address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@team.example"
                className="w-full px-2.5 py-1.5 text-sm bg-[#0d0f0d] text-[#e8eae4] placeholder:text-[#7c8378] border border-[#262b26] focus:border-[#b7e04a] focus:outline-none rounded-[3px]"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-xs font-medium text-[#e8eae4] mb-1">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={mode === "signup" ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === "signup" ? "At least 8 characters" : "Your password"}
                aria-describedby={mode === "signup" ? "auth-password-hint" : undefined}
                className="w-full px-2.5 py-1.5 text-sm bg-[#0d0f0d] text-[#e8eae4] placeholder:text-[#7c8378] border border-[#262b26] focus:border-[#b7e04a] focus:outline-none rounded-[3px]"
              />
              {mode === "signup" && (
                <p id="auth-password-hint" className="mt-1 text-[11px] text-[#9aa294]">
                  At least 8 characters.
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2 text-xs font-medium bg-[#e8eae4] hover:bg-[#d5d8d0] text-[#0a0c0a] rounded-[3px] cursor-pointer disabled:opacity-50"
            >
              {busy
                ? "Submitting..."
                : mode === "login"
                  ? "Sign In"
                  : "Create Account & Workspace"}
            </button>
          </form>
        </section>
        </div>

        <PipelineExploded />
      </main>
    </div>
  );
}
