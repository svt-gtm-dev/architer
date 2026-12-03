"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import {
  buildPresetScenarios,
  ScenarioPresets,
  type LockedLeadTarget,
  type PresetScenario,
} from "@/components/ingest/ScenarioPresets";
import {
  IngestResultViewer,
  type IngestSummary,
} from "@/components/ingest/IngestResultViewer";
import { CsvImportPanel } from "@/components/ingest/CsvImportPanel";
import { IntegrationSnippets } from "@/components/ingest/IntegrationSnippets";
import type {
  IngestResult,
  StagedLead,
  SuppressionEntry,
} from "@/types/architer";
import {
  Braces,
  Loader2,
  Send,
  ShieldAlert,
  Webhook,
  X,
} from "lucide-react";

export default function IngestPage() {
  const [lockedLead, setLockedLead] = useState<LockedLeadTarget | null>(null);
  const [suppressedDomain, setSuppressedDomain] = useState("acme-customer.io");
  const [jsonText, setJsonText] = useState("");
  const [hasUserEditedJson, setHasUserEditedJson] = useState(false);

  const [sendingWebhook, setSendingWebhook] = useState(false);
  const [runningScenarioId, setRunningScenarioId] = useState<string | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<IngestResult[]>([]);
  const [summary, setSummary] = useState<IngestSummary | null>(null);

  const refreshTargets = useCallback(async () => {
    try {
      const [leadsRes, suppRes] = await Promise.all([
        fetch("/api/v1/leads", { cache: "no-store" }),
        fetch("/api/v1/suppression", { cache: "no-store" }),
      ]);

      if (leadsRes.ok) {
        const leadsJson = (await leadsRes.json()) as { leads: StagedLead[] };
        const foundLocked = (leadsJson.leads ?? []).find(
          (l) => Boolean(l.fieldProvenance?.phone?.lockedByHuman) && Boolean(l.email)
        );
        if (foundLocked && foundLocked.email) {
          setLockedLead({
            fullName: foundLocked.fullName,
            email: foundLocked.email,
            phone: foundLocked.phone,
            companyName: foundLocked.companyName,
            companyDomain: foundLocked.companyDomain,
          });
        }
      }

      if (suppRes.ok) {
        const suppJson = (await suppRes.json()) as {
          entries: SuppressionEntry[];
        };
        const domainEntries = (suppJson.entries ?? []).filter(
          (e) => e.matchType === "domain"
        );
        const preferred =
          domainEntries.find((e) => e.matchValue === "acme-customer.io") ??
          domainEntries.find((e) => e.reason === "existing_customer") ??
          domainEntries[0];
        if (preferred) {
          setSuppressedDomain(preferred.matchValue);
        }
      }
    } catch {
      // Keep safe defaults if API is unavailable during SSR/initial load
    }
  }, []);

  useEffect(() => {
    void refreshTargets();
  }, [refreshTargets]);

  const scenarios = useMemo(
    () => buildPresetScenarios(lockedLead, suppressedDomain),
    [lockedLead, suppressedDomain]
  );

  useEffect(() => {
    if (!hasUserEditedJson && scenarios.length > 0 && !jsonText) {
      setJsonText(JSON.stringify(scenarios[0].payload, null, 2));
    }
  }, [scenarios, hasUserEditedJson, jsonText]);

  const executeIngest = async (rawPayload: unknown) => {
    setError(null);
    const res = await fetch("/api/v1/ingest", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(rawPayload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || `Ingest failed (${res.status})`);
    }
    setResults(data.results ?? []);
    setSummary(data.summary ?? null);
    void refreshTargets();
  };

  const handleLoadOnly = (scenario: PresetScenario) => {
    setHasUserEditedJson(true);
    setJsonText(JSON.stringify(scenario.payload, null, 2));
    setError(null);
  };

  const handleLoadAndRun = async (scenario: PresetScenario) => {
    setHasUserEditedJson(true);
    setJsonText(JSON.stringify(scenario.payload, null, 2));
    setRunningScenarioId(scenario.id);
    try {
      await executeIngest(scenario.payload);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to run test scenario"
      );
    } finally {
      setRunningScenarioId(null);
    }
  };

  const handleSendEditorPayload = async () => {
    setError(null);
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch (err) {
      setError(
        `Invalid JSON payload: ${
          err instanceof Error ? err.message : "parse error"
        }`
      );
      return;
    }

    setSendingWebhook(true);
    try {
      await executeIngest(parsed);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to send webhook payload"
      );
    } finally {
      setSendingWebhook(false);
    }
  };

  return (
    <AppShell
      title="Ingestion Hub & Gated Webhook Simulator"
      subtitle="Test Clay, Apollo, n8n, and CSV ingestion against Architer's normalization, diff-overwrite locks, and Suppression Firewall."
    >
      <div className="space-y-6">
        {error ? (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => setError(null)}
              className="text-rose-300 hover:text-white"
              aria-label="Dismiss error"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : null}

        {/* 4 Preset Test Scenarios */}
        <ScenarioPresets
          scenarios={scenarios}
          runningScenarioId={runningScenarioId}
          onLoadOnly={handleLoadOnly}
          onLoadAndRun={handleLoadAndRun}
        />

        {/* Live JSON Payload Editor + Webhook Runner */}
        <section className="rounded-xl border border-[#1F2633] bg-[#12161F] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F2633] pb-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-indigo-500/30 bg-indigo-500/10 text-indigo-400">
                <Webhook className="h-4.5 w-4.5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-100">
                  Live JSON Webhook Editor
                </h2>
                <p className="text-xs text-slate-400">
                  Edit any field or send a{" "}
                  <code className="font-mono text-slate-300">
                    {"{ source, leads: [...] }"}
                  </code>{" "}
                  batch directly to{" "}
                  <code className="font-mono text-indigo-300">
                    POST /api/v1/ingest
                  </code>
                  .
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  try {
                    const formatted = JSON.stringify(
                      JSON.parse(jsonText),
                      null,
                      2
                    );
                    setJsonText(formatted);
                  } catch {
                    setError("Cannot format invalid JSON.");
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#2C3547] bg-[#0B0D12] px-3 py-2 text-xs font-medium text-slate-300 hover:bg-[#171C28] hover:text-white"
              >
                <Braces className="h-3.5 w-3.5" />
                Format JSON
              </button>
              <button
                type="button"
                disabled={sendingWebhook || runningScenarioId !== null}
                onClick={handleSendEditorPayload}
                className="inline-flex items-center gap-2 rounded-lg bg-[#6366F1] px-4 py-2 text-xs font-semibold text-white shadow-[0_0_20px_-6px_rgba(99,102,241,0.7)] hover:bg-indigo-500 disabled:opacity-50"
              >
                {sendingWebhook ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                {sendingWebhook
                  ? "Sending Webhook..."
                  : "Send Webhook to /api/v1/ingest"}
              </button>
            </div>
          </div>

          <textarea
            value={jsonText}
            onChange={(e) => {
              setHasUserEditedJson(true);
              setJsonText(e.target.value);
            }}
            rows={14}
            spellCheck={false}
            aria-label="Webhook JSON payload"
            className="w-full rounded-lg border border-[#2C3547] bg-[#0B0D12] p-4 font-mono text-xs leading-relaxed text-emerald-200 focus:border-indigo-500 focus:outline-none"
          />

          <IngestResultViewer results={results} summary={summary} />
        </section>

        {/* CSV Bulk Import */}
        <CsvImportPanel onBatchComplete={() => void refreshTargets()} />

        {/* Integration Snippets + Permission Model */}
        <IntegrationSnippets />
      </div>
    </AppShell>
  );
}
