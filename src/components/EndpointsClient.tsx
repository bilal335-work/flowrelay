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
        <h1 className="text-lg font-semibold tracking-tight text-[#e8eae4]">
          Inbound Endpoints
        </h1>
        <p className="text-xs text-[#9aa294] max-w-[65ch]">
          Each endpoint exposes a unique ingest URL and signing secret, then routes verified events to configured destinations.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <section className="lg:col-span-8 bg-[#111411] border border-[#262b26] rounded-[4px] overflow-hidden">
          <div className="px-4 py-2.5 bg-[#151815] border-b border-[#262b26]">
            <h2 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#e8eae4]">
              Workspace Endpoints ({endpoints.length})
            </h2>
          </div>

          {endpoints.length === 0 ? (
            <div className="p-6 text-xs text-[#9aa294]">
              No endpoints yet. Create one using the form on the right.
            </div>
          ) : (
            <div className="divide-y divide-[#1d211d]">
              {endpoints.map((ep) => (
                <div
                  key={ep.id}
                  className="p-4 flex flex-wrap items-start justify-between gap-3 hover:bg-[#131613] transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Link
                        href={`/endpoints/${ep.id}`}
                        className="text-sm font-semibold text-[#e8eae4] hover:text-[#b7e04a]"
                      >
                        {ep.name}
                      </Link>
                      <StatusBadge status={ep.active ? "ACTIVE" : "PAUSED"} />
                      {ep.requireSignature && (
                        <span className="px-1.5 py-0.5 text-[10px] font-mono bg-[#12241c] text-[#4ade80] border border-[#2a5c44] rounded-[2px]">
                          HMAC REQUIRED
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-mono text-[#a7ada3] break-all">
                      POST /api/ingest/{ep.slug}
                    </div>
                    {ep.description && (
                      <p className="text-xs text-[#9aa294] max-w-[65ch]">{ep.description}</p>
                    )}
                    <div className="text-[11px] font-mono text-[#7c8378]">
                      {ep.destinations.length} destination(s) · {ep._count?.events ?? 0} event(s)
                    </div>
                  </div>

                  <Link
                    href={`/endpoints/${ep.id}`}
                    className="px-3 py-1.5 text-xs font-mono bg-[#151815] text-[#e8eae4] border border-[#262b26] hover:border-[#3a403a] rounded-[3px] shrink-0"
                  >
                    Configure
                  </Link>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-4 bg-[#111411] border border-[#262b26] rounded-[4px] p-4 space-y-3">
          <h2 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#e8eae4]">
            New Inbound Endpoint
          </h2>

          {error && (
            <div className="px-3 py-2 text-xs bg-[#2b1414] text-[#f87171] border border-[#5c2424] rounded-[3px]">
              {error}
            </div>
          )}

          <form onSubmit={handleCreate} className="space-y-3">
            <div>
              <label htmlFor="endpoint-name" className="block text-xs font-medium text-[#e8eae4] mb-1">
                Endpoint name
              </label>
              <input
                id="endpoint-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Billing Sync"
                className="w-full px-2.5 py-1.5 text-xs bg-[#0d0f0d] text-[#e8eae4] placeholder:text-[#7c8378] border border-[#262b26] focus:border-[#b7e04a] focus:outline-none rounded-[3px]"
              />
            </div>

            <div>
              <label htmlFor="endpoint-slug" className="block text-xs font-medium text-[#e8eae4] mb-1">
                URL slug (optional)
              </label>
              <input
                id="endpoint-slug"
                type="text"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="billing-sync"
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#0d0f0d] text-[#e8eae4] placeholder:text-[#7c8378] border border-[#262b26] focus:border-[#b7e04a] focus:outline-none rounded-[3px]"
              />
            </div>

            <div>
              <label htmlFor="endpoint-description" className="block text-xs font-medium text-[#e8eae4] mb-1">
                Description (optional)
              </label>
              <textarea
                id="endpoint-description"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Receives invoice events from accounting tool."
                className="w-full px-2.5 py-1.5 text-xs bg-[#0d0f0d] text-[#e8eae4] placeholder:text-[#7c8378] border border-[#262b26] focus:border-[#b7e04a] focus:outline-none rounded-[3px]"
              />
            </div>

            <Switch
              checked={requireSignature}
              onChange={setRequireSignature}
              className="w-full"
              label={
                <span className="text-xs text-[#a7ada3]">
                  Reject unsigned webhooks (require valid HMAC)
                </span>
              }
            />

            <button
              type="submit"
              disabled={creating}
              className="w-full py-2 text-xs font-medium bg-[#b7e04a] hover:bg-[#c9ec6d] text-[#0a0c0a] rounded-[3px] cursor-pointer disabled:opacity-50"
            >
              {creating ? "Creating..." : "Create Endpoint"}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
