"use client";

import { useMemo, useState } from "react";
import type { EmailStatus, IngestLeadInput, IngestResult } from "@/types/architer";
import {
  IngestResultViewer,
  type IngestSummary,
} from "@/components/ingest/IngestResultViewer";
import { FileSpreadsheet, Loader2, Upload, Sparkles, Send } from "lucide-react";

const SAMPLE_CSV = `first_name,last_name,email,phone,job_title,company_name,company_domain,linkedin_url,email_status,phone_score
Maya,Lin,maya.lin@datadog-prospect.io,+1-415-555-0133,VP OF PLATFORM ENGINEERING,Datadog Prospect,https://www.datadog-prospect.io/about,https://linkedin.com/in/mayalin,verified,88
Chris,Vega,chris.vega@acme-customer.io,+1-650-555-0190,Head of Sales,Acme Customer,acme-customer.io,https://linkedin.com/in/chrisvega,verified,91
Taylor,Reed,taylor.reed@catchall-labs.co,+1-312-555-0122,Account Executive,CatchAll Labs,catchall-labs.co,,catch_all,42`;

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      fields.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

function normalizeEmailStatus(raw?: string): EmailStatus {
  const v = (raw ?? "").trim().toLowerCase();
  if (v === "verified" || v === "catch_all" || v === "invalid" || v === "unverified") {
    return v;
  }
  return "unverified";
}

function parseCsvToLeads(csvText: string): IngestLeadInput[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) return [];

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const rows: IngestLeadInput[] = [];

  for (let i = 1; i < lines.length; i += 1) {
    const cols = parseCsvLine(lines[i]);
    const rowMap: Record<string, string> = {};
    headers.forEach((h, idx) => {
      rowMap[h] = cols[idx] ?? "";
    });

    const phoneScoreNum = Number(rowMap.phone_score);
    const emailStatus = normalizeEmailStatus(rowMap.email_status);
    const hasPhone = Boolean(rowMap.phone);

    rows.push({
      firstName: rowMap.first_name || undefined,
      lastName: rowMap.last_name || undefined,
      email: rowMap.email || undefined,
      phone: rowMap.phone || undefined,
      jobTitle: rowMap.job_title || undefined,
      companyName: rowMap.company_name || undefined,
      companyDomain: rowMap.company_domain || undefined,
      linkedinUrl: rowMap.linkedin_url || undefined,
      emailStatus,
      phoneScore: Number.isFinite(phoneScoreNum)
        ? Math.max(0, Math.min(100, phoneScoreNum))
        : hasPhone
          ? 70
          : 0,
      source: "csv_bulk_import",
    });
  }

  return rows;
}

interface CsvImportPanelProps {
  onBatchComplete?: () => void;
}

export function CsvImportPanel({ onBatchComplete }: CsvImportPanelProps) {
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [batchResults, setBatchResults] = useState<IngestResult[]>([]);
  const [batchSummary, setBatchSummary] = useState<IngestSummary | null>(null);

  const parsedLeads = useMemo(() => parseCsvToLeads(csvText), [csvText]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    setBatchResults([]);
    setBatchSummary(null);
  };

  const handleRunBatch = async () => {
    if (parsedLeads.length === 0) {
      setError("Paste a CSV with a header row and at least one lead row.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: "csv_bulk_import",
          leads: parsedLeads,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "CSV batch ingest failed");
      }
      setBatchResults(data.results ?? []);
      setBatchSummary(data.summary ?? null);
      onBatchComplete?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to ingest CSV batch");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="rounded-xl border border-[#1F2633] bg-[#12161F] p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#1F2633] pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-indigo-500/30 bg-indigo-500/10 text-indigo-400">
            <FileSpreadsheet className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              CSV Bulk Import & Staging Dedupe
            </h2>
            <p className="text-xs text-slate-400">
              Upload or paste CSV rows with{" "}
              <code className="font-mono text-[11px] text-slate-300">
                first_name,last_name,email,phone,job_title,company_name,company_domain,linkedin_url,email_status,phone_score
              </code>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCsvText(SAMPLE_CSV)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2C3547] bg-[#0B0D12] px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-[#171C28] hover:text-white"
          >
            <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
            Load Sample CSV
          </button>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#2C3547] bg-[#0B0D12] px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-[#171C28] hover:text-white">
            <Upload className="h-3.5 w-3.5" />
            Upload .csv
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
        </div>
      </div>

      <textarea
        value={csvText}
        onChange={(e) => setCsvText(e.target.value)}
        rows={6}
        spellCheck={false}
        aria-label="CSV bulk import input"
        className="w-full rounded-lg border border-[#2C3547] bg-[#0B0D12] p-3 font-mono text-xs leading-relaxed text-slate-200 focus:border-indigo-500 focus:outline-none"
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="font-mono text-xs text-slate-400">
          Parsed{" "}
          <strong className="text-slate-100">{parsedLeads.length}</strong>{" "}
          {parsedLeads.length === 1 ? "lead" : "leads"} ready for governed ingest
        </span>
        <button
          type="button"
          disabled={submitting || parsedLeads.length === 0}
          onClick={handleRunBatch}
          className="inline-flex items-center gap-2 rounded-lg bg-[#6366F1] px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
        >
          {submitting ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Send className="h-3.5 w-3.5" />
          )}
          {submitting
            ? "Ingesting CSV Batch..."
            : `Ingest ${parsedLeads.length} CSV Rows`}
        </button>
      </div>

      {error ? (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          {error}
        </div>
      ) : null}

      {batchSummary || batchResults.length > 0 ? (
        <div className="pt-2">
          <IngestResultViewer
            results={batchResults}
            summary={batchSummary}
            title="CSV Batch Import Summary"
          />
        </div>
      ) : null}
    </section>
  );
}
