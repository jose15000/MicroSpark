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
