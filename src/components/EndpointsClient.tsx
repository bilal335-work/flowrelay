"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { EndpointRecord } from "@/lib/types";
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
        <h1 className="text-lg font-semibold tracking-tight text-[#16181d]">
          Inbound Endpoints
        </h1>
        <p className="text-xs text-[#535865]">
          Each endpoint exposes a unique ingest URL and signing secret, then routes verified events to configured destinations.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <section className="lg:col-span-8 bg-[#ffffff] border border-[#dcdcd6] rounded-[4px] overflow-hidden">
          <div className="px-4 py-2.5 bg-[#f9f9f6] border-b border-[#dcdcd6]">
            <h2 className="text-xs font-mono font-semibold uppercase text-[#16181d]">
              Workspace Endpoints ({endpoints.length})
            </h2>
          </div>

          {endpoints.length === 0 ? (
            <div className="p-6 text-xs text-[#535865]">
              No endpoints yet. Create one using the form on the right.
            </div>
          ) : (
            <div className="divide-y divide-[#ecece6]">
              {endpoints.map((ep) => (
                <div
                  key={ep.id}
                  className="p-4 flex flex-wrap items-start justify-between gap-3 hover:bg-[#fcfcfa]"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Link
                        href={`/endpoints/${ep.id}`}
                        className="text-sm font-semibold text-[#16181d] hover:text-[#0f766e]"
                      >
                        {ep.name}
                      </Link>
                      <StatusBadge status={ep.active ? "ACTIVE" : "PAUSED"} />
                      {ep.requireSignature && (
                        <span className="px-1.5 py-0.5 text-[10px] font-mono bg-[#f0fdfa] text-[#0f766e] border border-[#99f6e4] rounded-[3px]">
                          HMAC REQUIRED
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-mono text-[#0f766e]">
                      POST /api/ingest/{ep.slug}
                    </div>
                    {ep.description && (
                      <p className="text-xs text-[#535865]">{ep.description}</p>
                    )}
                    <div className="text-[11px] font-mono text-[#707684]">
                      {ep.destinations.length} destination(s) · {ep._count?.events ?? 0} event(s)
                    </div>
                  </div>

                  <Link
                    href={`/endpoints/${ep.id}`}
                    className="px-3 py-1.5 text-xs font-medium bg-[#ffffff] border border-[#dcdcd6] hover:border-[#c4c4bc] rounded-[3px] shrink-0"
                  >
                    Configure
                  </Link>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-4 bg-[#ffffff] border border-[#dcdcd6] rounded-[4px] p-4 space-y-3">
          <h2 className="text-xs font-mono font-semibold uppercase text-[#16181d]">
            New Inbound Endpoint
          </h2>

          {error && (
            <div className="px-3 py-2 text-xs bg-[#fef2f2] text-[#991b1b] border border-[#fecaca] rounded-[3px]">
              {error}
            </div>
          )}

          <form onSubmit={handleCreate} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-[#16181d] mb-1">
                Endpoint name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Billing Sync"
                className="w-full px-2.5 py-1.5 text-xs bg-[#ffffff] border border-[#dcdcd6] focus:border-[#0f766e] focus:outline-none rounded-[3px]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#16181d] mb-1">
                URL slug (optional)
              </label>
              <input
                type="text"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="billing-sync"
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#ffffff] border border-[#dcdcd6] focus:border-[#0f766e] focus:outline-none rounded-[3px]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#16181d] mb-1">
                Description (optional)
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Receives invoice events from accounting tool."
                className="w-full px-2.5 py-1.5 text-xs bg-[#ffffff] border border-[#dcdcd6] focus:border-[#0f766e] focus:outline-none rounded-[3px]"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-[#4e5461] cursor-pointer">
              <input
                type="checkbox"
                checked={requireSignature}
                onChange={(e) => setRequireSignature(e.target.checked)}
                className="accent-[#0f766e]"
              />
              <span>Reject unsigned webhooks (require valid HMAC)</span>
            </label>

            <button
              type="submit"
              disabled={creating}
              className="w-full py-2 text-xs font-medium bg-[#0f766e] hover:bg-[#0c625b] text-[#ffffff] rounded-[3px] cursor-pointer disabled:opacity-50"
            >
              {creating ? "Creating..." : "Create Endpoint"}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
