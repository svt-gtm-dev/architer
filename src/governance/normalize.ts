import type { DepartmentFunction, SeniorityLevel } from "../types/architer.js";

/**
 * Strips protocol, www., paths, query strings, hashes, ports, and trailing slashes,
 * returning a lowercase canonical domain or null if invalid.
 */
export function normalizeDomain(input: string | null | undefined): string | null {
  if (!input) return null;
  let cleaned = input.trim().toLowerCase();
  if (!cleaned) return null;

  // Strip optional protocol (http://, https://, etc.)
  cleaned = cleaned.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "");
  // Strip leading //
  cleaned = cleaned.replace(/^\/\//, "");
  // Strip userinfo if present (e.g., user@domain.com)
  const atIdx = cleaned.indexOf("@");
  if (atIdx !== -1) {
    cleaned = cleaned.slice(atIdx + 1);
  }
  // Strip path, query string, or hash
  cleaned = cleaned.split(/[/?#]/)[0] ?? "";
  // Strip port if present
  cleaned = cleaned.replace(/:\d+$/, "");
  // Strip leading www. (one or more)
  cleaned = cleaned.replace(/^(?:www\.)+/, "");
  // Strip trailing dots or slashes
  cleaned = cleaned.replace(/[./]+$/, "");

  if (!cleaned || !cleaned.includes(".")) return null;

  // Validate basic hostname shape
  const domainRegex =
    /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
  if (!domainRegex.test(cleaned)) return null;

  return cleaned;
}

/**
 * Trims, lowercases, and validates an email address. Returns null if invalid.
 */
export function normalizeEmail(input: string | null | undefined): string | null {
  if (!input) return null;
  const cleaned = input.trim().toLowerCase();
  if (!cleaned || cleaned.length > 254) return null;

  // Reject spaces, consecutive dots, or missing TLD
  if (/\s/.test(cleaned) || cleaned.includes("..")) return null;
  const emailRegex = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/;
  if (!emailRegex.test(cleaned)) return null;

  const [local, domain] = cleaned.split("@");
  if (!local || !domain || local.length > 64) return null;
  const tld = domain.split(".").pop();
  if (!tld || tld.length < 2) return null;

  return cleaned;
}

/**
 * Extracts domain from an email address if valid.
 */
export function extractDomainFromEmail(email: string | null | undefined): string | null {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;
  const parts = normalized.split("@");
  return normalizeDomain(parts[1]);
}

function titleCaseToken(token: string): string {
  if (!token) return "";
  // Handle apostrophes (e.g. O'CONNOR -> O'Connor)
  const apoParts = token.split("'");
  const casedApo = apoParts
    .map((part) => {
      if (!part) return "";
      const lower = part.toLowerCase();
      // Preserve common Mc prefix (e.g. MCDONALD -> McDonald)
      if (lower.startsWith("mc") && lower.length > 3) {
        return "Mc" + lower.charAt(2).toUpperCase() + lower.slice(3);
      }
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join("'");
  return casedApo;
}

/**
 * Proper title-casing for scraped human/company name strings (ALL CAPS or lowercase).
 */
export function normalizeName(input: string | null | undefined): string {
  if (!input) return "";
  const collapsed = input.trim().replace(/\s+/g, " ");
  if (!collapsed) return "";

  return collapsed
    .split(" ")
    .map((word) =>
      word
        .split("-")
        .map((segment) => titleCaseToken(segment))
        .join("-")
    )
    .join(" ");
}

export interface NormalizedTitleResult {
  normalizedTitle: string | null;
  seniority: SeniorityLevel;
  department: DepartmentFunction;
}

const ABBREVIATION_MAP: Record<string, string> = {
  vp: "VP",
  svp: "SVP",
  evp: "EVP",
  avp: "AVP",
  ceo: "CEO",
  cro: "CRO",
  cto: "CTO",
  cfo: "CFO",
  coo: "COO",
  cmo: "CMO",
  cpo: "CPO",
  ciso: "CISO",
  cio: "CIO",
  gtm: "GTM",
  revops: "RevOps",
  salesops: "SalesOps",
  devops: "DevOps",
  bdr: "BDR",
  sdr: "SDR",
  ae: "AE",
  pm: "PM",
  it: "IT",
  hr: "HR",
  ai: "AI",
  ml: "ML",
  ui: "UI",
  ux: "UX",
  dir: "Director",
  "dir.": "Director",
  mgr: "Manager",
  "mgr.": "Manager",
  sr: "Senior",
  "sr.": "Senior",
  jr: "Junior",
  "jr.": "Junior",
};

const LOWERCASE_JOINERS = new Set(["of", "and", "&", "for", "in", "at", "the", "to"]);

function formatTitleDisplay(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, " ");
  const tokens = cleaned.split(" ");
  return tokens
    .map((token, idx) => {
      const lower = token.toLowerCase();
      if (ABBREVIATION_MAP[lower]) {
        return ABBREVIATION_MAP[lower];
      }
      if (idx > 0 && LOWERCASE_JOINERS.has(lower)) {
        return lower;
      }
      return titleCaseToken(token);
    })
    .join(" ");
}

function classifySeniority(lower: string): SeniorityLevel {
  if (
    /\b(chief\s+[a-z]+\s+officer|ceo|cro|cto|cfo|coo|cmo|cpo|ciso|cio|co-?founder|founder|president)\b/.test(
      lower
    )
  ) {
    return "c_level";
  }
  if (/\b(svp|evp|avp|vp|vice\s+president)\b/.test(lower)) {
    return "vp";
  }
  if (/\b(director|dir\.?|head\s+of)\b/.test(lower)) {
    return "director";
  }
  if (/\b(manager|mgr\.?|team\s+lead|lead)\b/.test(lower)) {
    // Watch out for "Lead" in "Lead Engineer" vs "GTM Systems Lead"
    if (/\b(manager|mgr\.?|team\s+lead)\b/.test(lower)) {
      return "manager";
    }
    if (/\b(lead)\b/.test(lower) && !/\b(engineer|developer|designer|analyst)\b/.test(lower)) {
      return "manager";
    }
    return "ic";
  }
  if (
    /\b(engineer|developer|programmer|architect|analyst|specialist|coordinator|representative|rep|sdr|bdr|ae|account\s+executive|associate|consultant|designer|researcher|scientist|recruiter|strategist|administrator|admin)\b/.test(
      lower
    )
  ) {
    return "ic";
  }
  return "unknown";
}

function classifyDepartment(lower: string): DepartmentFunction {
  // Check Engineering before generic Growth so "Head of Growth Engineering" -> engineering
  if (
    /\b(engineering|engineer|software|developer|devops|sre|infrastructure|platform|security|ciso|cto|cio|data\s+science|data\s+&\s+analytics|analytics|ml|ai|architect|technical)\b/.test(
      lower
    )
  ) {
    return "engineering";
  }

  // Revenue & GTM
  if (
    /\b(revenue|revops|gtm|go-to-market|sales|business\s+development|bdr|sdr|account\s+executive|cro|customer\s+success|partnerships|alliances|commercial)\b/.test(
      lower
    )
  ) {
    // "Sales Operations" / "Commercial Operations" can map to operations if explicitly ops without revenue/gtm
    if (
      /\b(sales\s+operations|commercial\s+operations)\b/.test(lower) &&
      !/\b(revenue|gtm|revops)\b/.test(lower)
    ) {
      return "operations";
    }
    return "revenue_gtm";
  }

  // Product
  if (/\b(product\s+management|product\s+design|product|cpo|ux|ui)\b/.test(lower) && !/\bproduct\s+marketing\b/.test(lower)) {
    return "product";
  }

  // Marketing
  if (
    /\b(marketing|demand\s+gen|demand\s+generation|brand|communications|content|seo|cmo|growth)\b/.test(
      lower
    )
  ) {
    return "marketing";
  }

  // Finance
  if (/\b(finance|financial|cfo|controller|accounting|fp&a|treasury|audit|tax)\b/.test(lower)) {
    return "finance";
  }

  // Operations
  if (/\b(operations|ops|bizops|strategy|chief\s+of\s+staff|procurement|legal|people|hr|talent)\b/.test(lower)) {
    return "operations";
  }

  // Executive
  if (/\b(ceo|coo|chief\s+executive|chief\s+operating|co-?founder|founder|president|general\s+manager|managing\s+director)\b/.test(lower)) {
    return "executive";
  }

  return "other";
}

/**
 * Normalizes a raw job title into canonical casing plus seniority and department classification.
 * Returns normalizedTitle: null if the title fails both seniority and department recognition.
 */
export function normalizeTitle(title: string | null | undefined): NormalizedTitleResult {
  if (!title) {
    return { normalizedTitle: null, seniority: "unknown", department: "other" };
  }

  const trimmed = title.trim().replace(/\s+/g, " ");
  if (!trimmed) {
    return { normalizedTitle: null, seniority: "unknown", department: "other" };
  }

  const lower = trimmed.toLowerCase();
  const seniority = classifySeniority(lower);
  const department = classifyDepartment(lower);

  // If the title looks like noisy/non-standard fluff that matches neither seniority nor department,
  // mark normalizedTitle as null so governance gates can quarantine it for review.
  if (seniority === "unknown" && department === "other") {
    return { normalizedTitle: null, seniority: "unknown", department: "other" };
  }

  // Strip trailing "@ Company" annotations when formatting normalizedTitle
  const withoutCompanySuffix = trimmed.replace(/\s*@\s*[^@]+$/, "").trim();
  const normalizedTitle = formatTitleDisplay(withoutCompanySuffix || trimmed);

  return {
    normalizedTitle,
    seniority,
    department,
  };
}
