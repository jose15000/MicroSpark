import fs from "node:fs/promises";
import path from "node:path";

export interface FunctionalLink {
  href: string;
  text: string;
}

export interface FunctionalButton {
  text: string;
  selector: string;
  type?: string;
  role?: string;
  ariaExpanded?: string;
  ariaControls?: string;
  ariaHasPopup?: string;
}

export interface FunctionalFormField {
  tag: string;
  type?: string;
  name?: string;
  label?: string;
}

export interface FunctionalForm {
  action: string;
  method: string;
  fields: FunctionalFormField[];
}

export interface FunctionalHeading {
  level: "h1" | "h2" | "h3";
  text: string;
}

export interface FunctionalSnapshot {
  url: string;
  capturedAt: string;
  title: string;
  links: FunctionalLink[];
  buttons: FunctionalButton[];
  forms: FunctionalForm[];
  headings: FunctionalHeading[];
}

export interface InteractionCheckResult {
  target: string;
  action: string;
  engine: "stagehand" | "dom";
  status: "PASS" | "BROKEN" | "SKIPPED";
  evidence: string;
}

export interface FunctionalDiff {
  baselineUrl: string;
  baselineCapturedAt: string;
  currentUrl: string;
  preserved: {
    links: number;
    buttons: number;
    forms: number;
    headings: number;
  };
  missing: {
    links: FunctionalLink[];
    buttons: FunctionalButton[];
    forms: FunctionalForm[];
    headings: FunctionalHeading[];
  };
  justifiedMissing: string[];
  added: {
    links: FunctionalLink[];
    buttons: FunctionalButton[];
    forms: FunctionalForm[];
    headings: FunctionalHeading[];
  };
  removalWarningsCount: number;
}

export interface IntegrityReport {
  url: string;
  diff?: FunctionalDiff;
  interactions: InteractionCheckResult[];
  brokenInteractionsCount: number;
  removalWarningsCount: number;
  status: "PASS" | "PASS_WITH_WARNINGS" | "REGRESSION";
}

export const DESTRUCTIVE_ACTION_REGEX =
  /\b(submit|enviar|comprar|pagar|checkout|buy|pay|delete|excluir|apagar|remover|logout|log\s*out|sair|sign\s*out|cancelar\s+conta|unsubscribe|confirmar\s+pedido|finalizar\s+compra)\b/i;

export function normalizeText(text: string): string {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

export function normalizeHref(href: string, baseUrl?: string): string {
  const trimmed = href.trim();
  if (!trimmed) return "";
  if (
    trimmed.startsWith("#") ||
    trimmed.startsWith("mailto:") ||
    trimmed.startsWith("tel:") ||
    trimmed.startsWith("javascript:")
  ) {
    return trimmed;
  }

  try {
    if (baseUrl) {
      const base = new URL(baseUrl);
      const resolved = new URL(trimmed, base);
      const isSameOrigin = resolved.origin === base.origin;
      const isLocalBoth =
        isLocalOrigin(base.hostname) && isLocalOrigin(resolved.hostname);
      if (isSameOrigin || isLocalBoth) {
        return `${resolved.pathname}${resolved.search}${resolved.hash}` || "/";
      }
      return resolved.href;
    }
    const parsed = new URL(trimmed);
    return parsed.href;
  } catch {
    return trimmed;
  }
}

function isLocalOrigin(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return h === "localhost" || h === "127.0.0.1" || h === "0.0.0.0" || h === "::1" || h === "[::1]";
}

export function isSafeInteractiveCandidate(candidate: {
  text?: string;
  type?: string;
  href?: string;
  baseUrl?: string;
}): boolean {
  const type = (candidate.type ?? "").trim().toLowerCase();
  if (type === "submit") return false;

  const text = (candidate.text ?? "").trim();
  if (text && DESTRUCTIVE_ACTION_REGEX.test(text)) return false;

  if (candidate.href && candidate.baseUrl) {
    const trimmedHref = candidate.href.trim().toLowerCase();
    if (
      trimmedHref.startsWith("mailto:") ||
      trimmedHref.startsWith("tel:") ||
      trimmedHref.startsWith("javascript:")
    ) {
      return false;
    }
    try {
      const base = new URL(candidate.baseUrl);
      const resolved = new URL(candidate.href, base);
      if (resolved.origin !== base.origin) {
        return false;
      }
    } catch {
      // Relative or malformed href — let caller decide
    }
  }

  return true;
}

function linkKey(link: FunctionalLink, baseUrl?: string): string {
  const href = normalizeHref(link.href, baseUrl);
  if (!href || href === "#") {
    return `text:${normalizeText(link.text)}`;
  }
  return `href:${href}`;
}

function buttonKey(btn: FunctionalButton): string {
  const text = normalizeText(btn.text);
  if (text) return `text:${text}`;
  return `sel:${btn.selector}`;
}

function formKey(form: FunctionalForm, baseUrl?: string): string {
  const action = normalizeHref(form.action || "", baseUrl) || "/";
  const fieldSig = form.fields
    .map((f) => `${f.tag}:${f.type ?? ""}:${normalizeText(f.name ?? f.label ?? "")}`)
    .sort()
    .join(",");
  return `${form.method.toLowerCase()}|${action}|${fieldSig}`;
}

function headingKey(heading: FunctionalHeading): string {
  return normalizeText(heading.text);
}

function matchesExpected(haystackParts: string[], expectedChanges: string[]): boolean {
  if (expectedChanges.length === 0) return false;
  const normalizedHaystack = haystackParts.map((p) => normalizeText(p)).filter(Boolean);
  for (const term of expectedChanges) {
    const normTerm = normalizeText(term);
    if (!normTerm) continue;
    if (normalizedHaystack.some((h) => h.includes(normTerm) || normTerm.includes(h))) {
      return true;
    }
  }
  return false;
}

export function compareFunctionalSnapshots(
  before: FunctionalSnapshot,
  after: FunctionalSnapshot,
  expectedChanges: string[] = []
): FunctionalDiff {
  const beforeLinks = new Map(before.links.map((l) => [linkKey(l, before.url), l]));
  const afterLinks = new Map(after.links.map((l) => [linkKey(l, after.url), l]));

  const beforeButtons = new Map(before.buttons.map((b) => [buttonKey(b), b]));
  const afterButtons = new Map(after.buttons.map((b) => [buttonKey(b), b]));

  const beforeForms = new Map(before.forms.map((f) => [formKey(f, before.url), f]));
  const afterForms = new Map(after.forms.map((f) => [formKey(f, after.url), f]));

  const beforeHeadings = new Map(before.headings.map((h) => [headingKey(h), h]));
  const afterHeadings = new Map(after.headings.map((h) => [headingKey(h), h]));

  const justifiedMissing: string[] = [];

  const preserved = { links: 0, buttons: 0, forms: 0, headings: 0 };
  const missing: FunctionalDiff["missing"] = {
    links: [],
    buttons: [],
    forms: [],
    headings: [],
  };
  const added: FunctionalDiff["added"] = {
    links: [],
    buttons: [],
    forms: [],
    headings: [],
  };

  for (const [key, link] of beforeLinks) {
    if (afterLinks.has(key)) {
      preserved.links++;
    } else if (matchesExpected([link.text, link.href], expectedChanges)) {
      justifiedMissing.push(`link: ${link.text || link.href} (${link.href})`);
    } else {
      missing.links.push(link);
    }
  }
  for (const [key, link] of afterLinks) {
    if (!beforeLinks.has(key)) added.links.push(link);
  }

  for (const [key, btn] of beforeButtons) {
    if (afterButtons.has(key)) {
      preserved.buttons++;
    } else if (matchesExpected([btn.text, btn.selector], expectedChanges)) {
      justifiedMissing.push(`button: ${btn.text || btn.selector}`);
    } else {
      missing.buttons.push(btn);
    }
  }
  for (const [key, btn] of afterButtons) {
    if (!beforeButtons.has(key)) added.buttons.push(btn);
  }

  for (const [key, form] of beforeForms) {
    if (afterForms.has(key)) {
      preserved.forms++;
    } else {
      const fieldNames = form.fields.map((f) => f.name || f.label || f.type || f.tag);
      if (matchesExpected([form.action, ...fieldNames], expectedChanges)) {
        justifiedMissing.push(`form: ${form.method.toUpperCase()} ${form.action || "/"}`);
      } else {
        missing.forms.push(form);
      }
    }
  }
  for (const [key, form] of afterForms) {
    if (!beforeForms.has(key)) added.forms.push(form);
  }

  for (const [key, heading] of beforeHeadings) {
    if (afterHeadings.has(key)) {
      preserved.headings++;
    } else if (matchesExpected([heading.text, heading.level], expectedChanges)) {
      justifiedMissing.push(`${heading.level}: ${heading.text}`);
    } else {
      missing.headings.push(heading);
    }
  }
  for (const [key, heading] of afterHeadings) {
    if (!beforeHeadings.has(key)) added.headings.push(heading);
  }

  const removalWarningsCount =
    missing.links.length +
    missing.buttons.length +
    missing.forms.length +
    missing.headings.length;

  return {
    baselineUrl: before.url,
    baselineCapturedAt: before.capturedAt,
    currentUrl: after.url,
    preserved,
    missing,
    justifiedMissing,
    added,
    removalWarningsCount,
  };
}

export function computeIntegrityStatus(
  diff: FunctionalDiff | undefined,
  interactions: InteractionCheckResult[]
): IntegrityReport["status"] {
  const brokenCount = interactions.filter((i) => i.status === "BROKEN").length;
  if (brokenCount > 0) return "REGRESSION";
  if ((diff?.removalWarningsCount ?? 0) > 0) return "PASS_WITH_WARNINGS";
  return "PASS";
}

export async function saveFunctionalSnapshot(
  snapshot: FunctionalSnapshot,
  filePath: string
): Promise<string> {
  const resolved = path.resolve(filePath);
  await fs.mkdir(path.dirname(resolved), { recursive: true });
  await fs.writeFile(resolved, JSON.stringify(snapshot, null, 2), "utf-8");
  return resolved;
}

export async function loadFunctionalSnapshot(
  filePath: string
): Promise<FunctionalSnapshot> {
  const resolved = path.resolve(filePath);
  const raw = await fs.readFile(resolved, "utf-8");
  return JSON.parse(raw) as FunctionalSnapshot;
}

export function compactFunctionalDiffForPrompt(diff: FunctionalDiff) {
  return {
    baselineUrl: diff.baselineUrl,
    preserved: diff.preserved,
    removalWarningsCount: diff.removalWarningsCount,
    missing: {
      links: diff.missing.links.slice(0, 8),
      buttons: diff.missing.buttons.slice(0, 8).map((b) => ({ text: b.text, selector: b.selector })),
      forms: diff.missing.forms.slice(0, 4).map((f) => ({
        action: f.action,
        method: f.method,
        fields: f.fields.length,
      })),
      headings: diff.missing.headings.slice(0, 8),
    },
    justifiedMissing: diff.justifiedMissing.slice(0, 8),
    addedCounts: {
      links: diff.added.links.length,
      buttons: diff.added.buttons.length,
      forms: diff.added.forms.length,
      headings: diff.added.headings.length,
    },
  };
}

export function formatIntegrityReportMarkdown(report: IntegrityReport): string {
  const lines: string[] = [
    "# Relatório de Integridade Funcional (MicroSpark QA)",
    "",
    `- **URL:** ${report.url}`,
    `- **Status:** \`${report.status}\``,
    `- **Interações quebradas (\`BROKEN\`):** ${report.brokenInteractionsCount}`,
    `- **Avisos de remoção não justificados (\`REMOVAL_WARNING\`):** ${report.removalWarningsCount}`,
    "",
  ];

  if (report.diff) {
    const d = report.diff;
    lines.push(
      "## 1. Comparação com Baseline",
      `- **Baseline:** ${d.baselineUrl} (${d.baselineCapturedAt})`,
      `- **Preservados:** ${d.preserved.links} links, ${d.preserved.buttons} botões, ${d.preserved.forms} formulários, ${d.preserved.headings} headings`,
      ""
    );

    if (d.removalWarningsCount > 0) {
      lines.push("### Avisos de Remoção (`REMOVAL_WARNING`)");
      for (const l of d.missing.links) {
        lines.push(`- **link:** ${l.text || "(sem texto)"} → \`${l.href}\``);
      }
      for (const b of d.missing.buttons) {
        lines.push(`- **button:** ${b.text || b.selector}`);
      }
      for (const f of d.missing.forms) {
        lines.push(`- **form:** ${f.method.toUpperCase()} \`${f.action || "/"}\` (${f.fields.length} campos)`);
      }
      for (const h of d.missing.headings) {
        lines.push(`- **${h.level}:** ${h.text}`);
      }
      lines.push("");
    }

    if (d.justifiedMissing.length > 0) {
      lines.push("### Remoções Justificadas (`expectedChanges`)");
      for (const item of d.justifiedMissing) {
        lines.push(`- ${item}`);
      }
      lines.push("");
    }
  }

  lines.push("## 2. Verificações Interativas Read-Only");
  if (report.interactions.length === 0) {
    lines.push("- Nenhuma interação executada.");
  } else {
    lines.push("| Controle | Ação | Engine | Status | Evidência |");
    lines.push("| --- | --- | --- | --- | --- |");
    for (const check of report.interactions) {
      lines.push(
        `| ${check.target.replace(/\|/g, "\\|")} | ${check.action} | ${check.engine} | \`${check.status}\` | ${check.evidence.replace(/\|/g, "\\|")} |`
      );
    }
  }

  return lines.join("\n");
}
