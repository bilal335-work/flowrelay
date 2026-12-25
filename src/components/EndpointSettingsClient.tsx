"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import {
  FieldMapping,
  FilterOperator,
  FilterRule,
  parseCustomHeaders,
  parseFieldMappings,
  parseFilterRules,
} from "@/lib/rules";
import { DestinationRecord, EndpointRecord } from "@/lib/types";
import { HoldToConfirmButton } from "./controls/HoldToConfirmButton";
import { Switch } from "./controls/Switch";
import { StatusBadge } from "./StatusBadge";

// Forgiving input: accept a bare host, the server SSRF guard still decides.
function normalizeUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\s+/g, "");
  if (!trimmed) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("//")) return `https:${trimmed}`;
  return `https://${trimmed}`;
}

// Forgiving input: JSON object, trailing commas ok, or Name: value lines.
function parseHeadersInput(raw: string): Record<string, string> | null {
  const text = raw.trim();
  if (!text) return {};
  if (text.startsWith("{")) {
    for (const candidate of [text, text.replace(/,\s*([}\]])/g, "$1")]) {
      try {
        const parsed = JSON.parse(candidate) as unknown;
        if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
          return null;
        }
        return Object.fromEntries(
          Object.entries(parsed as Record<string, unknown>).map(([k, v]) => [
            k.trim(),
            String(v),
          ])
        );
      } catch {
        // Try the next candidate.
      }
    }
    return null;
  }
  const headers: Record<string, string> = {};
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const splitAt = trimmed.indexOf(":");
    if (splitAt <= 0) return null;
    headers[trimmed.slice(0, splitAt).trim()] = trimmed.slice(splitAt + 1).trim();
  }
  return headers;
}

export function EndpointSettingsClient({
  initialEndpoint,
}: {
  initialEndpoint: EndpointRecord;
}) {
  const router = useRouter();
  const [endpoint, setEndpoint] = useState<EndpointRecord>(initialEndpoint);
  const [revealSecret, setRevealSecret] = useState(false);
  const [copiedText, setCopiedText] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [savingEndpoint, setSavingEndpoint] = useState(false);

  const [name, setName] = useState(initialEndpoint.name);
  const [description, setDescription] = useState(initialEndpoint.description ?? "");
  const [active, setActive] = useState(initialEndpoint.active);
  const [requireSignature, setRequireSignature] = useState(
    initialEndpoint.requireSignature
  );

  // Add destination form state
  const [destName, setDestName] = useState("");
  const [destUrl, setDestUrl] = useState("");
  const [destHeadersJson, setDestHeadersJson] = useState('{\n  "X-Relay-Source": "flowrelay"\n}');
  const [destMaxAttempts, setDestMaxAttempts] = useState(4);
  const [destTimeoutMs, setDestTimeoutMs] = useState(5000);
  const [destMapMode, setDestMapMode] = useState<"MERGE" | "MAPPED_ONLY">("MERGE");
  const [filterRules, setFilterRules] = useState<FilterRule[]>([]);
  const [fieldMappings, setFieldMappings] = useState<FieldMapping[]>([]);
  const [headersError, setHeadersError] = useState<string | null>(null);
  const [destError, setDestError] = useState<string | null>(null);
  const [addingDest, setAddingDest] = useState(false);

  async function copyValue(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedText(label);
      setTimeout(() => setCopiedText(null), 1500);
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  }

  async function handleSaveEndpoint(e: FormEvent) {
    e.preventDefault();
    setNotice(null);
    setSavingEndpoint(true);
    try {
      const res = await fetch(`/api/endpoints/${endpoint.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          description,
          active,
          requireSignature,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Could not update endpoint." });
        return;
      }
      setEndpoint(data.endpoint);
      setNotice({ type: "ok", text: "Endpoint settings saved." });
    } catch {
      setNotice({ type: "err", text: "Network error while saving settings." });
    } finally {
      setSavingEndpoint(false);
    }
  }

  async function handleRotateSecret() {
    setNotice(null);
    const res = await fetch(`/api/endpoints/${endpoint.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rotateSecret: true }),
    });
    const data = await res.json();
    if (res.ok) {
      setEndpoint(data.endpoint);
      setRevealSecret(true);
      setNotice({
        type: "ok",
        text: "Signing secret rotated. Update upstream senders with the new secret.",
      });
    }
  }

  async function handleDeleteEndpoint() {
    const res = await fetch(`/api/endpoints/${endpoint.id}`, { method: "DELETE" });
    if (res.ok) {
      router.push("/endpoints");
      router.refresh();
    }
  }

  async function handleAddDestination(e: FormEvent) {
    e.preventDefault();
    setNotice(null);
    setHeadersError(null);
    setDestError(null);

    const parsedHeaders = parseHeadersInput(destHeadersJson);
    if (parsedHeaders === null) {
      setHeadersError(
        'Headers can be a JSON object like {"X-Team": "ops"}, or one "Name: value" per line. Fix the format and try again.'
      );
      return;
    }

    const normalizedUrl = normalizeUrl(destUrl);
    setDestUrl(normalizedUrl);

    setAddingDest(true);
    try {
      const res = await fetch(`/api/endpoints/${endpoint.id}/destinations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: destName,
          url: normalizedUrl,
          customHeaders: parsedHeaders,
          filterRules: filterRules.filter((r) => r.field.trim().length > 0),
          fieldMappings: fieldMappings.filter(
            (m) => m.sourcePath.trim().length > 0 && m.targetKey.trim().length > 0
          ),
          mapMode: destMapMode,
          maxAttempts: destMaxAttempts,
          timeoutMs: destTimeoutMs,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const errMsg = data.error || "Could not add destination.";
        setDestError(errMsg);
        setNotice({ type: "err", text: errMsg });
        return;
      }

      setEndpoint((prev) => ({
        ...prev,
        destinations: [...prev.destinations, data.destination],
      }));
      setDestName("");
      setDestUrl("");
      setFilterRules([]);
      setFieldMappings([]);
      setNotice({ type: "ok", text: "Destination added." });
    } catch {
      const errMsg = "Network error while adding destination.";
      setDestError(errMsg);
      setNotice({ type: "err", text: errMsg });
    } finally {
      setAddingDest(false);
    }
  }

  async function handleToggleDestination(dest: DestinationRecord) {
    const res = await fetch(`/api/destinations/${dest.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: !dest.active }),
    });
    const data = await res.json();
    if (res.ok) {
      setEndpoint((prev) => ({
        ...prev,
        destinations: prev.destinations.map((d) =>
          d.id === dest.id ? data.destination : d
        ),
      }));
    }
  }

  async function handleDeleteDestination(destId: string) {
    const res = await fetch(`/api/destinations/${destId}`, { method: "DELETE" });
    if (res.ok) {
      setEndpoint((prev) => ({
        ...prev,
        destinations: prev.destinations.filter((d) => d.id !== destId),
      }));
    }
  }

  const maskedSecret = `${endpoint.signingSecret.slice(0, 10)}************************${endpoint.signingSecret.slice(-4)}`;
  const activeDestCount = endpoint.destinations.filter((d) => d.active).length;

  return (
    <div className="space-y-5">
      {/* Zentra Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2 min-w-0">
          <div className="flex items-center gap-2 text-[12px] text-[var(--text-muted)]">
            <Link
              href="/endpoints"
              className="h-7 px-3 rounded-full bg-white border border-[var(--border-hairline)] hover:border-[var(--border-strong)] text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
            >
              <span>←</span>
              <span>Endpoints</span>
            </Link>
            <span>/</span>
            <span className="font-mono text-[var(--text-secondary)] truncate">{endpoint.slug}</span>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-[32px] sm:text-[36px] font-medium leading-none tracking-[-0.03em] text-[var(--text-primary)]">
              {endpoint.name}
            </h1>
            <StatusBadge status={endpoint.active ? "ACTIVE" : "PAUSED"} />
            <span className="h-7 px-3 rounded-full bg-white border border-[var(--border-hairline)] shadow-[0_1px_2px_rgba(15,23,42,0.03)] inline-flex items-center text-[12px] font-mono tabular-nums text-[var(--text-secondary)]">
              {activeDestCount}/{endpoint.destinations.length} active routes
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => void copyValue("header-url", `/api/ingest/${endpoint.slug}`)}
            className="h-9 px-3.5 rounded-full bg-white border border-[var(--border-hairline)] hover:border-[var(--border-strong)] shadow-[0_1px_2px_rgba(15,23,42,0.03)] inline-flex items-center gap-2 text-[12px] font-mono text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <span>POST /api/ingest/{endpoint.slug}</span>
            <span className="text-[11px] font-sans font-semibold text-[#2563eb]">
              {copiedText === "header-url" ? "Copied" : "Copy"}
            </span>
          </button>

          <Link
            href="/test-sender"
            className="h-9 px-4 rounded-full bg-[#141518] hover:bg-[#27292f] text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 shadow-[0_2px_8px_rgba(20,21,24,0.16)]"
          >
            <span>Test this endpoint</span>
            <span>→</span>
          </Link>
        </div>
      </div>

      {notice && (
        <div
          role={notice.type === "err" ? "alert" : "status"}
          className={`px-4 py-3 text-[13px] font-medium rounded-[16px] border ${
            notice.type === "ok"
              ? "bg-[#ecfdf3] border-[#bbf7d0] text-[#15803d]"
              : "bg-[#fff1f2] border-[#fecdd3] text-[#e11d48]"
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Main 12-Column Fluid Bento */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Signing Secret + Endpoint Behaviour */}
        <section className="lg:col-span-5 space-y-5">
          {/* Card 1: Ingest URL & Signing Secret */}
          <div className="fr-card overflow-hidden">
            <div className="px-6 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between gap-2">
              <h2 className="text-[15.5px] font-medium text-[var(--text-primary)]">
                Ingest URL &amp; signing secret
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#eff6ff] text-[#2563eb]">
                HMAC-SHA256
              </span>
            </div>

            <div className="p-6 space-y-5">
              <div className="space-y-1.5">
                <div className="text-[12px] font-medium text-[var(--text-secondary)]">
                  Inbound POST path
                </div>
                <div className="flex items-center gap-2">
                  <code className="flex-1 min-w-0 px-3.5 py-2.5 text-[12.5px] font-mono bg-[#f6f7f9] text-[var(--text-primary)] border border-[var(--border-hairline)] rounded-[14px] truncate">
                    /api/ingest/{endpoint.slug}
                  </code>
                  <button
                    type="button"
                    onClick={() => void copyValue("url", `/api/ingest/${endpoint.slug}`)}
                    className="h-10 px-4 rounded-full bg-white border border-[var(--border-hairline)] hover:border-[var(--border-strong)] text-[12.5px] font-medium text-[var(--text-primary)] shadow-[0_1px_2px_rgba(15,23,42,0.03)] cursor-pointer shrink-0"
                  >
                    {copiedText === "url" ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>

              <div
                className="rounded-[18px] border border-[#dbeafe] p-4 space-y-3"
                style={{
                  background:
                    "linear-gradient(180deg, rgba(219, 234, 254, 0.34) 0%, rgba(239, 246, 255, 0.72) 100%)",
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold text-[#1e3a8a]">
                    Signing secret
                  </span>
                  <HoldToConfirmButton
                    label="Rotate secret"
                    armedLabel="Press again to rotate"
                    onConfirm={handleRotateSecret}
                    ariaLabel="Rotate signing secret"
                    className="px-2.5 py-1 rounded-full text-[11.5px] font-medium text-[#e11d48] bg-white/80 hover:bg-[#fff1f2] border border-[#fecdd3] cursor-pointer shrink-0"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <code className="flex-1 min-w-0 px-3 py-2 text-[12px] font-mono bg-white text-[var(--text-primary)] border border-[#dbeafe] rounded-[12px] truncate shadow-[0_1px_2px_rgba(37,99,235,0.05)]">
                    {revealSecret ? endpoint.signingSecret : maskedSecret}
                  </code>
                  <button
                    type="button"
                    onClick={() => setRevealSecret((v) => !v)}
                    className="h-9 px-3 rounded-full bg-white border border-[#dbeafe] hover:border-[#93c5fd] text-[12px] font-medium text-[#1e3a8a] cursor-pointer shrink-0"
                  >
                    {revealSecret ? "Hide" : "Reveal"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void copyValue("secret", endpoint.signingSecret)}
                    className="h-9 px-3 rounded-full bg-[#141518] hover:bg-[#27292f] text-white text-[12px] font-medium cursor-pointer shrink-0"
                  >
                    {copiedText === "secret" ? "Copied" : "Copy"}
                  </button>
                </div>

                <div className="text-[11.5px] font-mono text-[#3b5582] break-all">
                  Header: X-FlowRelay-Signature: t=...,v1=...
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: Endpoint Behaviour */}
          <form onSubmit={handleSaveEndpoint} className="fr-card overflow-hidden">
            <div className="px-6 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between">
              <h2 className="text-[15.5px] font-medium text-[var(--text-primary)]">
                Endpoint behaviour
              </h2>
              <span className="text-[12px] text-[var(--text-muted)]">
                Ingest rules
              </span>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label
                  htmlFor="endpoint-settings-name"
                  className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5"
                >
                  Name
                </label>
                <input
                  id="endpoint-settings-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-[13.5px] bg-[#f6f7f9] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-hairline)] rounded-[14px]"
                />
              </div>

              <div>
                <label
                  htmlFor="endpoint-settings-description"
                  className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5"
                >
                  Description
                </label>
                <textarea
                  id="endpoint-settings-description"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe which upstream service posts to this endpoint"
                  className="w-full px-3.5 py-2.5 text-[13.5px] bg-[#f6f7f9] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-hairline)] rounded-[14px]"
                />
              </div>

              <div className="space-y-2.5 pt-1">
                <div className="px-4 py-3 rounded-[14px] bg-[#f8f9fb] border border-[var(--border-hairline)]/90">
                  <Switch
                    checked={active}
                    onChange={setActive}
                    className="w-full"
                    label={
                      <span className="text-[13px] text-[var(--text-primary)]">
                        Endpoint active (accepts inbound webhooks)
                      </span>
                    }
                  />
                </div>

                <div className="px-4 py-3 rounded-[14px] bg-[#f8f9fb] border border-[var(--border-hairline)]/90">
                  <Switch
                    checked={requireSignature}
                    onChange={setRequireSignature}
                    className="w-full"
                    label={
                      <span className="text-[13px] text-[var(--text-primary)]">
                        Require valid HMAC signature (reject unsigned with 401)
                      </span>
                    }
                  />
                </div>
              </div>

              <div className="pt-4 mt-1 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)]">
                <HoldToConfirmButton
                  label="Delete endpoint"
                  armedLabel="Press again to delete"
                  onConfirm={handleDeleteEndpoint}
                  ariaLabel={`Delete endpoint ${endpoint.name}`}
                  className="h-9 px-4 rounded-full text-[12.5px] font-medium text-[#e11d48] bg-[#fff1f2] hover:bg-[#ffe4e6] border border-[#fecdd3] cursor-pointer"
                />
                <button
                  type="submit"
                  disabled={savingEndpoint}
                  className="h-9 px-5 rounded-full text-[13px] font-medium bg-[#141518] hover:bg-[#27292f] text-white shadow-[0_2px_8px_rgba(20,21,24,0.16)] cursor-pointer disabled:opacity-50"
                >
                  {savingEndpoint ? "Saving..." : "Save settings →"}
                </button>
              </div>
            </div>
          </form>
        </section>

        {/* Right Column: Destinations & Add Destination */}
        <section className="lg:col-span-7 space-y-5">
          {/* Card 3: Destinations & Routing Rules */}
          <div className="fr-card overflow-hidden">
            <div className="px-6 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between gap-2">
              <h2 className="text-[15.5px] font-medium text-[var(--text-primary)]">
                Destinations &amp; routing rules
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-[11.5px] font-mono tabular-nums bg-[#f4f5f7] text-[var(--text-secondary)]">
                {endpoint.destinations.length} configured
              </span>
            </div>

            {endpoint.destinations.length === 0 ? (
              <div className="p-8 text-[14px] text-[var(--text-secondary)]">
                No destinations configured yet. Add one below to forward incoming events.
              </div>
            ) : (
              <div className="p-4 space-y-3">
                {endpoint.destinations.map((dest) => {
                  const headers = parseCustomHeaders(dest.customHeadersJson);
                  const rules = parseFilterRules(dest.filterRulesJson);
                  const mappings = parseFieldMappings(dest.fieldMapJson);
                  return (
                    <div
                      key={dest.id}
                      className="p-5 rounded-[18px] bg-[#f8f9fb] border border-[var(--border-hairline)]/90 space-y-3.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1.5 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                              {dest.name}
                            </span>
                            <StatusBadge status={dest.active ? "ACTIVE" : "PAUSED"} />
                            {dest.isSimulated && !dest.name.includes("Local Simulation") && (
                              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#eff6ff] text-[#2563eb]">
                                Local simulation
                              </span>
                            )}
                          </div>
                          <div className="inline-flex items-center px-2.5 py-1 rounded-[10px] bg-white border border-[var(--border-hairline)] text-[11.5px] font-mono text-[var(--text-secondary)] max-w-full">
                            <span className="break-all">POST {dest.url}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <Switch
                            checked={dest.active}
                            onChange={() => void handleToggleDestination(dest)}
                            ariaLabel={`${dest.name} active`}
                            label={
                              <span className="text-[12px] font-medium text-[var(--text-secondary)]">
                                {dest.active ? "Active" : "Paused"}
                              </span>
                            }
                          />
                          <HoldToConfirmButton
                            label="Remove"
                            armedLabel="Confirm remove"
                            onConfirm={() => void handleDeleteDestination(dest.id)}
                            ariaLabel={`Remove destination ${dest.name}`}
                            className="h-8 px-3 rounded-full text-[11.5px] font-medium text-[#e11d48] bg-white hover:bg-[#fff1f2] border border-[#fecdd3] cursor-pointer"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                        <div className="rounded-[12px] bg-white border border-[var(--border-hairline)]/80 px-3.5 py-2.5">
                          <div className="text-[11px] font-medium text-[var(--text-muted)]">
                            Retry &amp; timeout
                          </div>
                          <div className="text-[12.5px] font-mono tabular-nums text-[var(--text-primary)] mt-1">
                            max {dest.maxAttempts} · {dest.timeoutMs}ms
                          </div>
                        </div>

                        <div className="rounded-[12px] bg-white border border-[var(--border-hairline)]/80 px-3.5 py-2.5">
                          <div className="text-[11px] font-medium text-[var(--text-muted)]">
                            Filter rules
                          </div>
                          <div className="text-[12.5px] text-[var(--text-primary)] mt-1 break-words">
                            {rules.length === 0
                              ? "Forward all events"
                              : rules
                                  .map((r) => `${r.field} ${r.operator} ${r.value ?? ""}`)
                                  .join(" AND ")}
                          </div>
                        </div>

                        <div className="rounded-[12px] bg-white border border-[var(--border-hairline)]/80 px-3.5 py-2.5">
                          <div className="text-[11px] font-medium text-[var(--text-muted)]">
                            Field mapping ({dest.mapMode === "MERGE" ? "merge" : "mapped only"})
                          </div>
                          <div className="text-[12.5px] text-[var(--text-primary)] mt-1 break-words">
                            {mappings.length === 0
                              ? "Pass-through payload"
                              : mappings
                                  .map((m) => `${m.sourcePath} -> ${m.targetKey}`)
                                  .join(", ")}
                          </div>
                        </div>
                      </div>

                      {Object.keys(headers).length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <span className="text-[11px] font-medium text-[var(--text-muted)] mr-1">
                            Added headers:
                          </span>
                          {Object.entries(headers).map(([k, v]) => (
                            <span
                              key={k}
                              className="px-2.5 py-0.5 rounded-full bg-white border border-[var(--border-hairline)] text-[11px] font-mono text-[var(--text-secondary)]"
                            >
                              {k}: {v}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Card 4: Add Destination */}
          <form onSubmit={handleAddDestination} className="fr-card overflow-hidden">
            <div className="px-6 py-4 border-b border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[15.5px] font-medium text-[var(--text-primary)]">
                Add destination
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#ecfdf3] text-[#15803d] border border-[#bbf7d0]">
                SSRF guard validates URL &amp; DNS before saving
              </span>
            </div>

            <div className="p-6 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="dest-name"
                    className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5"
                  >
                    Destination name
                  </label>
                  <input
                    id="dest-name"
                    type="text"
                    required
                    value={destName}
                    onChange={(e) => setDestName(e.target.value)}
                    placeholder="Warehouse Sync"
                    className="w-full px-3.5 py-2.5 text-[13.5px] bg-[#f6f7f9] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-hairline)] rounded-[14px]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="dest-url"
                    className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5"
                  >
                    Target URL
                  </label>
                  <input
                    id="dest-url"
                    type="text"
                    inputMode="url"
                    autoCapitalize="off"
                    autoCorrect="off"
                    spellCheck={false}
                    required
                    value={destUrl}
                    onChange={(e) => setDestUrl(e.target.value)}
                    placeholder="hooks.partner.example/inbound"
                    className="w-full px-3.5 py-2.5 text-[13px] font-mono bg-[#f6f7f9] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-hairline)] rounded-[14px]"
                  />
                  <p className="mt-1.5 text-[11.5px] text-[var(--text-muted)]">
                    https:// is added if you leave it off.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                <div>
                  <label
                    htmlFor="dest-max-attempts"
                    className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5"
                  >
                    Max attempts
                  </label>
                  <input
                    id="dest-max-attempts"
                    type="number"
                    min={1}
                    max={8}
                    value={destMaxAttempts}
                    onChange={(e) => setDestMaxAttempts(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 text-[13px] font-mono bg-[#f6f7f9] text-[var(--text-primary)] border border-[var(--border-hairline)] rounded-[14px]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="dest-timeout-ms"
                    className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5"
                  >
                    Timeout (ms)
                  </label>
                  <input
                    id="dest-timeout-ms"
                    type="number"
                    min={500}
                    max={15000}
                    step={500}
                    value={destTimeoutMs}
                    onChange={(e) => setDestTimeoutMs(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 text-[13px] font-mono bg-[#f6f7f9] text-[var(--text-primary)] border border-[var(--border-hairline)] rounded-[14px]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="dest-map-mode"
                    className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5"
                  >
                    Field map mode
                  </label>
                  <select
                    id="dest-map-mode"
                    value={destMapMode}
                    onChange={(e) =>
                      setDestMapMode(
                        e.target.value === "MAPPED_ONLY" ? "MAPPED_ONLY" : "MERGE"
                      )
                    }
                    className="w-full px-3.5 py-2.5 text-[13px] font-mono bg-[#f6f7f9] text-[var(--text-primary)] border border-[var(--border-hairline)] rounded-[14px]"
                  >
                    <option value="MERGE">Merge, original plus mapped</option>
                    <option value="MAPPED_ONLY">MAPPED_ONLY (mapped keys only)</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="dest-headers-json"
                  className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5"
                >
                  Custom outbound headers
                </label>
                <textarea
                  id="dest-headers-json"
                  rows={3}
                  value={destHeadersJson}
                  aria-invalid={Boolean(headersError)}
                  aria-describedby={headersError ? "dest-headers-error" : undefined}
                  onChange={(e) => {
                    setDestHeadersJson(e.target.value);
                    if (headersError) setHeadersError(null);
                  }}
                  className={`w-full px-3.5 py-2.5 text-[12.5px] font-mono bg-[#f6f7f9] text-[var(--text-primary)] border rounded-[14px] ${
                    headersError
                      ? "border-[#e11d48]"
                      : "border-[var(--border-hairline)]"
                  }`}
                />
                {headersError ? (
                  <p
                    id="dest-headers-error"
                    role="alert"
                    className="mt-1.5 text-[12px] text-[#e11d48]"
                  >
                    {headersError}
                  </p>
                ) : (
                  <p className="mt-1.5 text-[11.5px] text-[var(--text-muted)]">
                    JSON object, or one Name: value per line.
                  </p>
                )}
              </div>

              {/* Filter Rules builder */}
              <div className="rounded-[16px] bg-[#f8f9fb] border border-[var(--border-hairline)]/90 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12.5px] font-medium text-[var(--text-primary)]">
                    Filter rules (optional, all rules must match)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setFilterRules((prev) => [
                        ...prev,
                        { field: "", operator: "equals", value: "" },
                      ])
                    }
                    className="h-7 px-3 rounded-full bg-white border border-[var(--border-hairline)] hover:border-[var(--border-strong)] text-[11.5px] font-medium text-[var(--text-primary)] cursor-pointer shrink-0"
                  >
                    + Add filter rule
                  </button>
                </div>

                {filterRules.length === 0 ? (
                  <p className="text-[12px] text-[var(--text-muted)]">
                    No filter rules — all events reaching this endpoint will forward.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {filterRules.map((rule, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                        <input
                          type="text"
                          placeholder="event"
                          aria-label={`Filter rule ${idx + 1} field`}
                          value={rule.field}
                          onChange={(e) =>
                            setFilterRules((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, field: e.target.value } : r))
                            )
                          }
                          className="col-span-4 min-w-0 px-3 py-2 text-[12px] font-mono bg-white text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-hairline)] rounded-[10px]"
                        />
                        <select
                          aria-label={`Filter rule ${idx + 1} operator`}
                          value={rule.operator}
                          onChange={(e) =>
                            setFilterRules((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? { ...r, operator: e.target.value as FilterOperator }
                                  : r
                              )
                            )
                          }
                          className="col-span-3 min-w-0 px-2.5 py-2 text-[12px] font-mono bg-white text-[var(--text-primary)] border border-[var(--border-hairline)] rounded-[10px]"
                        >
                          <option value="equals">equals</option>
                          <option value="not_equals">not_equals</option>
                          <option value="contains">contains</option>
                          <option value="exists">exists</option>
                        </select>
                        <input
                          type="text"
                          placeholder={
                            rule.operator === "exists" ? "not needed for exists" : "order.placed"
                          }
                          aria-label={`Filter rule ${idx + 1} value`}
                          value={rule.value ?? ""}
                          disabled={rule.operator === "exists"}
                          onChange={(e) =>
                            setFilterRules((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, value: e.target.value } : r))
                            )
                          }
                          className="col-span-4 min-w-0 px-3 py-2 text-[12px] font-mono bg-white text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-hairline)] rounded-[10px] disabled:bg-[#f0f2f5] disabled:text-[var(--text-muted)]"
                        />
                        <button
                          type="button"
                          aria-label={`Remove filter rule ${idx + 1}`}
                          onClick={() =>
                            setFilterRules((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="col-span-1 h-8 rounded-full text-[12px] font-mono text-[#e11d48] hover:bg-[#fff1f2] cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Field Mappings builder */}
              <div className="rounded-[16px] bg-[#f8f9fb] border border-[var(--border-hairline)]/90 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12.5px] font-medium text-[var(--text-primary)]">
                    Field mappings (optional JSON path -&gt; target key)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setFieldMappings((prev) => [
                        ...prev,
                        { sourcePath: "", targetKey: "" },
                      ])
                    }
                    className="h-7 px-3 rounded-full bg-white border border-[var(--border-hairline)] hover:border-[var(--border-strong)] text-[11.5px] font-medium text-[var(--text-primary)] cursor-pointer shrink-0"
                  >
                    + Add field mapping
                  </button>
                </div>

                {fieldMappings.length === 0 ? (
                  <p className="text-[12px] text-[var(--text-muted)]">
                    No mappings — payloads forward unchanged.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {fieldMappings.map((mapping, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                        <input
                          type="text"
                          placeholder="order.id"
                          aria-label={`Field mapping ${idx + 1} source path`}
                          value={mapping.sourcePath}
                          onChange={(e) =>
                            setFieldMappings((prev) =>
                              prev.map((m, i) =>
                                i === idx ? { ...m, sourcePath: e.target.value } : m
                              )
                            )
                          }
                          className="col-span-5 min-w-0 px-3 py-2 text-[12px] font-mono bg-white text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-hairline)] rounded-[10px]"
                        />
                        <span className="col-span-1 text-center text-[12px] font-mono text-[var(--text-muted)]">
                          -&gt;
                        </span>
                        <input
                          type="text"
                          placeholder="reference_id"
                          aria-label={`Field mapping ${idx + 1} target key`}
                          value={mapping.targetKey}
                          onChange={(e) =>
                            setFieldMappings((prev) =>
                              prev.map((m, i) =>
                                i === idx ? { ...m, targetKey: e.target.value } : m
                              )
                            )
                          }
                          className="col-span-5 min-w-0 px-3 py-2 text-[12px] font-mono bg-white text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-hairline)] rounded-[10px]"
                        />
                        <button
                          type="button"
                          aria-label={`Remove field mapping ${idx + 1}`}
                          onClick={() =>
                            setFieldMappings((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="col-span-1 h-8 rounded-full text-[12px] font-mono text-[#e11d48] hover:bg-[#fff1f2] cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {destError && (
                <div
                  role="alert"
                  className="px-4 py-3 text-[12.5px] font-medium rounded-[14px] bg-[#fff1f2] border border-[#fecdd3] text-[#e11d48]"
                >
                  {destError}
                </div>
              )}

              <div className="pt-1 flex justify-end">
                <button
                  type="submit"
                  disabled={addingDest}
                  className="h-10 px-5 rounded-full text-[13px] font-medium bg-[#141518] hover:bg-[#27292f] text-white shadow-[0_2px_8px_rgba(20,21,24,0.16)] cursor-pointer disabled:opacity-50"
                >
                  {addingDest ? "Validating & Adding..." : "Add destination →"}
                </button>
              </div>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
