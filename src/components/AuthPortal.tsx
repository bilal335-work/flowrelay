"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { Logo } from "./Logo";
import { PipelineExploded } from "./PipelineExploded";
import { StatusBadge } from "./StatusBadge";

interface DemoTapeEvent {
  id: string;
  time: string;
  eventType: string;
  endpoint: string;
  status: string;
  httpCode: string;
  latency: string;
  attempts: string;
  routeSummary: string;
  payloadJson: string;
}

const DEMO_TAPE_EVENTS: DemoTapeEvent[] = [
  {
    id: "evt_nf_4082",
    time: "14:18:04",
    eventType: "order.placed",
    endpoint: "/order-desk",
    status: "PARTIAL",
    httpCode: "502",
    latency: "46ms",
    attempts: "3/3",
    routeSummary: "Legacy ERP Bridge exhausted retries with 502 Bad Gateway; ready for replay.",
    payloadJson: JSON.stringify(
      {
        event: "order.placed",
        priority: "rush",
        order: {
          id: "NF-4082",
          total_cents: 94200,
          items: [{ sku: "MAPLE-CASING-96", qty: 30 }],
        },
        customer: {
          company: "Cedar Creek",
        },
      },
      null,
      2
    ),
  },
  {
    id: "evt_nf_4081",
    time: "14:09:22",
    eventType: "order.placed",
    endpoint: "/order-desk",
    status: "DELIVERED",
    httpCode: "200",
    latency: "16ms",
    attempts: "2/4",
    routeSummary: "Shop Floor Sync failed 503 Unavailable on attempt 1, then succeeded 200 OK on retry.",
    payloadJson: JSON.stringify(
      {
        event: "order.placed",
        priority: "standard",
        order: {
          id: "NF-4081",
          total_cents: 184500,
          items: [{ sku: "OAK-TREAD-48", qty: 14 }],
        },
        customer: {
          company: "Brampton Builders",
        },
      },
      null,
      2
    ),
  },
  {
    id: "evt_nf_yard_04",
    time: "14:05:11",
    eventType: "dispatch.departed",
    endpoint: "/yard-tracker",
    status: "DELIVERED",
    httpCode: "200",
    latency: "14ms",
    attempts: "1/4",
    routeSummary: "Verified HMAC signature and delivered to Ledger Webhook Receiver in 14ms.",
    payloadJson: JSON.stringify(
      {
        event: "dispatch.departed",
        truck: "TRUCK-04",
        route: "East Bay Loop",
        stops: 6,
      },
      null,
      2
    ),
  },
  {
    id: "evt_nf_qt_912",
    time: "14:01:49",
    eventType: "order.draft_saved",
    endpoint: "/order-desk",
    status: "FILTERED",
    httpCode: "—",
    latency: "2ms",
    attempts: "0/0",
    routeSummary: "Stored raw event; skipped outbound dispatch because event equals order.draft_saved.",
    payloadJson: JSON.stringify(
      {
        event: "order.draft_saved",
        priority: "standard",
        quote: { id: "QT-912", total_cents: 41200 },
      },
      null,
      2
    ),
  },
];

const SCOPE_ITEMS = [
  {
    title: "SQLite + WAL persistence",
    body: "Stores raw headers, payload bodies, and every outbound delivery attempt in a single-file database with atomic row claims.",
  },
  {
    title: "HMAC-SHA256 verification",
    body: "Validates X-FlowRelay-Signature headers per endpoint and rejects tampered or unsigned requests with HTTP 401.",
  },
  {
    title: "Per-destination filter and map rules",
    body: "Matches dot-path rules (equals, not_equals, contains, exists) and reshapes payloads in MERGE or MAPPED_ONLY mode.",
  },
  {
    title: "SSRF guard before every fetch",
    body: "Resolves destination DNS and blocks private RFC1918, CGNAT, loopback, and cloud metadata IPs plus redirects.",
  },
  {
    title: "Exponential backoff and Dead Letters",
    body: "Retries transient failures at 2s, 4s, and 8s intervals with deterministic idempotency keys and manual one-click replay.",
  },
  {
    title: "Single-node small-team scope",
    body: "Built for local setups and single-server Node deployments. Multi-instance or serverless hosting requires Postgres and an external queue.",
  },
];

export function AuthPortal() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [workspaceName, setWorkspaceName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [selectedDemoId, setSelectedDemoId] = useState<string>(DEMO_TAPE_EVENTS[0].id);

  const activeDemoEvent =
    DEMO_TAPE_EVENTS.find((evt) => evt.id === selectedDemoId) ?? DEMO_TAPE_EVENTS[0];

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
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      <a href="#main" className="fr-skip-link">Skip to content</a>
      <header className="bg-[var(--bg-rail)] border-b border-[var(--border-hairline)]">
        <div className="max-w-[1240px] w-full px-4 sm:px-6 lg:px-8 h-12 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 font-semibold text-[15px] tracking-tight text-[var(--text-primary)]">
            <Logo size={18} />
            <span>FlowRelay</span>
          </div>
          <a
            href="#auth-panel"
            className="px-3 py-1.5 text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] bg-[var(--bg-surface)] rounded-[var(--radius-control)] transition-colors"
          >
            Sign in
          </a>
        </div>
      </header>

      <main id="main" className="flex-1 max-w-[1240px] w-full px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Left column: headline, real inspector artefact, exploded pipeline, scope */}
          <div className="lg:col-span-7 space-y-10 min-w-0">
            <section className="space-y-4">
              <h1 className="text-[40px] sm:text-[48px] lg:text-[54px] font-bold leading-[1.04] tracking-[-0.03em] text-[var(--text-primary)] max-w-[18ch]">
                Catch every webhook once, verify it, and replay what fails.
              </h1>
              <p className="text-[15px] leading-relaxed text-[var(--text-secondary)] max-w-[62ch]">
                FlowRelay ingests webhooks into SQLite, verifies HMAC-SHA256 signatures, filters and maps payloads per destination, and delivers with exponential backoff and SSRF checks.
              </p>
            </section>

            {/* Real artefact: interactive event inspector built from the demo story */}
            <section
              aria-label="Fictional demo event inspector preview"
              className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-panel)] shadow-[var(--shadow-artefact)] overflow-hidden"
            >
              <div className="px-4 py-2.5 bg-[var(--bg-rail)] border-b border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2">
                <span className="text-[12px] font-semibold text-[var(--text-primary)]">
                  Event inspector trace
                </span>
                <span className="px-2 py-0.5 text-[11px] font-medium bg-[var(--bg-inset)] text-[var(--text-secondary)] border border-[var(--border-hairline)] rounded-[var(--radius-chip)]">
                  Fictional demo data: Northfield Millwork
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-[var(--border-hairline)]">
                {/* Event tape rows */}
                <div className="md:col-span-7 flex flex-col divide-y divide-[var(--border-hairline)]">
                  {DEMO_TAPE_EVENTS.map((evt) => {
                    const isSelected = evt.id === activeDemoEvent.id;
                    return (
                      <button
                        key={evt.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setSelectedDemoId(evt.id)}
                        className={`w-full text-left px-3.5 py-2.5 transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-[var(--bg-raised)]"
                            : "hover:bg-[var(--bg-inset)]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)] shrink-0">
                              {evt.time}
                            </span>
                            <span
                              className={`font-mono text-[12px] truncate ${
                                isSelected
                                  ? "font-semibold text-[var(--text-primary)]"
                                  : "font-normal text-[var(--text-secondary)]"
                              }`}
                            >
                              {evt.eventType}
                            </span>
                          </div>
                          <StatusBadge
                            status={evt.status}
                            code={evt.httpCode === "—" ? null : evt.httpCode}
                          />
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-2 text-[11px] font-mono text-[var(--text-muted)]">
                          <span className="truncate">{evt.endpoint}</span>
                          <span className="tabular-nums shrink-0">
                            {evt.latency} · {evt.attempts} att
                          </span>
                        </div>
                      </button>
                    );
                  })}
                  <div aria-hidden="true" className="mt-auto px-3.5 py-2.5 flex items-center gap-2 text-[11px] font-mono text-[var(--text-muted)]">
                    <span className="text-[var(--text-secondary)]">Receive</span>
                    <span className="flex-1 h-px bg-[var(--border-strong)]" />
                    <span className="text-[var(--text-secondary)]">Verify</span>
                    <span className="flex-1 h-px bg-[var(--border-strong)]" />
                    <span className="text-[var(--text-secondary)]">Route</span>
                    <span className="flex-1 h-px bg-[var(--border-strong)]" />
                    <span className="text-[var(--text-secondary)]">Retry</span>
                    <span className="flex-1 h-px bg-[var(--border-strong)]" />
                    <span className="text-[var(--text-secondary)]">Dead letter</span>
                  </div>
                </div>

                {/* Selected payload JSON beside the tape */}
                <div className="md:col-span-5 bg-[var(--bg-inset)] flex flex-col min-w-0">
                  <div className="px-3.5 py-2 border-b border-[var(--border-hairline)] flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-[var(--text-secondary)] truncate">
                      {activeDemoEvent.id}
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)] shrink-0">
                      Payload JSON
                    </span>
                  </div>
                  <pre className="p-3.5 text-[11px] font-mono text-[var(--text-primary)] leading-relaxed overflow-x-auto flex-1">
                    {activeDemoEvent.payloadJson}
                  </pre>
                  <div className="px-3.5 py-2 border-t border-[var(--border-hairline)] text-[11px] text-[var(--text-secondary)] bg-[var(--bg-surface)]">
                    {activeDemoEvent.routeSummary}
                  </div>
                </div>
              </div>
            </section>

            {/* Signature scroll-driven exploded pipeline */}
            <PipelineExploded />

            {/* Honest scope list in two columns, hairlines not cards */}
            <section aria-labelledby="scope-heading" className="space-y-4">
              <h2
                id="scope-heading"
                className="text-[12px] font-semibold text-[var(--text-primary)]"
              >
                Scope and guarantees
              </h2>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5">
                {SCOPE_ITEMS.map((item) => (
                  <div
                    key={item.title}
                    className="border-t border-[var(--border-hairline)] pt-3 space-y-1"
                  >
                    <dt className="text-[13px] font-semibold text-[var(--text-primary)]">
                      {item.title}
                    </dt>
                    <dd className="text-[14px] leading-relaxed text-[var(--text-secondary)]">
                      {item.body}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          </div>

          {/* Right column: Demo login first, then Sign In / Create Workspace */}
          <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-6">
            <section className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-panel)] p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-block text-[11px] font-medium text-[var(--status-retrying)] mb-1">
                    Fictional demo workspace
                  </span>
                  <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
                    Northfield Millwork
                  </h2>
                </div>
                <span className="px-2 py-0.5 text-[11px] font-mono bg-[var(--bg-inset)] text-[var(--text-secondary)] border border-[var(--border-hairline)] rounded-[var(--radius-chip)] shrink-0">
                  OWNER
                </span>
              </div>

              <p className="text-[14px] text-[var(--text-secondary)] leading-relaxed">
                Pre-seeded with fictional endpoints (<span className="font-mono text-[var(--text-primary)]">Order Desk</span> and <span className="font-mono text-[var(--text-primary)]">Yard Tracker</span>), local simulated receivers (200 OK, 503 retry recovery, and a 502 dead-letter ready to replay), and a built-in test sender.
              </p>

              <button
                type="button"
                onClick={handleDemoLogin}
                disabled={busy}
                className="w-full py-2.5 px-4 text-[13px] font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] active:bg-[var(--accent-pressed)] text-[var(--text-on-accent)] rounded-[var(--radius-control)] cursor-pointer disabled:opacity-50"
              >
                {busy ? "Opening demo workspace..." : "One-Click Demo Login"}
              </button>

              <div className="border-t border-[var(--border-hairline)] pt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[var(--text-muted)]">
                <span className="truncate">hannah.reid@northfield-demo.example</span>
                <span>Local sim ready</span>
              </div>
            </section>

            <section
              id="auth-panel"
              className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-panel)] p-6"
            >
              <div className="flex border-b border-[var(--border-hairline)] mb-5 gap-6">
                <button
                  type="button"
                  aria-pressed={mode === "login"}
                  onClick={() => {
                    setMode("login");
                    setError(null);
                  }}
                  className={`pb-2.5 text-[13px] border-b-2 -mb-px cursor-pointer transition-colors ${
                    mode === "login"
                      ? "border-[var(--accent)] text-[var(--text-primary)] font-semibold"
                      : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)] font-normal"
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
                  className={`pb-2.5 text-[13px] border-b-2 -mb-px cursor-pointer transition-colors ${
                    mode === "signup"
                      ? "border-[var(--accent)] text-[var(--text-primary)] font-semibold"
                      : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)] font-normal"
                  }`}
                >
                  Create Workspace
                </button>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mb-4 px-3 py-2 text-[12px] bg-[var(--status-failed-bg)] text-[var(--status-failed)] border border-[var(--status-failed-border)] rounded-[var(--radius-control)]"
                >
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === "signup" && (
                  <>
                    <div>
                      <label
                        htmlFor="auth-name"
                        className="block text-[12px] font-medium text-[var(--text-primary)] mb-1.5"
                      >
                        Your name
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
                        className="w-full px-3 py-2 text-[14px] bg-[var(--bg-inset)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-hairline)] rounded-[var(--radius-control)]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="auth-workspace"
                        className="block text-[12px] font-medium text-[var(--text-primary)] mb-1.5"
                      >
                        Workspace name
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
                        className="w-full px-3 py-2 text-[14px] bg-[var(--bg-inset)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-hairline)] rounded-[var(--radius-control)]"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label
                    htmlFor="auth-email"
                    className="block text-[12px] font-medium text-[var(--text-primary)] mb-1.5"
                  >
                    Email address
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
                    placeholder="you@team.example"
                    className="w-full px-3 py-2 text-[14px] bg-[var(--bg-inset)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-hairline)] rounded-[var(--radius-control)]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="auth-password"
                    className="block text-[12px] font-medium text-[var(--text-primary)] mb-1.5"
                  >
                    Password
                  </label>
                  <input
                    id="auth-password"
                    name="password"
                    autoComplete={mode === "signup" ? "new-password" : "current-password"}
                    type="password"
                    required
                    minLength={mode === "signup" ? 8 : 1}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === "signup" ? "At least 8 characters" : "Your password"}
                    aria-describedby={mode === "signup" ? "auth-password-hint" : undefined}
                    className="w-full px-3 py-2 text-[14px] bg-[var(--bg-inset)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-hairline)] rounded-[var(--radius-control)]"
                  />
                  {mode === "signup" && (
                    <p id="auth-password-hint" className="mt-1.5 text-[11px] text-[var(--text-muted)]">
                      At least 8 characters.
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2 px-4 text-[13px] font-semibold bg-[var(--bg-raised)] hover:bg-[var(--border-hairline)] text-[var(--text-primary)] border border-[var(--border-strong)] rounded-[var(--radius-control)] cursor-pointer disabled:opacity-50"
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
        </div>
      </main>

      <footer className="border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
        <div className="max-w-[1240px] w-full px-4 sm:px-6 lg:px-8 py-4 text-[12px] text-[var(--text-muted)]">
          Honest limitations: single-node SQLite with an in-process worker; loopback simulator routes require ALLOW_LOCAL_DESTINATIONS in local dev; workspace user invites are not implemented yet.
        </div>
      </footer>
    </div>
  );
}
