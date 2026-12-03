"use client";

import { useState } from "react";
import { Check, Copy, Lock, ShieldCheck, Terminal, Workflow } from "lucide-react";

type SnippetTab = "clay" | "n8n" | "curl";

const SNIPPETS: Record<SnippetTab, { label: string; code: string }> = {
  clay: {
    label: "Clay HTTP API Enrichment",
    code: `// Clay HTTP API Action -> POST https://your-architer-host/api/v1/ingest
// Headers: { "Content-Type": "application/json", "x-architer-key": "{{ARCHITER_INGEST_API_KEY}}" }
{
  "firstName": {{First Name}},
  "lastName": {{Last Name}},
  "email": {{Work Email}},
  "emailStatus": {{Email Validation Status}},
  "phone": {{Mobile / Direct Dial}},
  "phoneScore": {{Phone Carrier Score}},
  "jobTitle": {{Title}},
  "companyName": {{Company Name}},
  "companyDomain": {{Company Website}},
  "linkedinUrl": {{LinkedIn Profile}},
  "confidenceScore": {{Waterfall Confidence}},
  "source": "clay_waterfall",
  "signalReason": {{Trigger Signal}}
}`,
  },
  n8n: {
    label: "n8n HTTP Request Node",
    code: `{
  "method": "POST",
  "url": "https://your-architer-host/api/v1/ingest",
  "sendHeaders": true,
  "headerParameters": [
    { "name": "Content-Type", "value": "application/json" },
    { "name": "x-architer-key", "value": "={{$env.ARCHITER_INGEST_API_KEY}}" }
  ],
  "sendBody": true,
  "jsonBody": {
    "source": "n8n_enrichment_router",
    "leads": "={{ $json.enrichedBatch }}"
  }
}`,
  },
  curl: {
    label: "cURL Webhook",
    code: `curl -X POST http://localhost:3000/api/v1/ingest \\
  -H "Content-Type: application/json" \\
  -H "x-architer-key: demo-ingest-key" \\
  -d '{
    "firstName": "Aria",
    "lastName": "Patel",
    "email": "aria@vanta-prospect.io",
    "emailStatus": "verified",
    "phone": "+1-415-890-4421",
    "phoneScore": 91,
    "jobTitle": "VP OF REVENUE OPERATIONS",
    "companyName": "Vanta Prospect",
    "companyDomain": "https://www.vanta-prospect.io/pricing",
    "confidenceScore": 92,
    "source": "clay_waterfall"
  }'`,
  },
};

export function IntegrationSnippets() {
  const [tab, setTab] = useState<SnippetTab>("clay");
  const [copied, setCopied] = useState(false);

  const activeSnippet = SNIPPETS[tab];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeSnippet.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Copyable Integration Snippets */}
      <section className="rounded-xl border border-[#1F2633] bg-[#12161F] p-5 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1F2633] pb-3.5">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-indigo-400" />
            <h2 className="text-base font-semibold text-slate-100">
              Clay / n8n / Webhook Snippets
            </h2>
          </div>
          <div className="flex items-center gap-1 rounded-lg border border-[#1F2633] bg-[#0B0D12] p-1">
            {(["clay", "n8n", "curl"] as SnippetTab[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`rounded-md px-2.5 py-1 font-mono text-xs uppercase transition-colors ${
                  tab === key
                    ? "bg-[#6366F1] text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {key}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 relative">
          <button
            type="button"
            onClick={handleCopy}
            className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-md border border-[#2C3547] bg-[#12161F] px-2.5 py-1 text-xs text-slate-300 hover:text-white"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy
              </>
            )}
          </button>
          <pre className="overflow-x-auto rounded-lg border border-[#1F2633] bg-[#0B0D12] p-4 pr-24 font-mono text-xs leading-relaxed text-slate-200">
            <code>{activeSnippet.code}</code>
          </pre>
        </div>
      </section>

      {/* Read-Only vs Gated-Write Permission Explainer */}
      <section className="rounded-xl border border-[#1F2633] bg-[#12161F] p-5 lg:col-span-5">
        <div className="flex items-center gap-2 border-b border-[#1F2633] pb-3.5">
          <Workflow className="h-4 w-4 text-emerald-400" />
          <h2 className="text-base font-semibold text-slate-100">
            Permission Boundary Model
          </h2>
        </div>

        <div className="mt-4 space-y-3">
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-200">
              <Lock className="h-3.5 w-3.5 text-amber-400" />
              Gated-Write (Enrichment Providers &amp; Scrapers)
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              Clay, Apollo, n8n, and CSV imports only receive write access to{" "}
              <code className="font-mono text-amber-200">/api/v1/ingest</code>. Every field goes through normalization, blank-overwrite protection, human-lock checks, and suppression firewall before persisting.
            </p>
          </div>

          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-200">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              Read-Only Gated Feed (AI SDRs &amp; CRM Sync)
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              Outbound sequencers, AI SDRs, and CRM promotion jobs consume{" "}
              <code className="font-mono text-emerald-200">
                GET /api/v1/leads?status=crm_ready
              </code>{" "}
              (or <code className="font-mono text-emerald-200">v_sdr_ready_leads</code>), eliminating CRM per-contact bloat and accidental outreach to existing customers.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
