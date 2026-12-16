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
          <div className="flex items-center gap-2 text-xs text-[#9aa294]">
            <Link href="/endpoints" className="text-[#b7e04a] hover:text-[#c9ec6d] hover:underline">
              Endpoints
            </Link>
            <span>/</span>
            <span className="font-mono">{endpoint.slug}</span>
          </div>
          <div className="mt-1 flex items-center gap-2.5 flex-wrap">
            <h1 className="text-lg font-semibold tracking-tight text-[#e8eae4]">
              {endpoint.name} Settings
            </h1>
            <StatusBadge status={endpoint.active ? "ACTIVE" : "PAUSED"} />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/test-sender"
            className="px-2.5 py-1.5 text-xs font-mono bg-[#111411] text-[#e8eae4] border border-[#262b26] hover:border-[#3a403a] rounded-[3px]"
          >
            Test This Endpoint
          </Link>
        </div>
      </div>

      {notice && (
        <div
          className={`px-3.5 py-2.5 text-xs border rounded-[4px] ${
            notice.type === "ok"
              ? "bg-[#10241a] text-[#4ade80] border-[#1f4d2e]"
              : "bg-[#2b1414] text-[#f87171] border-[#5c2424]"
          }`}
        >
          {notice.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <section className="lg:col-span-5 space-y-4">
          <div className="bg-[#111411] border border-[#262b26] rounded-[4px] p-4 space-y-3">
            <h2 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#e8eae4]">
              Ingest URL &amp; Signing Secret
            </h2>

            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-[#7c8378] mb-1">
                INBOUND POST PATH
              </div>
              <div className="flex items-center gap-2">
                <code className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono bg-[#0d0f0d] text-[#e8eae4] border border-[#262b26] rounded-[3px] truncate">
                  /api/ingest/{endpoint.slug}
                </code>
                <button
                  type="button"
                  onClick={() =>
                    void copyValue("url", `/api/ingest/${endpoint.slug}`)
                  }
                  className="px-2.5 py-1.5 text-xs font-mono bg-[#151815] text-[#e8eae4] border border-[#262b26] hover:border-[#3a403a] rounded-[3px] cursor-pointer shrink-0"
                >
                  {copiedText === "url" ? "Copied" : "Copy"}
                </button>
              </div>
            </div>

            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-[#7c8378] mb-1">
                HMAC-SHA256 SIGNING SECRET
              </div>
              <div className="flex items-center gap-2">
                <code className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono bg-[#0d0f0d] text-[#e8eae4] border border-[#262b26] rounded-[3px] truncate">
                  {revealSecret ? endpoint.signingSecret : maskedSecret}
                </code>
                <button
                  type="button"
                  onClick={() => setRevealSecret((v) => !v)}
                  className="px-2.5 py-1.5 text-xs font-mono bg-[#151815] text-[#e8eae4] border border-[#262b26] hover:border-[#3a403a] rounded-[3px] cursor-pointer shrink-0"
                >
                  {revealSecret ? "Hide" : "Reveal"}
                </button>
                <button
                  type="button"
                  onClick={() => void copyValue("secret", endpoint.signingSecret)}
                  className="px-2.5 py-1.5 text-xs font-mono bg-[#151815] text-[#e8eae4] border border-[#262b26] hover:border-[#3a403a] rounded-[3px] cursor-pointer shrink-0"
                >
                  {copiedText === "secret" ? "Copied" : "Copy"}
                </button>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9aa294]">
                <span className="font-mono break-all">Header: X-FlowRelay-Signature: t=...,v1=...</span>
                <HoldToConfirmButton
                  label="Rotate secret"
                  armedLabel="Press again to rotate"
                  onConfirm={handleRotateSecret}
                  ariaLabel="Rotate signing secret"
                  className="px-1.5 py-0.5 text-[11px] text-[#f87171] hover:underline rounded-[3px] cursor-pointer shrink-0"
                />
              </div>
            </div>
          </div>

          <form
            onSubmit={handleSaveEndpoint}
            className="bg-[#111411] border border-[#262b26] rounded-[4px] p-4 space-y-3"
          >
            <h2 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#e8eae4]">
              Endpoint Behavior
            </h2>

            <div>
              <label htmlFor="endpoint-settings-name" className="block text-xs font-medium text-[#e8eae4] mb-1">
                Name
              </label>
              <input
                id="endpoint-settings-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-[#0d0f0d] text-[#e8eae4] placeholder:text-[#7c8378] border border-[#262b26] focus:border-[#b7e04a] focus:outline-none rounded-[3px]"
              />
            </div>

            <div>
              <label htmlFor="endpoint-settings-description" className="block text-xs font-medium text-[#e8eae4] mb-1">
                Description
              </label>
              <textarea
                id="endpoint-settings-description"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-[#0d0f0d] text-[#e8eae4] placeholder:text-[#7c8378] border border-[#262b26] focus:border-[#b7e04a] focus:outline-none rounded-[3px]"
              />
            </div>

            <Switch
              checked={active}
              onChange={setActive}
              className="w-full"
              label={
                <span className="text-xs text-[#e8eae4]">
                  Endpoint active (accepts inbound webhooks)
                </span>
              }
            />

            <Switch
              checked={requireSignature}
              onChange={setRequireSignature}
              className="w-full"
              label={
                <span className="text-xs text-[#e8eae4]">
                  Require valid HMAC signature (reject unsigned with 401)
                </span>
              }
            />

            <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#1d211d]">
              <HoldToConfirmButton
                label="Delete Endpoint"
                armedLabel="Press again to delete"
                onConfirm={handleDeleteEndpoint}
                ariaLabel={`Delete endpoint ${endpoint.name}`}
                className="px-3 py-1.5 text-xs font-mono text-[#f87171] hover:bg-[#2b1414] border border-[#5c2424] rounded-[3px] cursor-pointer"
              />
              <button
                type="submit"
                disabled={savingEndpoint}
                className="px-3.5 py-1.5 text-xs font-medium bg-[#e8eae4] hover:bg-[#d5d8d0] text-[#0a0c0a] rounded-[3px] cursor-pointer disabled:opacity-50"
              >
                {savingEndpoint ? "Saving..." : "Save Settings"}
              </button>
            </div>
          </form>
        </section>

        <section className="lg:col-span-7 space-y-4">
          <div className="bg-[#111411] border border-[#262b26] rounded-[4px] overflow-hidden">
            <div className="px-4 py-2.5 bg-[#151815] border-b border-[#262b26] flex items-center justify-between">
              <h2 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#e8eae4]">
                Destinations &amp; Routing Rules ({endpoint.destinations.length})
              </h2>
            </div>

            {endpoint.destinations.length === 0 ? (
              <div className="p-4 text-xs text-[#9aa294]">
                No destinations configured yet. Add one below to forward incoming events.
              </div>
            ) : (
              <div className="divide-y divide-[#262b26]">
                {endpoint.destinations.map((dest) => {
                  const headers = parseCustomHeaders(dest.customHeadersJson);
                  const rules = parseFilterRules(dest.filterRulesJson);
                  const mappings = parseFieldMappings(dest.fieldMapJson);
                  return (
                    <div key={dest.id} className="p-4 space-y-2.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-semibold text-[#e8eae4]">
                              {dest.name}
                            </span>
                            <StatusBadge status={dest.active ? "ACTIVE" : "PAUSED"} />
                            {dest.isSimulated && (
                              <span className="px-1.5 py-0.5 text-[10px] font-mono bg-[#2a2110] text-[#fbbf24] border border-[#57451a] rounded-[2px]">
                                LOCAL SIM
                              </span>
                            )}
                          </div>
                          <div className="mt-1 text-[11px] font-mono text-[#a7ada3] break-all">
                            POST {dest.url}
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <Switch
                            checked={dest.active}
                            onChange={() => void handleToggleDestination(dest)}
                            ariaLabel={`${dest.name} active`}
                            label={
                              <span className="text-[11px] font-mono text-[#a7ada3]">
                                {dest.active ? "Active" : "Paused"}
                              </span>
                            }
                          />
                          <HoldToConfirmButton
                            label="Remove"
                            armedLabel="Confirm remove"
                            onConfirm={() => void handleDeleteDestination(dest.id)}
                            ariaLabel={`Remove destination ${dest.name}`}
                            className="px-2.5 py-1 text-[11px] font-mono text-[#f87171] border border-[#5c2424] hover:bg-[#2b1414] rounded-[3px] cursor-pointer"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px] font-mono bg-[#151815] border border-[#1d211d] p-2.5 rounded-[3px]">
                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-[#7c8378]">RETRY &amp; TIMEOUT</div>
                          <div className="text-[#e8eae4] mt-0.5">
                            max {dest.maxAttempts} attempts · {dest.timeoutMs}ms
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-[#7c8378]">FILTER RULES</div>
                          <div className="text-[#e8eae4] mt-0.5 break-words">
                            {rules.length === 0
                              ? "Forward all events"
                              : rules
                                  .map((r) => `${r.field} ${r.operator} ${r.value ?? ""}`)
                                  .join(" AND ")}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-[#7c8378]">FIELD MAPPING ({dest.mapMode})</div>
                          <div className="text-[#e8eae4] mt-0.5 break-words">
                            {mappings.length === 0
                              ? "Pass-through payload"
                              : mappings
                                  .map((m) => `${m.sourcePath} -> ${m.targetKey}`)
                                  .join(", ")}
                          </div>
                        </div>
                      </div>

                      {Object.keys(headers).length > 0 && (
                        <div className="text-[11px] font-mono text-[#9aa294] break-all">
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
            className="bg-[#111411] border border-[#262b26] rounded-[4px] p-4 space-y-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#e8eae4]">
                Add Destination
              </h2>
              <span className="text-[11px] font-mono text-[#7c8378]">
                SSRF guard validates URL &amp; DNS before saving
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label htmlFor="dest-name" className="block text-xs font-medium text-[#e8eae4] mb-1">
                  Destination name
                </label>
                <input
                  id="dest-name"
                  type="text"
                  required
                  value={destName}
                  onChange={(e) => setDestName(e.target.value)}
                  placeholder="Warehouse Sync"
                  className="w-full px-2.5 py-1.5 text-xs bg-[#0d0f0d] text-[#e8eae4] placeholder:text-[#7c8378] border border-[#262b26] focus:border-[#b7e04a] focus:outline-none rounded-[3px]"
                />
              </div>
              <div>
                <label htmlFor="dest-url" className="block text-xs font-medium text-[#e8eae4] mb-1">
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
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#0d0f0d] text-[#e8eae4] placeholder:text-[#7c8378] border border-[#262b26] focus:border-[#b7e04a] focus:outline-none rounded-[3px]"
                />
                <p className="mt-1 text-[11px] text-[#7c8378]">
                  https:// is added if you leave it off.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label htmlFor="dest-max-attempts" className="block text-xs font-medium text-[#e8eae4] mb-1">
                  Max attempts
                </label>
                <input
                  id="dest-max-attempts"
                  type="number"
                  min={1}
                  max={8}
                  value={destMaxAttempts}
                  onChange={(e) => setDestMaxAttempts(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#0d0f0d] text-[#e8eae4] border border-[#262b26] focus:border-[#b7e04a] focus:outline-none rounded-[3px]"
                />
              </div>
              <div>
                <label htmlFor="dest-timeout-ms" className="block text-xs font-medium text-[#e8eae4] mb-1">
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
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#0d0f0d] text-[#e8eae4] border border-[#262b26] focus:border-[#b7e04a] focus:outline-none rounded-[3px]"
                />
              </div>
              <div>
                <label htmlFor="dest-map-mode" className="block text-xs font-medium text-[#e8eae4] mb-1">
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
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#0d0f0d] text-[#e8eae4] border border-[#262b26] focus:border-[#b7e04a] focus:outline-none rounded-[3px]"
                >
                  <option value="MERGE">MERGE (original + mapped)</option>
                  <option value="MAPPED_ONLY">MAPPED_ONLY (mapped keys only)</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="dest-headers-json" className="block text-xs font-medium text-[#e8eae4] mb-1">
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
                className={`w-full px-2.5 py-1.5 text-xs font-mono bg-[#0d0f0d] text-[#e8eae4] border focus:outline-none rounded-[3px] ${
                  headersError
                    ? "border-[#f87171] focus:border-[#f87171]"
                    : "border-[#262b26] focus:border-[#b7e04a]"
                }`}
              />
              {headersError ? (
                <p
                  id="dest-headers-error"
                  role="alert"
                  className="mt-1 text-xs text-[#f87171]"
                >
                  {headersError}
                </p>
              ) : (
                <p className="mt-1 text-[11px] text-[#7c8378]">
                  JSON object, or one Name: value per line.
                </p>
              )}
            </div>

            <div className="space-y-2 border-t border-[#1d211d] pt-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#e8eae4]">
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
                  className="text-xs font-mono text-[#b7e04a] hover:text-[#c9ec6d] hover:underline cursor-pointer shrink-0"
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
                    className="col-span-4 min-w-0 px-2 py-1 text-xs font-mono bg-[#0d0f0d] text-[#e8eae4] placeholder:text-[#7c8378] border border-[#262b26] focus:border-[#b7e04a] focus:outline-none rounded-[3px]"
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
                    className="col-span-3 min-w-0 px-2 py-1 text-xs font-mono bg-[#0d0f0d] text-[#e8eae4] border border-[#262b26] focus:border-[#b7e04a] focus:outline-none rounded-[3px]"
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
                    className="col-span-4 min-w-0 px-2 py-1 text-xs font-mono bg-[#0d0f0d] text-[#e8eae4] placeholder:text-[#7c8378] border border-[#262b26] focus:border-[#b7e04a] focus:outline-none rounded-[3px] disabled:bg-[#151815] disabled:text-[#7c8378]"
                  />
                  <button
                    type="button"
                    aria-label={`Remove filter rule ${idx + 1}`}
                    onClick={() =>
                      setFilterRules((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="col-span-1 text-xs font-mono text-[#f87171] cursor-pointer"
                  >
                    x
                  </button>
                </div>
              ))}
            </div>

            <div className="space-y-2 border-t border-[#1d211d] pt-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#e8eae4]">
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
                  className="text-xs font-mono text-[#b7e04a] hover:text-[#c9ec6d] hover:underline cursor-pointer shrink-0"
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
                    className="col-span-5 min-w-0 px-2 py-1 text-xs font-mono bg-[#0d0f0d] text-[#e8eae4] placeholder:text-[#7c8378] border border-[#262b26] focus:border-[#b7e04a] focus:outline-none rounded-[3px]"
                  />
                  <span className="col-span-1 text-center text-xs font-mono text-[#7c8378]">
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
                    className="col-span-5 min-w-0 px-2 py-1 text-xs font-mono bg-[#0d0f0d] text-[#e8eae4] placeholder:text-[#7c8378] border border-[#262b26] focus:border-[#b7e04a] focus:outline-none rounded-[3px]"
                  />
                  <button
                    type="button"
                    aria-label={`Remove field mapping ${idx + 1}`}
                    onClick={() =>
                      setFieldMappings((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="col-span-1 text-xs font-mono text-[#f87171] cursor-pointer"
                  >
                    x
                  </button>
                </div>
              ))}
            </div>

            <button
              type="submit"
              disabled={addingDest}
              className="px-4 py-2 text-xs font-medium bg-[#b7e04a] hover:bg-[#c9ec6d] text-[#0a0c0a] rounded-[3px] cursor-pointer disabled:opacity-50"
            >
              {addingDest ? "Validating & Adding..." : "Add Destination"}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
