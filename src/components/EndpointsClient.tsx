"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { EndpointRecord } from "@/lib/types";
import { Switch } from "./controls/Switch";
import { Logo } from "./Logo";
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
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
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

  async function copyPath(epSlug: string) {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/api/ingest/${epSlug}`);
      setCopiedSlug(epSlug);
      setTimeout(() => setCopiedSlug(null), 1600);
    } catch {
      // Ignore clipboard failures
    }
  }

  const totalDestinations = endpoints.reduce((sum, ep) => sum + ep.destinations.length, 0);
  const totalEvents = endpoints.reduce((sum, ep) => sum + (ep._count?.events ?? 0), 0);

  return (
    <div className="space-y-5">
      {/* Zentra Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <h1 className="text-[32px] sm:text-[36px] font-medium leading-none tracking-[-0.03em] text-[var(--text-primary)]">
            Endpoints
          </h1>
          <span className="h-7 px-3 rounded-full bg-white border border-[var(--border-hairline)] shadow-[0_1px_2px_rgba(15,23,42,0.03)] inline-flex items-center text-[12px] font-mono tabular-nums text-[var(--text-secondary)]">
            {endpoints.length} active · {totalDestinations} routes
          </span>
        </div>

        <Link
          href="/test-sender"
          className="h-9 px-4 rounded-full bg-[#eceef2] hover:bg-[#e2e5eb] text-[12.5px] font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5"
        >
          <span>Test an endpoint</span>
          <span>→</span>
        </Link>
      </div>

      {/* Main 12-column Bento */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-8 fr-card overflow-hidden">
          <div className="px-6 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between">
            <h2 className="text-[15.5px] font-medium text-[var(--text-primary)]">
              Inbound endpoints ({endpoints.length})
            </h2>
            <span className="text-[12px] font-mono text-[var(--text-muted)]">
              {totalEvents} total events captured
            </span>
          </div>

          {endpoints.length === 0 ? (
            <div className="p-8 flex items-center gap-3.5 text-[14px] text-[var(--text-secondary)]">
              <Logo size={30} className="rounded-[9px]" />
              <span>No endpoints yet. Create your first inbound webhook endpoint using the card on the right.</span>
            </div>
          ) : (
            <div className="p-4 space-y-3">
              {endpoints.map((ep) => (
                <div
                  key={ep.id}
                  className="p-5 rounded-[18px] bg-[#f8f9fb] hover:bg-[#f2f4f8] border border-[var(--border-hairline)]/80 flex flex-wrap items-start justify-between gap-4 transition-colors"
                >
                  <div className="space-y-2 min-w-0 flex-1">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <Link
                        href={`/endpoints/${ep.id}`}
                        className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)] hover:text-[#2563eb]"
                      >
                        {ep.name}
                      </Link>
                      <StatusBadge status={ep.active ? "ACTIVE" : "PAUSED"} />
                      {ep.requireSignature && (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#eff6ff] text-[#2563eb] border border-[#bfdbfe]">
                          HMAC required
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <code className="px-3 py-1 rounded-full bg-white border border-[var(--border-hairline)] text-[12px] font-mono text-[var(--text-primary)] break-all">
                        POST /api/ingest/{ep.slug}
                      </code>
                      <button
                        type="button"
                        onClick={() => void copyPath(ep.slug)}
                        className="px-2.5 py-1 rounded-full bg-white hover:bg-[#eaecef] border border-[var(--border-hairline)] text-[11.5px] font-medium text-[var(--text-secondary)] cursor-pointer"
                      >
                        {copiedSlug === ep.slug ? "Copied" : "Copy URL"}
                      </button>
                    </div>

                    {ep.description && (
                      <p className="text-[13px] text-[var(--text-secondary)] max-w-[62ch] m-0">
                        {ep.description}
                      </p>
                    )}

                    <div className="flex items-center gap-3 text-[12px] font-mono tabular-nums text-[var(--text-muted)] pt-0.5">
                      <span>
                        {ep.destinations.length} destination{ep.destinations.length === 1 ? "" : "s"}
                      </span>
                      <span>·</span>
                      <span>
                        {ep._count?.events ?? 0} event{(ep._count?.events ?? 0) === 1 ? "" : "s"}
                      </span>
                    </div>
                  </div>

                  <Link
                    href={`/endpoints/${ep.id}`}
                    className="h-9 px-4 rounded-full bg-[#141518] hover:bg-[#27292f] text-white text-[12.5px] font-medium inline-flex items-center shrink-0 transition-colors"
                  >
                    Configure →
                  </Link>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* New Endpoint Form Card */}
        <section className="lg:col-span-4 fr-card p-6 space-y-4">
          <div className="space-y-1">
            <h2 className="text-[16px] font-medium text-[var(--text-primary)]">
              New inbound endpoint
            </h2>
            <p className="text-[12.5px] text-[var(--text-muted)] m-0">
              Generates a unique ingest slug and HMAC-SHA256 signing secret.
            </p>
          </div>

          {error && (
            <div className="px-3.5 py-2.5 text-[12.5px] bg-[#fff1f2] border border-[#fecdd3] text-[#e11d48] rounded-[12px]">
              {error}
            </div>
          )}

          <form onSubmit={handleCreate} className="space-y-4">
            <div>
              <label htmlFor="endpoint-name" className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5">
                Endpoint name
              </label>
              <input
                id="endpoint-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Billing Sync"
                className="w-full px-3.5 py-2.5 text-[13px] bg-[var(--bg-inset)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-hairline)] rounded-[12px]"
              />
            </div>

            <div>
              <label htmlFor="endpoint-slug" className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5">
                URL slug (optional)
              </label>
              <input
                id="endpoint-slug"
                type="text"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="billing-sync"
                className="w-full px-3.5 py-2.5 text-[13px] font-mono bg-[var(--bg-inset)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-hairline)] rounded-[12px]"
              />
            </div>

            <div>
              <label htmlFor="endpoint-description" className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5">
                Description (optional)
              </label>
              <textarea
                id="endpoint-description"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Receives invoice events from accounting tool."
                className="w-full px-3.5 py-2.5 text-[13px] bg-[var(--bg-inset)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-hairline)] rounded-[12px]"
              />
            </div>

            <div className="p-3.5 rounded-[14px] bg-[#f8f9fb] border border-[var(--border-hairline)]">
              <Switch
                checked={requireSignature}
                onChange={setRequireSignature}
                className="w-full"
                label={
                  <span className="text-[12.5px] text-[var(--text-secondary)]">
                    Reject unsigned webhooks (require valid HMAC)
                  </span>
                }
              />
            </div>

            <button
              type="submit"
              disabled={creating}
              className="w-full h-10 rounded-full text-[13px] font-semibold bg-[#141518] hover:bg-[#27292f] text-white cursor-pointer disabled:opacity-50"
            >
              {creating ? "Creating..." : "Create endpoint →"}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
