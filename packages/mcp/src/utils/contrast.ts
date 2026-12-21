export type ContrastRole = "heading" | "cta" | "link" | "body";
export type WcagGrade = "AAA" | "AA" | "FAIL";

export interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

export interface ContrastSample {
  selector: string;
  tag: string;
  role: ContrastRole;
  textSample: string;
  fgColor: string;
  bgRgb: [number, number, number];
  bgHex: string;
  contrastRatio: number;
  isLargeText: boolean;
  wcag: WcagGrade;
  bgVariance?: number;
}

function clampChannel(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function parseChannel(raw: string): number {
  const trimmed = raw.trim();
  if (trimmed.endsWith("%")) {
    return clampChannel((parseFloat(trimmed) / 100) * 255);
  }
  return clampChannel(parseFloat(trimmed));
}

function parseAlpha(raw: string): number {
  const trimmed = raw.trim();
  const value = trimmed.endsWith("%") ? parseFloat(trimmed) / 100 : parseFloat(trimmed);
  if (!Number.isFinite(value)) return 1;
  return Math.max(0, Math.min(1, value));
}

export function parseCssColor(cssColor: string): RgbaColor | null {
  const normalized = cssColor.trim().toLowerCase();
  if (!normalized || normalized === "transparent") {
    return { r: 0, g: 0, b: 0, a: 0 };
  }

  const match = normalized.match(/^rgba?\(([^)]+)\)$/);
  if (!match) return null;

  const inner = match[1].trim();
  if (inner.includes("/")) {
    const [rgbPart, alphaPart] = inner.split("/");
    const channels = rgbPart.trim().split(/[\s,]+/).filter(Boolean);
    if (channels.length < 3) return null;
    const r = parseChannel(channels[0]);
    const g = parseChannel(channels[1]);
    const b = parseChannel(channels[2]);
    const a = parseAlpha(alphaPart);
    if ([r, g, b, a].some((v) => !Number.isFinite(v))) return null;
    return { r, g, b, a };
  }

  const parts = inner.split(/[\s,]+/).filter(Boolean);
  if (parts.length < 3) return null;
  const r = parseChannel(parts[0]);
  const g = parseChannel(parts[1]);
  const b = parseChannel(parts[2]);
  const a = parts.length >= 4 ? parseAlpha(parts[3]) : 1;
  if ([r, g, b, a].some((v) => !Number.isFinite(v))) return null;
  return { r, g, b, a };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (value: number) => clampChannel(value).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function srgbToLinear(channel: number): number {
  const s = Math.max(0, Math.min(1, channel / 255));
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(r: number, g: number, b: number): number {
  return (
    0.2126 * srgbToLinear(r) +
    0.7152 * srgbToLinear(g) +
    0.0722 * srgbToLinear(b)
  );
}

export function compositeForeground(
  fg: RgbaColor,
  bg: [number, number, number]
): [number, number, number] {
  const alpha = Math.max(0, Math.min(1, fg.a));
  return [
    clampChannel(fg.r * alpha + bg[0] * (1 - alpha)),
    clampChannel(fg.g * alpha + bg[1] * (1 - alpha)),
    clampChannel(fg.b * alpha + bg[2] * (1 - alpha)),
  ];
}

export function contrastRatio(l1: number, l2: number): number {
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export function isLargeText(fontSizePx: number, fontWeight: number): boolean {
  return fontSizePx >= 24 || (fontSizePx >= 18.66 && fontWeight >= 700);
}

export function wcagGrade(ratio: number, large: boolean): WcagGrade {
  if (large) {
    if (ratio >= 4.5) return "AAA";
    if (ratio >= 3) return "AA";
    return "FAIL";
  }
  if (ratio >= 7) return "AAA";
  if (ratio >= 4.5) return "AA";
  return "FAIL";
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

export function computeMedianRgbAndVariance(
  samples: Array<[number, number, number]>
): {
  bgRgb: [number, number, number];
  bgLuminance: number;
  bgVariance: number;
} {
  const rs = samples.map((s) => s[0]).sort((a, b) => a - b);
  const gs = samples.map((s) => s[1]).sort((a, b) => a - b);
  const bs = samples.map((s) => s[2]).sort((a, b) => a - b);
  const lums = samples.map((s) => relativeLuminance(s[0], s[1], s[2])).sort((a, b) => a - b);

  const bgRgb: [number, number, number] = [
    clampChannel(percentile(rs, 0.5)),
    clampChannel(percentile(gs, 0.5)),
    clampChannel(percentile(bs, 0.5)),
  ];
  const bgLuminance = percentile(lums, 0.5);
  const bgVariance = Number((percentile(lums, 0.9) - percentile(lums, 0.1)).toFixed(3));

  return { bgRgb, bgLuminance, bgVariance };
}

function parseFontWeight(raw: string): number {
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === "bold" || trimmed === "bolder") return 700;
  if (trimmed === "normal" || trimmed === "lighter") return 400;
  const parsed = Number.parseFloat(trimmed);
  return Number.isFinite(parsed) ? parsed : 400;
}

export function buildContrastSample(input: {
  selector: string;
  tag: string;
  role: ContrastRole;
  textSample: string;
  fgColor: string;
  fontSize: string;
  fontWeight: string;
  bgSamples: Array<[number, number, number]>;
}): ContrastSample | null {
  if (input.bgSamples.length === 0) return null;
  const parsedFg = parseCssColor(input.fgColor);
  if (!parsedFg) return null;

  const { bgRgb, bgLuminance, bgVariance } = computeMedianRgbAndVariance(input.bgSamples);
  const effectiveFg = parsedFg.a < 1 ? compositeForeground(parsedFg, bgRgb) : [parsedFg.r, parsedFg.g, parsedFg.b] as [number, number, number];
  const fgLum = relativeLuminance(effectiveFg[0], effectiveFg[1], effectiveFg[2]);
  const ratio = contrastRatio(fgLum, bgLuminance);

  const fontSizePx = Number.parseFloat(input.fontSize);
  const weight = parseFontWeight(input.fontWeight);
  const large = isLargeText(Number.isFinite(fontSizePx) ? fontSizePx : 16, weight);

  return {
    selector: input.selector,
    tag: input.tag,
    role: input.role,
    textSample: input.textSample,
    fgColor: input.fgColor,
    bgRgb,
    bgHex: rgbToHex(bgRgb[0], bgRgb[1], bgRgb[2]),
    contrastRatio: ratio,
    isLargeText: large,
    wcag: wcagGrade(ratio, large),
    ...(bgVariance > 0 ? { bgVariance } : {}),
  };
}
