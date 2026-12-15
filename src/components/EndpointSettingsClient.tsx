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
import { StatusBadge } from "./StatusBadge";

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

    let parsedHeaders: Record<string, string> = {};
    try {
      const raw = JSON.parse(destHeadersJson || "{}");
      if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
        setNotice({ type: "err", text: "Custom headers must be a JSON object." });
        return;
      }
      parsedHeaders = raw as Record<string, string>;
    } catch {
      setNotice({ type: "err", text: "Custom headers JSON is not valid JSON." });
      return;
    }

    setAddingDest(true);
    try {
      const res = await fetch(`/api/endpoints/${endpoint.id}/destinations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: destName,
          url: destUrl,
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
          <div className="flex items-center gap-2 text-xs text-[#535865]">
            <Link href="/endpoints" className="text-[#0f766e] hover:underline">
              Endpoints
            </Link>
            <span>/</span>
            <span className="font-mono">{endpoint.slug}</span>
          </div>
          <div className="mt-1 flex items-center gap-2.5">
            <h1 className="text-lg font-semibold tracking-tight text-[#16181d]">
              {endpoint.name} Settings
            </h1>
            <StatusBadge status={endpoint.active ? "ACTIVE" : "PAUSED"} />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/test-sender"
            className="px-3 py-1.5 text-xs font-medium bg-[#0f766e] hover:bg-[#0c625b] text-[#ffffff] rounded-[3px]"
          >
            Test This Endpoint
          </Link>
        </div>
      </div>

      {notice && (
        <div
          className={`px-3.5 py-2.5 text-xs border rounded-[4px] ${
            notice.type === "ok"
              ? "bg-[#f0fdf4] text-[#166534] border-[#bbf7d0]"
              : "bg-[#fef2f2] text-[#991b1b] border-[#fecaca]"
          }`}
        >
          {notice.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <section className="lg:col-span-5 space-y-4">
          <div className="bg-[#ffffff] border border-[#dcdcd6] rounded-[4px] p-4 space-y-3">
            <h2 className="text-xs font-mono font-semibold uppercase text-[#16181d]">
              Ingest URL &amp; Signing Secret
            </h2>

            <div>
              <div className="text-[11px] font-mono text-[#707684] mb-1">
                INBOUND POST PATH
              </div>
              <div className="flex items-center gap-2">
                <code className="flex-1 px-2.5 py-1.5 text-xs font-mono bg-[#f9f9f6] border border-[#dcdcd6] rounded-[3px] truncate">
                  /api/ingest/{endpoint.slug}
                </code>
                <button
                  type="button"
                  onClick={() =>
                    void copyValue("url", `/api/ingest/${endpoint.slug}`)
                  }
                  className="px-2.5 py-1.5 text-xs bg-[#ffffff] border border-[#dcdcd6] hover:border-[#c4c4bc] rounded-[3px] cursor-pointer"
                >
                  {copiedText === "url" ? "Copied" : "Copy"}
                </button>
              </div>
            </div>

            <div>
              <div className="text-[11px] font-mono text-[#707684] mb-1">
                HMAC-SHA256 SIGNING SECRET
              </div>
              <div className="flex items-center gap-2">
                <code className="flex-1 px-2.5 py-1.5 text-xs font-mono bg-[#f9f9f6] border border-[#dcdcd6] rounded-[3px] truncate">
                  {revealSecret ? endpoint.signingSecret : maskedSecret}
                </code>
                <button
                  type="button"
                  onClick={() => setRevealSecret((v) => !v)}
                  className="px-2.5 py-1.5 text-xs bg-[#ffffff] border border-[#dcdcd6] rounded-[3px] cursor-pointer"
                >
                  {revealSecret ? "Hide" : "Reveal"}
                </button>
                <button
                  type="button"
                  onClick={() => void copyValue("secret", endpoint.signingSecret)}
                  className="px-2.5 py-1.5 text-xs bg-[#ffffff] border border-[#dcdcd6] rounded-[3px] cursor-pointer"
                >
                  {copiedText === "secret" ? "Copied" : "Copy"}
                </button>
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-[#535865]">
                <span>Header: X-FlowRelay-Signature: t=...,v1=...</span>
                <button
                  type="button"
                  onClick={handleRotateSecret}
                  className="text-[#991b1b] hover:underline cursor-pointer"
                >
                  Rotate secret
                </button>
              </div>
            </div>
          </div>

          <form
            onSubmit={handleSaveEndpoint}
            className="bg-[#ffffff] border border-[#dcdcd6] rounded-[4px] p-4 space-y-3"
          >
            <h2 className="text-xs font-mono font-semibold uppercase text-[#16181d]">
              Endpoint Behavior
            </h2>

            <div>
              <label className="block text-xs font-medium text-[#16181d] mb-1">
                Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-[#ffffff] border border-[#dcdcd6] rounded-[3px]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#16181d] mb-1">
                Description
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-[#ffffff] border border-[#dcdcd6] rounded-[3px]"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-[#16181d] cursor-pointer">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="accent-[#0f766e]"
              />
              <span>Endpoint active (accepts inbound webhooks)</span>
            </label>

            <label className="flex items-center gap-2 text-xs text-[#16181d] cursor-pointer">
              <input
                type="checkbox"
                checked={requireSignature}
                onChange={(e) => setRequireSignature(e.target.checked)}
                className="accent-[#0f766e]"
              />
              <span>Require valid HMAC signature (reject unsigned with 401)</span>
            </label>

            <div className="pt-2 flex items-center justify-between gap-2 border-t border-[#ecece6]">
              <button
                type="button"
                onClick={handleDeleteEndpoint}
                className="px-3 py-1.5 text-xs text-[#991b1b] hover:bg-[#fef2f2] border border-[#fecaca] rounded-[3px] cursor-pointer"
              >
                Delete Endpoint
              </button>
              <button
                type="submit"
                disabled={savingEndpoint}
                className="px-3.5 py-1.5 text-xs font-medium bg-[#16181d] hover:bg-[#2a2e37] text-[#ffffff] rounded-[3px] cursor-pointer disabled:opacity-50"
              >
                {savingEndpoint ? "Saving..." : "Save Settings"}
              </button>
            </div>
          </form>
        </section>

        <section className="lg:col-span-7 space-y-4">
          <div className="bg-[#ffffff] border border-[#dcdcd6] rounded-[4px] overflow-hidden">
            <div className="px-4 py-2.5 bg-[#f9f9f6] border-b border-[#dcdcd6] flex items-center justify-between">
              <h2 className="text-xs font-mono font-semibold uppercase text-[#16181d]">
                Destinations &amp; Routing Rules ({endpoint.destinations.length})
              </h2>
            </div>

            {endpoint.destinations.length === 0 ? (
              <div className="p-4 text-xs text-[#535865]">
                No destinations configured yet. Add one below to forward incoming events.
              </div>
            ) : (
              <div className="divide-y divide-[#dcdcd6]">
                {endpoint.destinations.map((dest) => {
                  const headers = parseCustomHeaders(dest.customHeadersJson);
                  const rules = parseFilterRules(dest.filterRulesJson);
                  const mappings = parseFieldMappings(dest.fieldMapJson);
                  return (
                    <div key={dest.id} className="p-4 space-y-2.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-semibold text-[#16181d]">
                              {dest.name}
                            </span>
                            <StatusBadge status={dest.active ? "ACTIVE" : "PAUSED"} />
                            {dest.isSimulated && (
                              <span className="px-1.5 py-0.5 text-[10px] font-mono bg-[#fffbeb] text-[#92400e] border border-[#fde68a] rounded-[3px]">
                                LOCAL SIM
                              </span>
                            )}
                          </div>
                          <div className="mt-1 text-[11px] font-mono text-[#0f766e] break-all">
                            POST {dest.url}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleToggleDestination(dest)}
                            className="px-2.5 py-1 text-[11px] font-medium bg-[#ffffff] border border-[#dcdcd6] rounded-[3px] cursor-pointer"
                          >
                            {dest.active ? "Pause" : "Resume"}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteDestination(dest.id)}
                            className="px-2.5 py-1 text-[11px] text-[#991b1b] border border-[#fecaca] hover:bg-[#fef2f2] rounded-[3px] cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px] font-mono bg-[#f9f9f6] border border-[#ecece6] p-2.5 rounded-[3px]">
                        <div>
                          <div className="text-[#707684]">RETRY &amp; TIMEOUT</div>
                          <div className="text-[#16181d] mt-0.5">
                            max {dest.maxAttempts} attempts · {dest.timeoutMs}ms
                          </div>
                        </div>
                        <div>
                          <div className="text-[#707684]">FILTER RULES</div>
                          <div className="text-[#16181d] mt-0.5">
                            {rules.length === 0
                              ? "Forward all events"
                              : rules
                                  .map((r) => `${r.field} ${r.operator} ${r.value ?? ""}`)
                                  .join(" AND ")}
                          </div>
                        </div>
                        <div>
                          <div className="text-[#707684]">FIELD MAPPING ({dest.mapMode})</div>
                          <div className="text-[#16181d] mt-0.5">
                            {mappings.length === 0
                              ? "Pass-through payload"
                              : mappings
                                  .map((m) => `${m.sourcePath} -> ${m.targetKey}`)
                                  .join(", ")}
                          </div>
                        </div>
                      </div>

                      {Object.keys(headers).length > 0 && (
                        <div className="text-[11px] font-mono text-[#535865]">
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
            className="bg-[#ffffff] border border-[#dcdcd6] rounded-[4px] p-4 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-mono font-semibold uppercase text-[#16181d]">
                Add Destination
              </h2>
              <span className="text-[11px] text-[#535865]">
                SSRF guard validates URL &amp; DNS before saving
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#16181d] mb-1">
                  Destination name
                </label>
                <input
                  type="text"
                  required
                  value={destName}
                  onChange={(e) => setDestName(e.target.value)}
                  placeholder="Warehouse Sync"
                  className="w-full px-2.5 py-1.5 text-xs bg-[#ffffff] border border-[#dcdcd6] rounded-[3px]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#16181d] mb-1">
                  Target URL
                </label>
                <input
                  type="url"
                  required
                  value={destUrl}
                  onChange={(e) => setDestUrl(e.target.value)}
                  placeholder="https://hooks.partner.example/inbound"
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#ffffff] border border-[#dcdcd6] rounded-[3px]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#16181d] mb-1">
                  Max attempts
                </label>
                <input
                  type="number"
                  min={1}
                  max={8}
                  value={destMaxAttempts}
                  onChange={(e) => setDestMaxAttempts(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#ffffff] border border-[#dcdcd6] rounded-[3px]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#16181d] mb-1">
                  Timeout (ms)
                </label>
                <input
                  type="number"
                  min={500}
                  max={15000}
                  step={500}
                  value={destTimeoutMs}
                  onChange={(e) => setDestTimeoutMs(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#ffffff] border border-[#dcdcd6] rounded-[3px]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#16181d] mb-1">
                  Field map mode
                </label>
                <select
                  value={destMapMode}
                  onChange={(e) =>
                    setDestMapMode(
                      e.target.value === "MAPPED_ONLY" ? "MAPPED_ONLY" : "MERGE"
                    )
                  }
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#ffffff] border border-[#dcdcd6] rounded-[3px]"
                >
                  <option value="MERGE">MERGE (original + mapped)</option>
                  <option value="MAPPED_ONLY">MAPPED_ONLY (mapped keys only)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#16181d] mb-1">
                Custom outbound headers (JSON)
              </label>
              <textarea
                rows={3}
                value={destHeadersJson}
                onChange={(e) => setDestHeadersJson(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#ffffff] border border-[#dcdcd6] rounded-[3px]"
              />
            </div>

            <div className="space-y-2 border-t border-[#ecece6] pt-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#16181d]">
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
                  className="text-xs text-[#0f766e] hover:underline cursor-pointer"
                >
                  + Add filter rule
                </button>
              </div>
              {filterRules.map((rule, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    placeholder="event"
                    value={rule.field}
                    onChange={(e) =>
                      setFilterRules((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, field: e.target.value } : r))
                      )
                    }
                    className="col-span-4 px-2 py-1 text-xs font-mono border border-[#dcdcd6] rounded-[3px]"
                  />
                  <select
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
                    className="col-span-3 px-2 py-1 text-xs font-mono border border-[#dcdcd6] rounded-[3px]"
                  >
                    <option value="equals">equals</option>
                    <option value="not_equals">not_equals</option>
                    <option value="contains">contains</option>
                    <option value="exists">exists</option>
                  </select>
                  <input
                    type="text"
                    placeholder="order.placed"
                    value={rule.value ?? ""}
                    disabled={rule.operator === "exists"}
                    onChange={(e) =>
                      setFilterRules((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, value: e.target.value } : r))
                      )
                    }
                    className="col-span-4 px-2 py-1 text-xs font-mono border border-[#dcdcd6] rounded-[3px] disabled:bg-[#f4f4f1]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setFilterRules((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="col-span-1 text-xs text-[#991b1b] cursor-pointer"
                  >
                    x
                  </button>
                </div>
              ))}
            </div>

            <div className="space-y-2 border-t border-[#ecece6] pt-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#16181d]">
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
                  className="text-xs text-[#0f766e] hover:underline cursor-pointer"
                >
                  + Add field mapping
                </button>
              </div>
              {fieldMappings.map((mapping, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    placeholder="order.id"
                    value={mapping.sourcePath}
                    onChange={(e) =>
                      setFieldMappings((prev) =>
                        prev.map((m, i) =>
                          i === idx ? { ...m, sourcePath: e.target.value } : m
                        )
                      )
                    }
                    className="col-span-5 px-2 py-1 text-xs font-mono border border-[#dcdcd6] rounded-[3px]"
                  />
                  <span className="col-span-1 text-center text-xs font-mono text-[#707684]">
                    -&gt;
                  </span>
                  <input
                    type="text"
                    placeholder="reference_id"
                    value={mapping.targetKey}
                    onChange={(e) =>
                      setFieldMappings((prev) =>
                        prev.map((m, i) =>
                          i === idx ? { ...m, targetKey: e.target.value } : m
                        )
                      )
                    }
                    className="col-span-5 px-2 py-1 text-xs font-mono border border-[#dcdcd6] rounded-[3px]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setFieldMappings((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="col-span-1 text-xs text-[#991b1b] cursor-pointer"
                  >
                    x
                  </button>
                </div>
              ))}
            </div>

            <button
              type="submit"
              disabled={addingDest}
              className="px-4 py-2 text-xs font-medium bg-[#0f766e] hover:bg-[#0c625b] text-[#ffffff] rounded-[3px] cursor-pointer disabled:opacity-50"
            >
              {addingDest ? "Validating & Adding..." : "Add Destination"}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
