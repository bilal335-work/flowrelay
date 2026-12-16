"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { EndpointRecord } from "@/lib/types";
import { Switch } from "./controls/Switch";
import { StatusBadge } from "./StatusBadge";

export function EndpointsClient({
  initialEndpoints,
}: {
  initialEndpoints: EndpointRecord[];
}) {
  const [endpoints, setEndpoints] = useState<EndpointRecord[]>(initialEndpoints);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [requireSignature, setRequireSignature] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setCreating(true);
    try {
      const res = await fetch("/api/endpoints", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          slug: slug.trim() || undefined,
          description: description.trim() || undefined,
          requireSignature,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not create endpoint.");
        return;
      }
      setEndpoints((prev) => [...prev, data.endpoint]);
      setName("");
      setSlug("");
      setDescription("");
      setRequireSignature(false);
    } catch {
      setError("Network error while creating endpoint.");
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
          Inbound Endpoints
        </h1>
        <p className="text-xs text-[var(--text-secondary)] max-w-[65ch]">
          Each endpoint exposes a unique ingest URL and signing secret, then routes verified events to configured destinations.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <section className="lg:col-span-8 bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-panel)] overflow-hidden">
          <div className="px-4 py-2.5 bg-[var(--bg-raised)] border-b border-[var(--border-hairline)]">
            <h2 className="text-[13px] font-semibold tracking-tight text-[var(--text-primary)]">
              Workspace Endpoints ({endpoints.length})
            </h2>
          </div>

          {endpoints.length === 0 ? (
            <div className="p-6 text-xs text-[var(--text-secondary)]">
              No endpoints yet. Create one using the form on the right.
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-hairline)]">
              {endpoints.map((ep) => (
                <div
                  key={ep.id}
                  className="p-4 flex flex-wrap items-start justify-between gap-3 hover:bg-[var(--bg-rail)] transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Link
                        href={`/endpoints/${ep.id}`}
                        className="text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--accent)]"
                      >
                        {ep.name}
                      </Link>
                      <StatusBadge status={ep.active ? "ACTIVE" : "PAUSED"} />
                      {ep.requireSignature && (
                        <span className="px-1.5 py-0.5 text-[10px] font-mono bg-[var(--status-delivered-bg)] text-[var(--status-delivered)] border border-[var(--status-delivered-border)] rounded-[var(--radius-chip)]">
                          HMAC REQUIRED
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-mono text-[var(--text-secondary)] break-all">
                      POST /api/ingest/{ep.slug}
                    </div>
                    {ep.description && (
                      <p className="text-xs text-[var(--text-secondary)] max-w-[65ch]">{ep.description}</p>
                    )}
                    <div className="text-[11px] font-mono text-[var(--text-muted)]">
                      {ep.destinations.length} {ep.destinations.length === 1 ? "destination" : "destinations"} · {ep._count?.events ?? 0} {(ep._count?.events ?? 0) === 1 ? "event" : "events"}
                    </div>
                  </div>

                  <Link
                    href={`/endpoints/${ep.id}`}
                    className="px-3 py-1.5 text-xs font-mono bg-[var(--bg-raised)] text-[var(--text-primary)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] rounded-[var(--radius-control)] shrink-0"
                  >
                    Configure
                  </Link>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-4 bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-panel)] p-4 space-y-3">
          <h2 className="text-[13px] font-semibold tracking-tight text-[var(--text-primary)]">
            New Inbound Endpoint
          </h2>

          {error && (
            <div className="px-3 py-2 text-xs bg-[var(--status-failed-bg)] text-[var(--status-failed)] border border-[var(--status-failed-border)] rounded-[var(--radius-control)]">
              {error}
            </div>
          )}

          <form onSubmit={handleCreate} className="space-y-3">
            <div>
              <label htmlFor="endpoint-name" className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                Endpoint name
              </label>
              <input
                id="endpoint-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Billing Sync"
                className="w-full px-2.5 py-1.5 text-xs bg-[var(--bg-inset)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-hairline)] rounded-[var(--radius-control)]"
              />
            </div>

            <div>
              <label htmlFor="endpoint-slug" className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                URL slug (optional)
              </label>
              <input
                id="endpoint-slug"
                type="text"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="billing-sync"
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-[var(--bg-inset)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-hairline)] rounded-[var(--radius-control)]"
              />
            </div>

            <div>
              <label htmlFor="endpoint-description" className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                Description (optional)
              </label>
              <textarea
                id="endpoint-description"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Receives invoice events from accounting tool."
                className="w-full px-2.5 py-1.5 text-xs bg-[var(--bg-inset)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-hairline)] rounded-[var(--radius-control)]"
              />
            </div>

            <Switch
              checked={requireSignature}
              onChange={setRequireSignature}
              className="w-full"
              label={
                <span className="text-xs text-[var(--text-secondary)]">
                  Reject unsigned webhooks (require valid HMAC)
                </span>
              }
            />

            <button
              type="submit"
              disabled={creating}
              className="w-full py-2 text-xs font-medium bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--bg-canvas)] rounded-[var(--radius-control)] cursor-pointer disabled:opacity-50"
            >
              {creating ? "Creating..." : "Create Endpoint"}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
