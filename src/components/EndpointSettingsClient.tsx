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
        setNotice({ type: "err", text: data.error || "Could not add destination." });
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
      setNotice({ type: "err", text: "Network error while adding destination." });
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

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <Link href="/endpoints" className="text-[var(--text-secondary)] hover:text-[var(--accent)] hover:underline">
              Endpoints
            </Link>
            <span>/</span>
            <span className="font-mono">{endpoint.slug}</span>
          </div>
          <div className="mt-1 flex items-center gap-2.5 flex-wrap">
            <h1 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
              {endpoint.name} Settings
            </h1>
            <StatusBadge status={endpoint.active ? "ACTIVE" : "PAUSED"} />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/test-sender"
            className="px-2.5 py-1.5 text-xs font-mono bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] rounded-[var(--radius-control)]"
          >
            Test This Endpoint
          </Link>
        </div>
      </div>

      {notice && (
        <div
          className={`px-3.5 py-2.5 text-xs border rounded-[var(--radius-panel)] ${
            notice.type === "ok"
              ? "bg-[var(--status-delivered-bg)] text-[var(--status-delivered)] border-[var(--status-delivered-border)]"
              : "bg-[var(--status-failed-bg)] text-[var(--status-failed)] border-[var(--status-failed-border)]"
          }`}
        >
          {notice.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <section className="lg:col-span-5 space-y-4">
          <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-panel)] p-4 space-y-3">
            <h2 className="text-[13px] font-semibold tracking-tight text-[var(--text-primary)]">
              Ingest URL &amp; Signing Secret
            </h2>

            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] mb-1">
                INBOUND POST PATH
              </div>
              <div className="flex items-center gap-2">
                <code className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono bg-[var(--bg-inset)] text-[var(--text-primary)] border border-[var(--border-hairline)] rounded-[var(--radius-control)] truncate">
                  /api/ingest/{endpoint.slug}
                </code>
                <button
                  type="button"
                  onClick={() =>
                    void copyValue("url", `/api/ingest/${endpoint.slug}`)
                  }
                  className="px-2.5 py-1.5 text-xs font-mono bg-[var(--bg-raised)] text-[var(--text-primary)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] rounded-[var(--radius-control)] cursor-pointer shrink-0"
                >
                  {copiedText === "url" ? "Copied" : "Copy"}
                </button>
              </div>
            </div>

            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] mb-1">
                HMAC-SHA256 SIGNING SECRET
              </div>
              <div className="flex items-center gap-2">
                <code className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono bg-[var(--bg-inset)] text-[var(--text-primary)] border border-[var(--border-hairline)] rounded-[var(--radius-control)] truncate">
                  {revealSecret ? endpoint.signingSecret : maskedSecret}
                </code>
                <button
                  type="button"
                  onClick={() => setRevealSecret((v) => !v)}
                  className="px-2.5 py-1.5 text-xs font-mono bg-[var(--bg-raised)] text-[var(--text-primary)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] rounded-[var(--radius-control)] cursor-pointer shrink-0"
                >
                  {revealSecret ? "Hide" : "Reveal"}
                </button>
                <button
                  type="button"
                  onClick={() => void copyValue("secret", endpoint.signingSecret)}
                  className="px-2.5 py-1.5 text-xs font-mono bg-[var(--bg-raised)] text-[var(--text-primary)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] rounded-[var(--radius-control)] cursor-pointer shrink-0"
                >
                  {copiedText === "secret" ? "Copied" : "Copy"}
                </button>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
                <span className="font-mono break-all">Header: X-FlowRelay-Signature: t=...,v1=...</span>
                <HoldToConfirmButton
                  label="Rotate secret"
                  armedLabel="Press again to rotate"
                  onConfirm={handleRotateSecret}
                  ariaLabel="Rotate signing secret"
                  className="px-1.5 py-0.5 text-[11px] text-[var(--status-failed)] hover:underline rounded-[var(--radius-control)] cursor-pointer shrink-0"
                />
              </div>
            </div>
          </div>

          <form
            onSubmit={handleSaveEndpoint}
            className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-panel)] p-4 space-y-3"
          >
            <h2 className="text-[13px] font-semibold tracking-tight text-[var(--text-primary)]">
              Endpoint Behavior
            </h2>

            <div>
              <label htmlFor="endpoint-settings-name" className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                Name
              </label>
              <input
                id="endpoint-settings-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-[var(--bg-inset)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-hairline)] rounded-[var(--radius-control)]"
              />
            </div>

            <div>
              <label htmlFor="endpoint-settings-description" className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                Description
              </label>
              <textarea
                id="endpoint-settings-description"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-[var(--bg-inset)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-hairline)] rounded-[var(--radius-control)]"
              />
            </div>

            <Switch
              checked={active}
              onChange={setActive}
              className="w-full"
              label={
                <span className="text-xs text-[var(--text-primary)]">
                  Endpoint active (accepts inbound webhooks)
                </span>
              }
            />

            <Switch
              checked={requireSignature}
              onChange={setRequireSignature}
              className="w-full"
              label={
                <span className="text-xs text-[var(--text-primary)]">
                  Require valid HMAC signature (reject unsigned with 401)
                </span>
              }
            />

            <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)]">
              <HoldToConfirmButton
                label="Delete Endpoint"
                armedLabel="Press again to delete"
                onConfirm={handleDeleteEndpoint}
                ariaLabel={`Delete endpoint ${endpoint.name}`}
                className="px-3 py-1.5 text-xs font-mono text-[var(--status-failed)] hover:bg-[var(--status-failed-bg)] border border-[var(--status-failed-border)] rounded-[var(--radius-control)] cursor-pointer"
              />
              <button
                type="submit"
                disabled={savingEndpoint}
                className="px-3.5 py-1.5 text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] active:bg-[var(--accent-pressed)] text-[var(--text-on-accent)] rounded-[var(--radius-control)] cursor-pointer disabled:opacity-50"
              >
                {savingEndpoint ? "Saving..." : "Save Settings"}
              </button>
            </div>
          </form>
        </section>

        <section className="lg:col-span-7 space-y-4">
          <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-panel)] overflow-hidden">
            <div className="px-4 py-2.5 bg-[var(--bg-raised)] border-b border-[var(--border-hairline)] flex items-center justify-between">
              <h2 className="text-[13px] font-semibold tracking-tight text-[var(--text-primary)]">
                Destinations &amp; Routing Rules ({endpoint.destinations.length})
              </h2>
            </div>

            {endpoint.destinations.length === 0 ? (
              <div className="p-4 text-xs text-[var(--text-secondary)]">
                No destinations configured yet. Add one below to forward incoming events.
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)]">
                {endpoint.destinations.map((dest) => {
                  const headers = parseCustomHeaders(dest.customHeadersJson);
                  const rules = parseFilterRules(dest.filterRulesJson);
                  const mappings = parseFieldMappings(dest.fieldMapJson);
                  return (
                    <div key={dest.id} className="p-4 space-y-2.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-semibold text-[var(--text-primary)]">
                              {dest.name}
                            </span>
                            <StatusBadge status={dest.active ? "ACTIVE" : "PAUSED"} />
                            {dest.isSimulated && (
                              <span className="px-1.5 py-0.5 text-[10px] font-mono bg-[var(--status-retrying-bg)] text-[var(--status-retrying)] border border-[var(--status-retrying-border)] rounded-[var(--radius-chip)]">
                                LOCAL SIM
                              </span>
                            )}
                          </div>
                          <div className="mt-1.5 flex items-center gap-2 text-[11px] font-mono text-[var(--text-secondary)]">
                            <span aria-hidden="true" className="inline-flex items-center gap-1 shrink-0">
                              <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
                              <span className="w-6 h-px bg-[var(--border-strong)]" />
                              <span className="w-1.5 h-1.5 rounded-full border border-[var(--text-muted)]" />
                            </span>
                            <span className="break-all">POST {dest.url}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <Switch
                            checked={dest.active}
                            onChange={() => void handleToggleDestination(dest)}
                            ariaLabel={`${dest.name} active`}
                            label={
                              <span className="text-[11px] font-mono text-[var(--text-secondary)]">
                                {dest.active ? "Active" : "Paused"}
                              </span>
                            }
                          />
                          <HoldToConfirmButton
                            label="Remove"
                            armedLabel="Confirm remove"
                            onConfirm={() => void handleDeleteDestination(dest.id)}
                            ariaLabel={`Remove destination ${dest.name}`}
                            className="px-2.5 py-1 text-[11px] font-mono text-[var(--status-failed)] border border-[var(--status-failed-border)] hover:bg-[var(--status-failed-bg)] rounded-[var(--radius-control)] cursor-pointer"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[11px] font-mono bg-[var(--bg-inset)] border-y border-[var(--border-hairline)] px-3 py-2.5 -mx-1">
                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">RETRY &amp; TIMEOUT</div>
                          <div className="text-[var(--text-primary)] mt-0.5">
                            max {dest.maxAttempts} attempts · {dest.timeoutMs}ms
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">FILTER RULES</div>
                          <div className="text-[var(--text-primary)] mt-0.5 break-words">
                            {rules.length === 0
                              ? "Forward all events"
                              : rules
                                  .map((r) => `${r.field} ${r.operator} ${r.value ?? ""}`)
                                  .join(" AND ")}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">FIELD MAPPING ({dest.mapMode})</div>
                          <div className="text-[var(--text-primary)] mt-0.5 break-words">
                            {mappings.length === 0
                              ? "Pass-through payload"
                              : mappings
                                  .map((m) => `${m.sourcePath} -> ${m.targetKey}`)
                                  .join(", ")}
                          </div>
                        </div>
                      </div>

                      {Object.keys(headers).length > 0 && (
                        <div className="text-[11px] font-mono text-[var(--text-secondary)] break-all">
                          Added headers:{" "}
                          {Object.entries(headers)
                            .map(([k, v]) => `${k}: ${v}`)
                            .join(" | ")}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <form
            onSubmit={handleAddDestination}
            className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[var(--radius-panel)] p-4 space-y-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[13px] font-semibold tracking-tight text-[var(--text-primary)]">
                Add Destination
              </h2>
              <span className="text-[11px] font-mono text-[var(--text-muted)]">
                SSRF guard validates URL &amp; DNS before saving
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label htmlFor="dest-name" className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                  Destination name
                </label>
                <input
                  id="dest-name"
                  type="text"
                  required
                  value={destName}
                  onChange={(e) => setDestName(e.target.value)}
                  placeholder="Warehouse Sync"
                  className="w-full px-2.5 py-1.5 text-xs bg-[var(--bg-inset)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-hairline)] rounded-[var(--radius-control)]"
                />
              </div>
              <div>
                <label htmlFor="dest-url" className="block text-xs font-medium text-[var(--text-primary)] mb-1">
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
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-[var(--bg-inset)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-hairline)] rounded-[var(--radius-control)]"
                />
                <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                  https:// is added if you leave it off.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label htmlFor="dest-max-attempts" className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                  Max attempts
                </label>
                <input
                  id="dest-max-attempts"
                  type="number"
                  min={1}
                  max={8}
                  value={destMaxAttempts}
                  onChange={(e) => setDestMaxAttempts(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-[var(--bg-inset)] text-[var(--text-primary)] border border-[var(--border-hairline)] rounded-[var(--radius-control)]"
                />
              </div>
              <div>
                <label htmlFor="dest-timeout-ms" className="block text-xs font-medium text-[var(--text-primary)] mb-1">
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
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-[var(--bg-inset)] text-[var(--text-primary)] border border-[var(--border-hairline)] rounded-[var(--radius-control)]"
                />
              </div>
              <div>
                <label htmlFor="dest-map-mode" className="block text-xs font-medium text-[var(--text-primary)] mb-1">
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
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-[var(--bg-inset)] text-[var(--text-primary)] border border-[var(--border-hairline)] rounded-[var(--radius-control)]"
                >
                  <option value="MERGE">MERGE (original + mapped)</option>
                  <option value="MAPPED_ONLY">MAPPED_ONLY (mapped keys only)</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="dest-headers-json" className="block text-xs font-medium text-[var(--text-primary)] mb-1">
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
                className={`w-full px-2.5 py-1.5 text-xs font-mono bg-[var(--bg-inset)] text-[var(--text-primary)] border rounded-[var(--radius-control)] ${
                  headersError
                    ? "border-[var(--status-failed)] "
                    : "border-[var(--border-hairline)]"
                }`}
              />
              {headersError ? (
                <p
                  id="dest-headers-error"
                  role="alert"
                  className="mt-1 text-xs text-[var(--status-failed)]"
                >
                  {headersError}
                </p>
              ) : (
                <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                  JSON object, or one Name: value per line.
                </p>
              )}
            </div>

            <div className="space-y-2 border-t border-[var(--border-hairline)] pt-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--text-primary)]">
                  Filter Rules (optional, all rules must match)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setFilterRules((prev) => [
                      ...prev,
                      { field: "", operator: "equals", value: "" },
                    ])
                  }
                  className="text-xs font-mono text-[var(--text-secondary)] hover:text-[var(--accent)] hover:underline cursor-pointer shrink-0"
                >
                  + Add filter rule
                </button>
              </div>
              {filterRules.map((rule, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-1.5 sm:gap-2 items-center">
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
                    className="col-span-4 min-w-0 px-2 py-1 text-xs font-mono bg-[var(--bg-inset)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-hairline)] rounded-[var(--radius-control)]"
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
                    className="col-span-3 min-w-0 px-2 py-1 text-xs font-mono bg-[var(--bg-inset)] text-[var(--text-primary)] border border-[var(--border-hairline)] rounded-[var(--radius-control)]"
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
                    className="col-span-4 min-w-0 px-2 py-1 text-xs font-mono bg-[var(--bg-inset)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-hairline)] rounded-[var(--radius-control)] disabled:bg-[var(--bg-raised)] disabled:text-[var(--text-muted)]"
                  />
                  <button
                    type="button"
                    aria-label={`Remove filter rule ${idx + 1}`}
                    onClick={() =>
                      setFilterRules((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="col-span-1 text-xs font-mono text-[var(--status-failed)] cursor-pointer"
                  >
                    x
                  </button>
                </div>
              ))}
            </div>

            <div className="space-y-2 border-t border-[var(--border-hairline)] pt-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--text-primary)]">
                  Field Mappings (optional JSON path -&gt; target key)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setFieldMappings((prev) => [
                      ...prev,
                      { sourcePath: "", targetKey: "" },
                    ])
                  }
                  className="text-xs font-mono text-[var(--text-secondary)] hover:text-[var(--accent)] hover:underline cursor-pointer shrink-0"
                >
                  + Add field mapping
                </button>
              </div>
              {fieldMappings.map((mapping, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-1.5 sm:gap-2 items-center">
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
                    className="col-span-5 min-w-0 px-2 py-1 text-xs font-mono bg-[var(--bg-inset)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-hairline)] rounded-[var(--radius-control)]"
                  />
                  <span className="col-span-1 text-center text-xs font-mono text-[var(--text-muted)]">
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
                    className="col-span-5 min-w-0 px-2 py-1 text-xs font-mono bg-[var(--bg-inset)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-hairline)] rounded-[var(--radius-control)]"
                  />
                  <button
                    type="button"
                    aria-label={`Remove field mapping ${idx + 1}`}
                    onClick={() =>
                      setFieldMappings((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="col-span-1 text-xs font-mono text-[var(--status-failed)] cursor-pointer"
                  >
                    x
                  </button>
                </div>
              ))}
            </div>

            <button
              type="submit"
              disabled={addingDest}
              className="px-4 py-2 text-xs font-medium bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--bg-canvas)] rounded-[var(--radius-control)] cursor-pointer disabled:opacity-50"
            >
              {addingDest ? "Validating & Adding..." : "Add Destination"}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
