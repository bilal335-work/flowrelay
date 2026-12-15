"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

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
    <div className="min-h-screen bg-[#f4f4f1] flex flex-col">
      <header className="bg-[#ffffff] border-b border-[#dcdcd6]">
        <div className="max-w-5xl mx-auto px-5 h-12 flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold text-sm text-[#16181d]">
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
          </div>
          <span className="text-xs font-mono text-[#707684]">
            LOCAL WEBHOOK &amp; RETRY CONSOLE
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-5 py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <section className="lg:col-span-7 space-y-5">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-[#16181d]">
              Receive webhooks once, verify them, and deliver with retries.
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-[#4e5461]">
              FlowRelay sits between upstream tools and your internal endpoints. It verifies HMAC signatures, logs raw headers and payloads to SQLite, applies filter and field-mapping rules, and forwards deliveries with exponential backoff, idempotency keys, and SSRF checks.
            </p>
          </div>

          <div className="bg-[#ffffff] border border-[#dcdcd6] rounded-[4px] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-mono uppercase tracking-wide text-[#0f766e]">
                  Fictional Demo Workspace
                </div>
                <div className="text-sm font-semibold text-[#16181d] mt-0.5">
                  Northfield Millwork (Fictional Company)
                </div>
              </div>
              <button
                type="button"
                onClick={handleDemoLogin}
                disabled={busy}
                className="px-3.5 py-2 text-xs font-medium bg-[#0f766e] hover:bg-[#0c625b] text-[#ffffff] rounded-[3px] cursor-pointer disabled:opacity-50 shrink-0"
              >
                {busy ? "Opening..." : "One-Click Demo Login"}
              </button>
            </div>
            <p className="text-xs text-[#535865] leading-relaxed">
              Pre-seeded with fictional endpoints (<span className="font-mono">Order Desk</span> and <span className="font-mono">Yard Tracker</span>), local simulated receivers (including a flaky receiver that fails first and passes on retry, plus a dead-lettered delivery ready to replay), and a built-in test sender.
            </p>
            <div className="border-t border-[#ecece6] pt-2.5 grid grid-cols-2 gap-2 text-[11px] font-mono text-[#535865]">
              <div>
                <span className="text-[#707684]">DEMO USER: </span>
                hannah.reid@northfield-demo.example
              </div>
              <div>
                <span className="text-[#707684]">ROLE: </span>
                OWNER
              </div>
            </div>
          </div>

          <div className="bg-[#ffffff] border border-[#dcdcd6] rounded-[4px] overflow-hidden">
            <div className="px-3.5 py-2 bg-[#f9f9f6] border-b border-[#dcdcd6] flex items-center justify-between">
              <span className="text-[11px] font-mono font-medium text-[#535865]">
                DELIVERY PIPELINE TRACE
              </span>
              <span className="text-[11px] font-mono text-[#707684]">
                SQLITE + WORKER
              </span>
            </div>
            <div className="divide-y divide-[#ecece6] text-xs font-mono">
              <div className="px-3.5 py-2 flex items-center justify-between gap-2">
                <span className="text-[#16181d]">1. POST /api/ingest/:slug</span>
                <span className="text-[#535865]">Verify HMAC + store raw body</span>
              </div>
              <div className="px-3.5 py-2 flex items-center justify-between gap-2">
                <span className="text-[#16181d]">2. Filter &amp; field map</span>
                <span className="text-[#535865]">Evaluate rules per destination</span>
              </div>
              <div className="px-3.5 py-2 flex items-center justify-between gap-2">
                <span className="text-[#16181d]">3. SSRF-guarded dispatch</span>
                <span className="text-[#535865]">Backoff retries -&gt; Dead Letters</span>
              </div>
            </div>
          </div>
        </section>

        <section className="lg:col-span-5 bg-[#ffffff] border border-[#dcdcd6] rounded-[4px] p-5">
          <div className="flex border-b border-[#dcdcd6] mb-4">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError(null);
              }}
              className={`pb-2.5 pr-4 text-xs font-medium border-b-2 cursor-pointer ${
                mode === "login"
                  ? "border-[#0f766e] text-[#16181d]"
                  : "border-transparent text-[#707684] hover:text-[#16181d]"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("signup");
                setError(null);
              }}
              className={`pb-2.5 px-4 text-xs font-medium border-b-2 cursor-pointer ${
                mode === "signup"
                  ? "border-[#0f766e] text-[#16181d]"
                  : "border-transparent text-[#707684] hover:text-[#16181d]"
              }`}
            >
              Create Workspace
            </button>
          </div>

          {error && (
            <div className="mb-4 px-3 py-2 text-xs bg-[#fef2f2] text-[#991b1b] border border-[#fecaca] rounded-[3px]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === "signup" && (
              <>
                <div>
                  <label className="block text-xs font-medium text-[#16181d] mb-1">
                    Your name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Samira Patel"
                    className="w-full px-2.5 py-1.5 text-sm bg-[#ffffff] border border-[#dcdcd6] focus:border-[#0f766e] focus:outline-none rounded-[3px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#16181d] mb-1">
                    Workspace name
                  </label>
                  <input
                    type="text"
                    required
                    value={workspaceName}
                    onChange={(e) => setWorkspaceName(e.target.value)}
                    placeholder="Harbor Freight Ops"
                    className="w-full px-2.5 py-1.5 text-sm bg-[#ffffff] border border-[#dcdcd6] focus:border-[#0f766e] focus:outline-none rounded-[3px]"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-[#16181d] mb-1">
                Email address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@team.example"
                className="w-full px-2.5 py-1.5 text-sm bg-[#ffffff] border border-[#dcdcd6] focus:border-[#0f766e] focus:outline-none rounded-[3px]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#16181d] mb-1">
                Password
              </label>
              <input
                type="password"
                required
                minLength={mode === "signup" ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === "signup" ? "At least 8 characters" : "Your password"}
                className="w-full px-2.5 py-1.5 text-sm bg-[#ffffff] border border-[#dcdcd6] focus:border-[#0f766e] focus:outline-none rounded-[3px]"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2 text-xs font-medium bg-[#16181d] hover:bg-[#2a2e37] text-[#ffffff] rounded-[3px] cursor-pointer disabled:opacity-50"
            >
              {busy
                ? "Submitting..."
                : mode === "login"
                  ? "Sign In"
                  : "Create Account & Workspace"}
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}
