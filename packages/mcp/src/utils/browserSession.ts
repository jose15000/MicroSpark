import { localBrowser, Stagehand, type Page } from "@browserbasehq/stagehand";
import { getStagehandModelConfig } from "./model.js";
import {
  buildContrastSample,
  type ContrastRole,
  type ContrastSample,
} from "./contrast.js";
import {
  isSafeInteractiveCandidate,
  type FunctionalButton,
  type FunctionalForm,
  type FunctionalHeading,
  type FunctionalLink,
  type FunctionalSnapshot,
  type InteractionCheckResult,
} from "./functionalSnapshot.js";

export type {
  ContrastRole,
  ContrastSample,
  FunctionalSnapshot,
  InteractionCheckResult,
};

export interface ElementStyleSample {
  selector: string;
  textSample?: string;
  fontFamily: string;
  fontSize: string;
  fontWeight: string;
  color: string;
  backgroundColor: string;
  borderRadius: string;
  border: string;
  boxShadow: string;
  textAlign: string;
  backdropFilter: string;
  transition: string;
  animation: string;
}

export interface InteractiveElementHint {
  selector: string;
  tag: string;
  role?: string;
  type?: string;
  textSample?: string;
  ariaExpanded?: string;
  ariaControls?: string;
  ariaHasPopup?: string;
}

export interface BlockingOverlayInfo {
  selector: string;
  tag: string;
  position: string;
  zIndex: number;
  viewportCoverage: number;
  opacity: number;
  backgroundColor: string;
  textSample?: string;
  bodyOverflowHidden: boolean;
}

export interface ResponsiveChecks {
  horizontalOverflowPx: number;
  hasHorizontalOverflow: boolean;
  h1AboveFold: boolean | null;
  h1Rect?: { top: number; bottom: number; height: number };
}

export type ViewportPresetName = "desktop" | "laptop" | "mobile";

export interface ViewportCaptureSpec {
  name: ViewportPresetName;
  width: number;
  height: number;
  viewportOnly: boolean;
}

export interface MultiViewportCapture {
  name: ViewportPresetName;
  width: number;
  height: number;
  viewportOnly: boolean;
  shot: ScreenshotResult;
}

export const MULTI_VIEWPORT_PRESETS: ViewportCaptureSpec[] = [
  { name: "desktop", width: 1440, height: 900, viewportOnly: false },
  { name: "laptop", width: 1280, height: 800, viewportOnly: true },
  { name: "mobile", width: 375, height: 844, viewportOnly: false },
];

export interface PageTelemetry {
  url: string;
  title: string;
  viewport: { width: number; height: number };
  documentHeight: number;
  sectionCount: number;
  canvasCount: number;
  svgCount: number;
  loadedFonts: string[];
  blockingOverlay: BlockingOverlayInfo | null;
  interactiveElements: InteractiveElementHint[];
  elements: Record<string, ElementStyleSample | null>;
  contrastSamples?: ContrastSample[];
  responsiveChecks?: ResponsiveChecks;
}

export interface ScreenshotResult {
  base64: string;
  mimeType: "image/jpeg" | "image/png";
  telemetry: PageTelemetry;
}

export interface AnimationTelemetry {
  url: string;
  title: string;
  reducedMotion: boolean;
  animatedElementCount: number;
  webAnimations: Array<{
    selector: string | null;
    animationName: string | null;
    playState: string;
    currentTime: number | null;
    durationMs: number | null;
    iterations: number | null;
    easing: string | null;
    targetTag: string | null;
  }>;
  cssAnimations: Array<{
    selector: string;
    name: string;
    duration: string;
    delay: string;
    timingFunction: string;
    iterationCount: string;
    direction: string;
    fillMode: string;
    playState: string;
  }>;
  cssTransitions: Array<{
    selector: string;
    properties: string;
    durations: string;
    delays: string;
    timingFunctions: string;
  }>;
  canvases: Array<{ selector: string; width: number; height: number }>;
}

export interface BrowserSessionOptions {
  viewport?: { width: number; height: number };
  deviceScaleFactor?: number;
  headless?: boolean;
}

export interface NavigateOptions {
  waitForAssets?: boolean;
  scroll?: boolean;
  settleMs?: number;
  focusHash?: boolean;
}

export interface NavigateResult {
  url: string;
  title: string;
  status: number | null;
  focusedHash: boolean;
}

export interface CaptureScreenshotOptions {
  viewportOnly?: boolean;
}

type BrowserHandle = Awaited<ReturnType<typeof localBrowser.launch>>;

const DEFAULT_VIEWPORT = { width: 1440, height: 900 };
const DEFAULT_DEVICE_SCALE_FACTOR = 2;
const MAX_CSS_HEIGHT = 22000;

export function normalizeUrl(url: string): string {
  const trimmed = url.trim();
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }
  const isLocalHost = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?::|\/|$)/i.test(trimmed);
  return `${isLocalHost ? "http" : "https"}://${trimmed}`;
}

function isNetworkError(msg: string): boolean {
  return (
    msg.includes("ERR_CONNECTION_REFUSED") ||
    msg.includes("ERR_NAME_NOT_RESOLVED") ||
    msg.includes("ERR_CONNECTION_RESET") ||
    msg.includes("ERR_ADDRESS_UNREACHABLE")
  );
}

export class BrowserSession {
  readonly browser: BrowserHandle;
  readonly stagehand: Stagehand;
  readonly page: Page;
  private closed = false;

  private constructor(browser: BrowserHandle, stagehand: Stagehand, page: Page) {
    this.browser = browser;
    this.stagehand = stagehand;
    this.page = page;
  }

  static async open(options: BrowserSessionOptions = {}): Promise<BrowserSession> {
    const browser = await localBrowser.launch({
      headless: options.headless ?? true,
      viewport: options.viewport ?? DEFAULT_VIEWPORT,
      deviceScaleFactor: options.deviceScaleFactor ?? DEFAULT_DEVICE_SCALE_FACTOR,
    });

    let stagehand: Stagehand | undefined;
    try {
      stagehand = await Stagehand.create({
        browser,
        model: getStagehandModelConfig(),
        logging: { level: "off" },
      });

      const pages = await browser.context.pages();
      const page = pages[0] ?? (await browser.context.newPage());
      await browser.context.setActivePage(page).catch(() => {});
      return new BrowserSession(browser, stagehand, page);
    } catch (error) {
      if (stagehand) {
        await stagehand.close().catch(() => {});
      }
      await browser.close().catch(() => {});
      throw error;
    }
  }

  async navigate(url: string, options: NavigateOptions = {}): Promise<NavigateResult> {
    const targetUrl = normalizeUrl(url);
    const waitForAssets = options.waitForAssets ?? true;
    const shouldScroll = options.scroll ?? false;
    const settleMs = options.settleMs ?? 1200;
    const shouldFocusHash = options.focusHash ?? true;

    let response;
    try {
      response = await this.page.goto(targetUrl, {
        waitUntil: "domcontentloaded",
        timeout: 20000,
      });
    } catch (gotoError: unknown) {
      const msg = gotoError instanceof Error ? gotoError.message : String(gotoError);
      if (isNetworkError(msg)) {
        throw new Error(
          `Não foi possível conectar em ${targetUrl} (${msg.split("\n")[0]}). Verifique se o servidor está ativo e escutando em IPv4/0.0.0.0.`
        );
      }
      throw new Error(`Falha ao navegar para ${targetUrl}: ${msg.split("\n")[0]}`);
    }

    if (response && response.status() >= 400) {
      throw new Error(`Servidor retornou HTTP ${response.status()} ao acessar ${targetUrl}.`);
    }

    await this.page.waitForLoadState("load", 10000).catch(() => {});

    if (waitForAssets) {
      await this.waitForFonts();
      if (settleMs > 0) {
        await this.page.waitForTimeout(settleMs);
      }
    }

    const targetHash = (() => {
      try {
        const h = new URL(targetUrl).hash;
        return h && h.length > 1 ? decodeURIComponent(h.slice(1)) : "";
      } catch {
        return "";
      }
    })();

    let focusedHash = false;

    if (shouldScroll) {
      if (!targetHash) {
        await this.gradualScroll();
      }

      await this.page.evaluate(() => window.scrollTo(0, 0));
      await this.page.waitForTimeout(700);

      if (targetHash && shouldFocusHash) {
        focusedHash = await this.focusHashSection(targetHash);
        if (focusedHash) {
          await this.page.waitForTimeout(1100);
        }
      }
    } else if (targetHash && shouldFocusHash) {
      focusedHash = await this.focusHashSection(targetHash);
      if (focusedHash) {
        await this.page.waitForTimeout(700);
      }
    }

    const [finalUrl, title] = await Promise.all([this.page.url(), this.page.title()]);
    if (finalUrl.startsWith("chrome-error://")) {
      throw new Error(
        `Não foi possível conectar em ${targetUrl} (navegador retornou ${finalUrl}). Verifique se o servidor está ativo e escutando em IPv4/0.0.0.0.`
      );
    }

    return {
      url: finalUrl,
      title,
      status: response ? response.status() : null,
      focusedHash,
    };
  }

  private async waitForFonts(): Promise<void> {
    await this.page
      .evaluate(() =>
        Promise.race([
          document.fonts ? document.fonts.ready : Promise.resolve(),
          new Promise((resolve) => setTimeout(resolve, 4000)),
        ])
      )
      .catch(() => {});
  }

  private async gradualScroll(): Promise<void> {
    let scrollAttempts = 0;
    const maxScrollAttempts = 8;
    while (scrollAttempts < maxScrollAttempts) {
      const prevHeight = await this.page.evaluate(() => document.body?.scrollHeight ?? 0);
      await this.page.evaluate(() => window.scrollBy(0, window.innerHeight));
      await this.page.waitForTimeout(450);
      const currHeight = await this.page.evaluate(() => document.body?.scrollHeight ?? 0);
      const currentScroll = await this.page.evaluate(
        () => window.scrollY + window.innerHeight
      );
      if (currentScroll >= currHeight && currHeight === prevHeight) {
        break;
      }
      scrollAttempts++;
    }
  }

  private async focusHashSection(id: string): Promise<boolean> {
    return await this.page.evaluate<boolean, string>((targetId) => {
      const el = document.getElementById(targetId);
      if (!el) return false;
      const rect = el.getBoundingClientRect();
      const targetY =
        window.scrollY + rect.top - Math.max(16, (window.innerHeight - rect.height) / 2);
      window.scrollTo({ top: Math.max(0, targetY), behavior: "instant" });
      return true;
    }, id);
  }

  async collectTelemetry(selectors: string[] = []): Promise<PageTelemetry> {
    const pageUrl = await this.page.url();
    return await this.page.evaluate<
      PageTelemetry,
      { pageUrl: string; customSelectors: string[] }
    >(
      ({ pageUrl: currentUrl, customSelectors }): PageTelemetry => {
        const cssEscape = (value: string): string =>
          typeof CSS !== "undefined" && typeof CSS.escape === "function"
            ? CSS.escape(value)
            : value.replace(/[^a-zA-Z0-9_-]/g, "\\$&");

        const selectorFor = (el: Element): string => {
          if (el.id) return `#${cssEscape(el.id)}`;
          const parts: string[] = [];
          let node: Element | null = el;
          while (node && node.nodeType === 1 && parts.length < 4) {
            let part = node.tagName.toLowerCase();
            if (node.parentElement) {
              const current = node;
              const siblings = Array.from(node.parentElement.children).filter(
                (child) => child.tagName === current.tagName
              );
              if (siblings.length > 1) {
                part += `:nth-of-type(${siblings.indexOf(current) + 1})`;
              }
            }
            parts.unshift(part);
            node = node.parentElement;
          }
          return parts.join(" > ");
        };

        const pick = (selector: string): ElementStyleSample | null => {
          const el = document.querySelector(selector);
          if (!el) return null;
          const s = window.getComputedStyle(el);
          const text = (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 80);
          return {
            selector,
            ...(text ? { textSample: text } : {}),
            fontFamily: s.fontFamily,
            fontSize: s.fontSize,
            fontWeight: s.fontWeight,
            color: s.color,
            backgroundColor: s.backgroundColor,
            borderRadius: s.borderRadius,
            border: `${s.borderTopWidth} ${s.borderTopStyle} ${s.borderTopColor}`,
            boxShadow: s.boxShadow,
            textAlign: s.textAlign,
            backdropFilter: s.backdropFilter || "none",
            transition: s.transition,
            animation: s.animation,
          };
        };

        const loadedFonts: string[] = [];
        document.fonts?.forEach((f) => {
          if (f.status === "loaded") {
            loadedFonts.push(`${f.family} (${f.weight})`);
          }
        });

        const interactiveElements: InteractiveElementHint[] = [];
        const interactiveNodes = document.querySelectorAll(
          'a[href], button, [role="button"], [role="tab"], [role="menuitem"], summary, [aria-expanded], [aria-controls], [data-state], input:not([type="hidden"]), select, textarea'
        );
        for (const node of Array.from(interactiveNodes)) {
          if (interactiveElements.length >= 40) break;
          const el = node as HTMLElement;
          const s = window.getComputedStyle(el);
          const rect = el.getBoundingClientRect();
          if (
            s.display === "none" ||
            s.visibility === "hidden" ||
            rect.width <= 0 ||
            rect.height <= 0
          ) {
            continue;
          }
          const rawText =
            el.getAttribute("aria-label") ||
            el.getAttribute("title") ||
            el.textContent ||
            "";
          const textSample = rawText.trim().replace(/\s+/g, " ").slice(0, 60);
          const hint: InteractiveElementHint = {
            selector: selectorFor(el),
            tag: el.tagName.toLowerCase(),
          };
          const role = el.getAttribute("role");
          const type = el.getAttribute("type");
          const ariaExpanded = el.getAttribute("aria-expanded");
          const ariaControls = el.getAttribute("aria-controls");
          const ariaHasPopup = el.getAttribute("aria-haspopup");
          if (role) hint.role = role;
          if (type) hint.type = type;
          if (textSample) hint.textSample = textSample;
          if (ariaExpanded !== null) hint.ariaExpanded = ariaExpanded;
          if (ariaControls !== null) hint.ariaControls = ariaControls;
          if (ariaHasPopup !== null) hint.ariaHasPopup = ariaHasPopup;
          interactiveElements.push(hint);
        }

        const elements: Record<string, ElementStyleSample | null> = {
          body: pick("body"),
          header: pick("header"),
          h1: pick("h1"),
          h2: pick("h2"),
          primaryButton: pick("main a, main button"),
          searchInput: pick("header input, header button"),
          footer: pick("footer"),
        };

        for (const selector of customSelectors) {
          if (!selector.trim()) continue;
          elements[selector] = pick(selector);
        }

        const hasOpaqueBackground = (bg: string): boolean => {
          const normalized = bg.trim().toLowerCase();
          if (!normalized || normalized === "transparent" || normalized === "rgba(0, 0, 0, 0)") {
            return false;
          }
          const rgbaMatch = normalized.match(/^rgba?\(([^)]+)\)$/);
          if (rgbaMatch) {
            const parts = rgbaMatch[1]
              .split(/[\s,/]+/)
              .map((p) => p.trim())
              .filter(Boolean);
            if (parts.length >= 4) {
              const alpha = parseFloat(parts[3]);
              return Number.isFinite(alpha) ? alpha >= 0.4 : true;
            }
            return true;
          }
          const slashAlpha = normalized.match(/\/\s*([0-9.]+%?)\s*\)$/);
          if (slashAlpha) {
            const raw = slashAlpha[1];
            const alpha = raw.endsWith("%") ? parseFloat(raw) / 100 : parseFloat(raw);
            return Number.isFinite(alpha) ? alpha >= 0.4 : true;
          }
          return true;
        };

        const vpArea = window.innerWidth * window.innerHeight;
        const bodyOverflowHidden =
          window.getComputedStyle(document.body).overflow === "hidden" ||
          window.getComputedStyle(document.body).overflowY === "hidden" ||
          document.body.style.overflow === "hidden";

        let blockingOverlay: BlockingOverlayInfo | null = null;
        if (vpArea > 0) {
          const ignoredTags = new Set(["html", "body", "main", "header", "nav", "footer", "canvas", "svg"]);
          const candidates = Array.from(document.querySelectorAll("body *")).slice(0, 1500);
          for (const el of candidates) {
            const tag = el.tagName.toLowerCase();
            if (ignoredTags.has(tag)) continue;

            const s = window.getComputedStyle(el);
            if (s.display === "none" || s.visibility === "hidden" || s.pointerEvents === "none") {
              continue;
            }

            const pos = s.position;
            if (pos !== "fixed" && pos !== "sticky" && pos !== "absolute") continue;

            const zIndex = Number.parseInt(s.zIndex, 10);
            if (!Number.isFinite(zIndex) || zIndex < (pos === "absolute" ? 50 : 10)) {
              continue;
            }

            const opacity = Number.parseFloat(s.opacity);
            if (!Number.isFinite(opacity) || opacity < 0.5) continue;

            const rect = el.getBoundingClientRect();
            const interW = Math.max(
              0,
              Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0)
            );
            const interH = Math.max(
              0,
              Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0)
            );
            const coverage = (interW * interH) / vpArea;
            if (coverage < 0.65) continue;

            const isOpaqueOrBlur =
              hasOpaqueBackground(s.backgroundColor) ||
              (s.backdropFilter && s.backdropFilter !== "none") ||
              tag === "dialog";
            if (!isOpaqueOrBlur) continue;

            if (
              !blockingOverlay ||
              zIndex > blockingOverlay.zIndex ||
              (zIndex === blockingOverlay.zIndex && coverage > blockingOverlay.viewportCoverage)
            ) {
              const rawText = (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 80);
              blockingOverlay = {
                selector: selectorFor(el),
                tag,
                position: pos,
                zIndex,
                viewportCoverage: Number(coverage.toFixed(2)),
                opacity: Number(opacity.toFixed(2)),
                backgroundColor: s.backgroundColor,
                ...(rawText ? { textSample: rawText } : {}),
                bodyOverflowHidden,
              };
            }
          }
        }

        const horizontalOverflowPx = Math.max(
          0,
          Math.round((document.documentElement?.scrollWidth ?? 0) - window.innerWidth)
        );
        const h1El = document.querySelector("h1");
        let h1AboveFold: boolean | null = null;
        let h1Rect: ResponsiveChecks["h1Rect"] | undefined;
        if (h1El) {
          const r = h1El.getBoundingClientRect();
          h1Rect = {
            top: Math.round(r.top),
            bottom: Math.round(r.bottom),
            height: Math.round(r.height),
          };
          h1AboveFold =
            r.width > 0 &&
            r.height > 0 &&
            r.top >= 0 &&
            r.top < window.innerHeight &&
            r.bottom <= window.innerHeight * 1.15;
        }
        const responsiveChecks: ResponsiveChecks = {
          horizontalOverflowPx,
          hasHorizontalOverflow: horizontalOverflowPx > 2,
          h1AboveFold,
          ...(h1Rect ? { h1Rect } : {}),
        };

        return {
          url: currentUrl,
          title: document.title || "",
          viewport: { width: window.innerWidth, height: window.innerHeight },
          documentHeight: document.body?.scrollHeight ?? 0,
          sectionCount: document.querySelectorAll("section").length,
          canvasCount: document.querySelectorAll("canvas").length,
          svgCount: document.querySelectorAll("svg").length,
          loadedFonts: Array.from(new Set(loadedFonts)).slice(0, 12),
          blockingOverlay,
          interactiveElements,
          elements,
          responsiveChecks,
        };
      },
      { pageUrl, customSelectors: selectors }
    );
  }

  async collectAnimations(): Promise<AnimationTelemetry> {
    const pageUrl = await this.page.url();
    return await this.page.evaluate<AnimationTelemetry, { pageUrl: string }>(
      ({ pageUrl: currentUrl }): AnimationTelemetry => {
        const cssEscape = (value: string): string =>
          typeof CSS !== "undefined" && typeof CSS.escape === "function"
            ? CSS.escape(value)
            : value.replace(/[^a-zA-Z0-9_-]/g, "\\$&");

        const selectorFor = (el: Element): string => {
          if (el.id) return `#${cssEscape(el.id)}`;
          const parts: string[] = [];
          let node: Element | null = el;
          while (node && node.nodeType === 1 && parts.length < 4) {
            let part = node.tagName.toLowerCase();
            if (node.parentElement) {
              const current = node;
              const siblings = Array.from(node.parentElement.children).filter(
                (child) => child.tagName === current.tagName
              );
              if (siblings.length > 1) {
                part += `:nth-of-type(${siblings.indexOf(current) + 1})`;
              }
            }
            parts.unshift(part);
            node = node.parentElement;
          }
          return parts.join(" > ");
        };

        const parseDurationMs = (value: string): number => {
          const trimmed = value.trim();
          if (trimmed.endsWith("ms")) return parseFloat(trimmed);
          if (trimmed.endsWith("s")) return parseFloat(trimmed) * 1000;
          return 0;
        };

        const hasPositiveDuration = (value: string): boolean =>
          value
            .split(",")
            .map((part) => parseDurationMs(part))
            .some((ms) => Number.isFinite(ms) && ms > 0);

        const rawAnimations =
          typeof document.getAnimations === "function"
            ? document.getAnimations().slice(0, 30)
            : [];

        const webAnimations = rawAnimations.map((animation) => {
          const effect = animation.effect as KeyframeEffect | null;
          const target = effect?.target ?? null;
          const timing = effect?.getTiming?.();
          const computed = effect?.getComputedTiming?.();
          const animationWithName = animation as Animation & { animationName?: string };
          const rawDuration = timing?.duration;
          return {
            selector: target ? selectorFor(target) : null,
            animationName:
              typeof animationWithName.animationName === "string"
                ? animationWithName.animationName
                : null,
            playState: animation.playState,
            currentTime:
              typeof animation.currentTime === "number" ? animation.currentTime : null,
            durationMs:
              typeof rawDuration === "number" && Number.isFinite(rawDuration)
                ? rawDuration
                : null,
            iterations:
              computed && typeof computed.iterations === "number"
                ? computed.iterations
                : null,
            easing: timing?.easing ?? null,
            targetTag: target ? target.tagName.toLowerCase() : null,
          };
        });

        const cssAnimations: AnimationTelemetry["cssAnimations"] = [];
        const cssTransitions: AnimationTelemetry["cssTransitions"] = [];
        let animatedElementCount = 0;

        const allElements = Array.from(document.querySelectorAll("*")).slice(0, 2500);
        for (const el of allElements) {
          const s = window.getComputedStyle(el);
          const animationName = s.animationName || "none";
          if (
            animationName !== "none" &&
            hasPositiveDuration(s.animationDuration || "0s")
          ) {
            animatedElementCount++;
            if (cssAnimations.length < 25) {
              cssAnimations.push({
                selector: selectorFor(el),
                name: animationName,
                duration: s.animationDuration,
                delay: s.animationDelay,
                timingFunction: s.animationTimingFunction,
                iterationCount: s.animationIterationCount,
                direction: s.animationDirection,
                fillMode: s.animationFillMode,
                playState: s.animationPlayState,
              });
            }
          }

          const transitionProperty = s.transitionProperty || "none";
          if (
            transitionProperty !== "none" &&
            hasPositiveDuration(s.transitionDuration || "0s")
          ) {
            animatedElementCount++;
            if (cssTransitions.length < 25) {
              cssTransitions.push({
                selector: selectorFor(el),
                properties: transitionProperty,
                durations: s.transitionDuration,
                delays: s.transitionDelay,
                timingFunctions: s.transitionTimingFunction,
              });
            }
          }
        }

        const canvases = Array.from(document.querySelectorAll("canvas"))
          .slice(0, 10)
          .map((canvas) => ({
            selector: selectorFor(canvas),
            width: canvas.width,
            height: canvas.height,
          }));

        return {
          url: currentUrl,
          title: document.title || "",
          reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
          animatedElementCount,
          webAnimations,
          cssAnimations,
          cssTransitions,
          canvases,
        };
      },
      { pageUrl }
    );
  }

  async measurePixelContrast(maxElements = 8): Promise<ContrastSample[]> {
    interface ContrastTarget {
      idx: number;
      selector: string;
      tag: string;
      role: ContrastRole;
      textSample: string;
      fgColor: string;
      fontSize: string;
      fontWeight: string;
      rect: { x: number; y: number; width: number; height: number };
    }

    const targets = await this.page.evaluate<ContrastTarget[], { maxElements: number }>(
      ({ maxElements: limit }): ContrastTarget[] => {
        const cssEscape = (value: string): string =>
          typeof CSS !== "undefined" && typeof CSS.escape === "function"
            ? CSS.escape(value)
            : value.replace(/[^a-zA-Z0-9_-]/g, "\\$&");

        const selectorFor = (el: Element): string => {
          if (el.id) return `#${cssEscape(el.id)}`;
          const parts: string[] = [];
          let node: Element | null = el;
          while (node && node.nodeType === 1 && parts.length < 4) {
            let part = node.tagName.toLowerCase();
            if (node.parentElement) {
              const current = node;
              const siblings = Array.from(node.parentElement.children).filter(
                (child) => child.tagName === current.tagName
              );
              if (siblings.length > 1) {
                part += `:nth-of-type(${siblings.indexOf(current) + 1})`;
              }
            }
            parts.unshift(part);
            node = node.parentElement;
          }
          return parts.join(" > ");
        };

        const getClippedTextRect = (
          el: HTMLElement
        ): { x: number; y: number; width: number; height: number } | null => {
          let rect: DOMRect | null = null;
          try {
            const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
            let minX = Infinity;
            let minY = Infinity;
            let maxX = -Infinity;
            let maxY = -Infinity;
            let found = false;
            let textNode = walker.nextNode();
            while (textNode) {
              if ((textNode.textContent ?? "").trim().length > 0) {
                const range = document.createRange();
                range.selectNodeContents(textNode);
                const r = range.getBoundingClientRect();
                if (r.width > 0 && r.height > 0) {
                  minX = Math.min(minX, r.left);
                  minY = Math.min(minY, r.top);
                  maxX = Math.max(maxX, r.right);
                  maxY = Math.max(maxY, r.bottom);
                  found = true;
                }
              }
              textNode = walker.nextNode();
            }
            if (found) {
              rect = new DOMRect(minX, minY, maxX - minX, maxY - minY);
            }
          } catch {
            rect = null;
          }

          const fallback = rect ?? el.getBoundingClientRect();
          const left = Math.max(0, fallback.left);
          const top = Math.max(0, fallback.top);
          const right = Math.min(window.innerWidth, fallback.right);
          const bottom = Math.min(window.innerHeight, fallback.bottom);
          const width = right - left;
          const height = bottom - top;
          if (width < 8 || height < 8) return null;
          return { x: left, y: top, width, height };
        };

        const buckets: Array<{
          selector: string;
          max: number;
          role: (el: HTMLElement) => ContrastRole;
        }> = [
          { selector: "h1, h2, h3", max: 3, role: () => "heading" },
          {
            selector: 'main a[href], main button, header a[href], header button, [role="button"]',
            max: 3,
            role: (el) =>
              el.tagName.toLowerCase() === "button" || el.getAttribute("role") === "button"
                ? "cta"
                : "link",
          },
          { selector: "main p, article p, section p, p", max: 2, role: () => "body" },
        ];

        const seen = new Set<Element>();
        const selected: ContrastTarget[] = [];

        for (const bucket of buckets) {
          let count = 0;
          const nodes = Array.from(document.querySelectorAll(bucket.selector));
          for (const node of nodes) {
            if (count >= bucket.max || selected.length >= limit) break;
            if (seen.has(node)) continue;
            const el = node as HTMLElement;
            const s = window.getComputedStyle(el);
            if (s.display === "none" || s.visibility === "hidden") continue;
            const opacity = Number.parseFloat(s.opacity);
            if (Number.isFinite(opacity) && opacity <= 0.1) continue;
            const text = (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
            if (!text) continue;
            const rect = getClippedTextRect(el);
            if (!rect) continue;

            const idx = selected.length;
            el.setAttribute("data-microspark-contrast-id", String(idx));
            seen.add(el);
            selected.push({
              idx,
              selector: selectorFor(el),
              tag: el.tagName.toLowerCase(),
              role: bucket.role(el),
              textSample: text,
              fgColor: s.color,
              fontSize: s.fontSize,
              fontWeight: s.fontWeight,
              rect,
            });
            count++;
          }
        }

        return selected;
      },
      { maxElements }
    );

    if (targets.length === 0) return [];

    let pngBase64: string;
    try {
      await this.page.evaluate(() => {
        const existing = document.getElementById("__microspark_pixel_behind__");
        if (existing) existing.remove();
        const style = document.createElement("style");
        style.id = "__microspark_pixel_behind__";
        style.textContent = `
          [data-microspark-contrast-id], [data-microspark-contrast-id] * {
            color: transparent !important;
            -webkit-text-fill-color: transparent !important;
            text-shadow: none !important;
            -webkit-text-stroke-color: transparent !important;
            caret-color: transparent !important;
          }
        `;
        document.head.appendChild(style);
        return new Promise<void>((resolve) => {
          requestAnimationFrame(() => {
            requestAnimationFrame(() => resolve());
          });
        });
      });

      const pngBuffer = await this.page.screenshot({
        type: "png",
        fullPage: false,
        scale: "css",
      });
      pngBase64 = Buffer.from(pngBuffer).toString("base64");
    } finally {
      await this.page
        .evaluate(() => {
          const style = document.getElementById("__microspark_pixel_behind__");
          if (style) style.remove();
          document
            .querySelectorAll("[data-microspark-contrast-id]")
            .forEach((el) => el.removeAttribute("data-microspark-contrast-id"));
          return new Promise<void>((resolve) => {
            requestAnimationFrame(() => resolve());
          });
        })
        .catch(() => {});
    }

    const pixelSamplesByIdx = await this.page.evaluate<
      Array<{ idx: number; pixels: Array<[number, number, number]> }>,
      {
        pngBase64: string;
        rects: Array<{
          idx: number;
          rect: { x: number; y: number; width: number; height: number };
        }>;
      }
    >(
      async ({ pngBase64: encoded, rects }) => {
        const binary = atob(encoded);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: "image/png" });
        const bitmap = await createImageBitmap(blob);

        try {
          const canvas = document.createElement("canvas");
          canvas.width = bitmap.width;
          canvas.height = bitmap.height;
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (!ctx) return [];
          ctx.drawImage(bitmap, 0, 0);

          const sx = bitmap.width / (window.innerWidth || bitmap.width);
          const sy = bitmap.height / (window.innerHeight || bitmap.height);
          const maxSamplesPerRect = 256;

          return rects.map(({ idx, rect }) => {
            const x = Math.max(0, Math.floor(rect.x * sx));
            const y = Math.max(0, Math.floor(rect.y * sy));
            const w = Math.max(1, Math.min(bitmap.width - x, Math.ceil(rect.width * sx)));
            const h = Math.max(1, Math.min(bitmap.height - y, Math.ceil(rect.height * sy)));

            const data = ctx.getImageData(x, y, w, h).data;
            const totalPixels = w * h;
            const stride = Math.max(1, Math.floor(totalPixels / maxSamplesPerRect));
            const pixels: Array<[number, number, number]> = [];
            for (let p = 0; p < totalPixels && pixels.length < maxSamplesPerRect; p += stride) {
              const offset = p * 4;
              pixels.push([data[offset], data[offset + 1], data[offset + 2]]);
            }
            return { idx, pixels };
          });
        } finally {
          bitmap.close();
        }
      },
      {
        pngBase64,
        rects: targets.map((t) => ({ idx: t.idx, rect: t.rect })),
      }
    );

    const sampleMap = new Map<number, Array<[number, number, number]>>(
      pixelSamplesByIdx.map((entry) => [entry.idx, entry.pixels])
    );

    const results: ContrastSample[] = [];
    for (const target of targets) {
      const bgSamples = sampleMap.get(target.idx);
      if (!bgSamples) continue;
      const built = buildContrastSample({
        selector: target.selector,
        tag: target.tag,
        role: target.role,
        textSample: target.textSample,
        fgColor: target.fgColor,
        fontSize: target.fontSize,
        fontWeight: target.fontWeight,
        bgSamples,
      });
      if (built) results.push(built);
    }

    return results;
  }

  async captureScreenshot(options: CaptureScreenshotOptions = {}): Promise<ScreenshotResult> {
    const viewportOnly = options.viewportOnly ?? false;
    const telemetry = await this.collectTelemetry();

    const hasContent = await this.page.evaluate(() => {
      const textLen = (document.body?.innerText ?? "").trim().length;
      const visualEls = document.querySelectorAll("canvas, svg, img").length;
      return textLen > 0 || visualEls > 0;
    });

    if (!hasContent) {
      throw new Error(
        `A página em ${telemetry.url} renderizou vazia (sem texto ou elementos visuais no DOM). Verifique erros de console/runtime antes de auditar.`
      );
    }

    // Respect Groq vision limits and keep vision token footprint low (1440px CSS width)
    const docHeight = Math.max(telemetry.documentHeight || 900, 900);
    const clipWidth = telemetry.viewport.width || DEFAULT_VIEWPORT.width;

    let screenshotBuffer = await this.page.screenshot({
      type: "jpeg",
      quality: 82,
      scale: "css",
      ...(viewportOnly
        ? { fullPage: false }
        : docHeight > MAX_CSS_HEIGHT
          ? { clip: { x: 0, y: 0, width: clipWidth, height: MAX_CSS_HEIGHT } }
          : { fullPage: true }),
    });

    if (screenshotBuffer.length > 2_850_000) {
      screenshotBuffer = await this.page.screenshot({
        type: "jpeg",
        quality: 65,
        scale: "css",
        ...(viewportOnly
          ? { fullPage: false }
          : docHeight > MAX_CSS_HEIGHT
            ? { clip: { x: 0, y: 0, width: clipWidth, height: MAX_CSS_HEIGHT } }
            : { fullPage: true }),
      });
    }

    if (!telemetry.blockingOverlay) {
      telemetry.contrastSamples = await this.measurePixelContrast().catch(() => []);
    }

    return {
      base64: Buffer.from(screenshotBuffer).toString("base64"),
      mimeType: "image/jpeg",
      telemetry,
    };
  }

  /** Captura estruturada rápida: navegação, espera de fontes, scroll gradual, telemetria e screenshot. */
  async captureStructured(url: string): Promise<ScreenshotResult> {
    const nav = await this.navigate(url, {
      waitForAssets: true,
      scroll: true,
      settleMs: 1200,
      focusHash: true,
    });
    return await this.captureScreenshot({
      viewportOnly: nav.focusedHash,
    });
  }

  /** Redimensiona o viewport na mesma sessão e aguarda o layout assentar. */
  async setViewport(width: number, height: number): Promise<void> {
    await this.page.setViewportSize(width, height);
    await this.page.evaluate(() => {
      window.scrollTo(0, 0);
      return new Promise<void>((resolve) => {
        requestAnimationFrame(() => resolve());
      });
    });
    await this.page.waitForTimeout(350);
  }

  /** Captura múltiplos viewports sequencialmente reutilizando a mesma sessão Stagehand. */
  async captureMultiViewport(
    url: string,
    presets: ViewportCaptureSpec[] = MULTI_VIEWPORT_PRESETS
  ): Promise<MultiViewportCapture[]> {
    const list = presets.length > 0 ? presets : MULTI_VIEWPORT_PRESETS;
    const first = list[0];
    await this.setViewport(first.width, first.height).catch(() => {});

    const nav = await this.navigate(url, {
      waitForAssets: true,
      scroll: true,
      settleMs: 1200,
      focusHash: true,
    });

    const firstShot = await this.captureScreenshot({
      viewportOnly: nav.focusedHash ? true : first.viewportOnly,
    });

    const captures: MultiViewportCapture[] = [
      {
        name: first.name,
        width: first.width,
        height: first.height,
        viewportOnly: nav.focusedHash ? true : first.viewportOnly,
        shot: firstShot,
      },
    ];

    if (firstShot.telemetry.blockingOverlay) {
      return captures;
    }

    for (let i = 1; i < list.length; i++) {
      const preset = list[i];
      await this.setViewport(preset.width, preset.height);
      const shot = await this.captureScreenshot({
        viewportOnly: preset.viewportOnly,
      });
      captures.push({
        name: preset.name,
        width: preset.width,
        height: preset.height,
        viewportOnly: preset.viewportOnly,
        shot,
      });
    }

    await this.setViewport(first.width, first.height).catch(() => {});
    return captures;
  }

  /** Coleta inventário funcional leve (links, botões, formulários e headings visíveis). */
  async collectFunctionalSnapshot(): Promise<FunctionalSnapshot> {
    const pageUrl = await this.page.url();
    return await this.page.evaluate<FunctionalSnapshot, { pageUrl: string; capturedAt: string }>(
      ({ pageUrl: currentUrl, capturedAt }): FunctionalSnapshot => {
        const cssEscape = (value: string): string =>
          typeof CSS !== "undefined" && typeof CSS.escape === "function"
            ? CSS.escape(value)
            : value.replace(/[^a-zA-Z0-9_-]/g, "\\$&");

        const selectorFor = (el: Element): string => {
          if (el.id) return `#${cssEscape(el.id)}`;
          const parts: string[] = [];
          let node: Element | null = el;
          while (node && node.nodeType === 1 && parts.length < 4) {
            let part = node.tagName.toLowerCase();
            if (node.parentElement) {
              const current = node;
              const siblings = Array.from(node.parentElement.children).filter(
                (child) => child.tagName === current.tagName
              );
              if (siblings.length > 1) {
                part += `:nth-of-type(${siblings.indexOf(current) + 1})`;
              }
            }
            parts.unshift(part);
            node = node.parentElement;
          }
          return parts.join(" > ");
        };

        const isVisible = (el: Element): boolean => {
          const s = window.getComputedStyle(el);
          if (s.display === "none" || s.visibility === "hidden") return false;
          const opacity = Number.parseFloat(s.opacity);
          if (Number.isFinite(opacity) && opacity === 0) return false;
          const rect = el.getBoundingClientRect();
          return rect.width > 0 || rect.height > 0;
        };

        const cleanText = (value: string | null | undefined, max = 100): string =>
          (value ?? "").trim().replace(/\s+/g, " ").slice(0, max);

        const links: FunctionalLink[] = [];
        const seenLinks = new Set<string>();
        for (const el of Array.from(document.querySelectorAll("a[href]"))) {
          if (!isVisible(el)) continue;
          const href = (el.getAttribute("href") ?? "").trim();
          const text = cleanText(
            el.getAttribute("aria-label") || el.getAttribute("title") || el.textContent
          );
          const key = `${href}|${text.toLowerCase()}`;
          if (!href || seenLinks.has(key)) continue;
          seenLinks.add(key);
          links.push({ href, text });
        }

        const buttons: FunctionalButton[] = [];
        const seenButtons = new Set<string>();
        for (const el of Array.from(
          document.querySelectorAll(
            'button, [role="button"], [role="tab"], summary, input[type="submit"], input[type="button"]'
          )
        )) {
          if (!isVisible(el)) continue;
          const inputEl = el as HTMLInputElement;
          const text = cleanText(
            el.getAttribute("aria-label") ||
              el.getAttribute("title") ||
              (el.tagName.toLowerCase() === "input" ? inputEl.value : el.textContent)
          );
          const selector = selectorFor(el);
          const key = `${text.toLowerCase()}|${el.getAttribute("type") ?? ""}|${el.getAttribute("role") ?? ""}`;
          if (seenButtons.has(key)) continue;
          seenButtons.add(key);

          const entry: FunctionalButton = { text, selector };
          const type = el.getAttribute("type");
          const role = el.getAttribute("role");
          const ariaExpanded = el.getAttribute("aria-expanded");
          const ariaControls = el.getAttribute("aria-controls");
          const ariaHasPopup = el.getAttribute("aria-haspopup");
          if (type) entry.type = type;
          if (role) entry.role = role;
          if (ariaExpanded !== null) entry.ariaExpanded = ariaExpanded;
          if (ariaControls !== null) entry.ariaControls = ariaControls;
          if (ariaHasPopup !== null) entry.ariaHasPopup = ariaHasPopup;
          buttons.push(entry);
        }

        const forms: FunctionalForm[] = [];
        for (const formEl of Array.from(document.querySelectorAll("form"))) {
          if (!isVisible(formEl)) continue;
          const fields = Array.from(
            formEl.querySelectorAll('input:not([type="hidden"]), textarea, select')
          ).map((field) => {
            const id = field.getAttribute("id");
            const labelEl = id ? document.querySelector(`label[for="${cssEscape(id)}"]`) : null;
            const type = field.getAttribute("type") ?? undefined;
            const name = field.getAttribute("name") ?? undefined;
            const label = cleanText(
              field.getAttribute("aria-label") ||
                labelEl?.textContent ||
                field.getAttribute("placeholder"),
              60
            );
            return {
              tag: field.tagName.toLowerCase(),
              ...(type ? { type } : {}),
              ...(name ? { name } : {}),
              ...(label ? { label } : {}),
            };
          });
          forms.push({
            action: (formEl.getAttribute("action") ?? "").trim(),
            method: (formEl.getAttribute("method") ?? "get").trim().toLowerCase(),
            fields,
          });
        }

        const headings: FunctionalHeading[] = [];
        const seenHeadings = new Set<string>();
        for (const h of Array.from(document.querySelectorAll("h1, h2, h3"))) {
          if (!isVisible(h)) continue;
          const level = h.tagName.toLowerCase() as "h1" | "h2" | "h3";
          const text = cleanText(h.textContent, 120);
          if (!text) continue;
          const key = `${level}|${text.toLowerCase()}`;
          if (seenHeadings.has(key)) continue;
          seenHeadings.add(key);
          headings.push({ level, text });
        }

        return {
          url: currentUrl,
          capturedAt,
          title: document.title || "",
          links,
          buttons,
          forms,
          headings,
        };
      },
      { pageUrl, capturedAt: new Date().toISOString() }
    );
  }

  /**
   * Executa até `maxInteractions` (máx. 5) verificações interativas read-only determinísticas
   * via DOM, bloqueando submits/ações destrutivas e registrando evidência observável.
   */
  async runSafeInteractiveChecks(
    options: { maxInteractions?: number } = {}
  ): Promise<InteractionCheckResult[]> {
    const limit = Math.max(1, Math.min(5, options.maxInteractions ?? 5));
    const baseUrl = await this.page.url();

    interface Candidate {
      selector: string;
      tag: string;
      role?: string;
      type?: string;
      text: string;
      kind: "toggle" | "tab" | "summary" | "button" | "input";
    }

    const candidates = await this.page.evaluate<Candidate[]>(() => {
      const cssEscape = (value: string): string =>
        typeof CSS !== "undefined" && typeof CSS.escape === "function"
          ? CSS.escape(value)
          : value.replace(/[^a-zA-Z0-9_-]/g, "\\$&");

      const selectorFor = (el: Element): string => {
        if (el.id) return `#${cssEscape(el.id)}`;
        const parts: string[] = [];
        let node: Element | null = el;
        while (node && node.nodeType === 1 && parts.length < 4) {
          let part = node.tagName.toLowerCase();
          if (node.parentElement) {
            const current = node;
            const siblings = Array.from(node.parentElement.children).filter(
              (child) => child.tagName === current.tagName
            );
            if (siblings.length > 1) {
              part += `:nth-of-type(${siblings.indexOf(current) + 1})`;
            }
          }
          parts.unshift(part);
          node = node.parentElement;
        }
        return parts.join(" > ");
      };

      const isVisible = (el: Element): boolean => {
        const s = window.getComputedStyle(el);
        if (s.display === "none" || s.visibility === "hidden") return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      };

      const clean = (s: string | null | undefined): string =>
        (s ?? "").trim().replace(/\s+/g, " ").slice(0, 60);

      const list: Candidate[] = [];
      const seen = new Set<Element>();
      const push = (el: Element, kind: Candidate["kind"]) => {
        if (seen.has(el) || !isVisible(el)) return;
        seen.add(el);
        list.push({
          selector: selectorFor(el),
          tag: el.tagName.toLowerCase(),
          role: el.getAttribute("role") ?? undefined,
          type: el.getAttribute("type") ?? undefined,
          text: clean(
            el.getAttribute("aria-label") ||
              el.getAttribute("title") ||
              el.getAttribute("placeholder") ||
              el.textContent
          ),
          kind,
        });
      };

      document.querySelectorAll("[aria-expanded], [aria-haspopup]").forEach((el) => push(el, "toggle"));
      document.querySelectorAll('[role="tab"]').forEach((el) => push(el, "tab"));
      document.querySelectorAll("summary").forEach((el) => push(el, "summary"));
      document.querySelectorAll('button, [role="button"]').forEach((el) => push(el, "button"));
      const firstInput = Array.from(
        document.querySelectorAll('input:not([type="hidden"]):not([type="submit"]):not([type="button"]), textarea')
      ).find((el) => isVisible(el));
      if (firstInput) push(firstInput, "input");

      return list;
    });

    const results: InteractionCheckResult[] = [];
    let executed = 0;

    for (const candidate of candidates) {
      if (executed >= limit) break;
      if (
        candidate.kind !== "input" &&
        !isSafeInteractiveCandidate({
          text: candidate.text,
          type: candidate.type,
          baseUrl,
        })
      ) {
        results.push({
          target: candidate.text || candidate.selector,
          action: candidate.kind,
          engine: "dom",
          status: "SKIPPED",
          evidence: "Bloqueado pela guarda read-only (submit ou ação potencialmente destrutiva).",
        });
        continue;
      }

      executed++;
      const label = candidate.text || candidate.selector;

      if (candidate.kind === "input") {
        const focused = await this.page
          .evaluate<boolean, string>((sel) => {
            const el = document.querySelector(sel) as HTMLElement | null;
            if (!el) return false;
            el.focus();
            return document.activeElement === el;
          }, candidate.selector)
          .catch(() => false);
        results.push({
          target: label,
          action: "focus",
          engine: "dom",
          status: focused ? "PASS" : "BROKEN",
          evidence: focused
            ? "Campo recebeu foco corretamente (sem submit)."
            : "Não foi possível focar o campo.",
        });
        continue;
      }

      const outcome = await this.page
        .evaluate<
          { clicked: boolean; changed: boolean; evidence: string },
          { selector: string; kind: Candidate["kind"] }
        >(
          async ({ selector, kind }) => {
            const el = document.querySelector(selector) as HTMLElement | null;
            if (!el) return { clicked: false, changed: false, evidence: "Elemento não encontrado." };

            const snap = () => ({
              hash: window.location.hash,
              ariaExpanded: el.getAttribute("aria-expanded"),
              ariaSelected: el.getAttribute("aria-selected"),
              detailsOpen: el.closest("details")?.open ?? null,
              openDialogs: document.querySelectorAll("dialog[open], [role='dialog']:not([hidden])").length,
              textLen: (document.body?.innerText ?? "").length,
            });

            const before = snap();
            el.click();
            await new Promise((resolve) => setTimeout(resolve, 200));
            const after = snap();

            const changes: string[] = [];
            if (before.ariaExpanded !== after.ariaExpanded) {
              changes.push(`aria-expanded: ${before.ariaExpanded} → ${after.ariaExpanded}`);
            }
            if (before.ariaSelected !== after.ariaSelected) {
              changes.push(`aria-selected: ${before.ariaSelected} → ${after.ariaSelected}`);
            }
            if (before.detailsOpen !== after.detailsOpen) {
              changes.push(`details.open: ${before.detailsOpen} → ${after.detailsOpen}`);
            }
            if (before.openDialogs !== after.openDialogs) {
              changes.push(`dialogs: ${before.openDialogs} → ${after.openDialogs}`);
            }
            if (before.hash !== after.hash) {
              changes.push(`hash: ${before.hash || "(vazio)"} → ${after.hash || "(vazio)"}`);
            }
            if (before.textLen !== after.textLen) {
              changes.push(`texto visível alterado (${before.textLen} → ${after.textLen} chars)`);
            }

            // Restaurar toggle/details ao estado inicial para manter sessão limpa
            if (
              (kind === "summary" && before.detailsOpen !== after.detailsOpen) ||
              (kind === "toggle" && before.ariaExpanded !== after.ariaExpanded)
            ) {
              el.click();
              await new Promise((resolve) => setTimeout(resolve, 80));
            }

            return {
              clicked: true,
              changed: changes.length > 0,
              evidence:
                changes.length > 0
                  ? changes.join("; ")
                  : "Clique executado sem mudança de estado observável.",
            };
          },
          { selector: candidate.selector, kind: candidate.kind }
        )
        .catch((err: unknown) => ({
          clicked: false,
          changed: false,
          evidence: err instanceof Error ? err.message : String(err),
        }));

      const requiresChange =
        candidate.kind === "toggle" || candidate.kind === "tab" || candidate.kind === "summary";
      const status: InteractionCheckResult["status"] =
        !outcome.clicked || (requiresChange && !outcome.changed) ? "BROKEN" : "PASS";

      results.push({
        target: label,
        action: `click (${candidate.kind})`,
        engine: "dom",
        status,
        evidence: outcome.evidence,
      });
    }

    return results;
  }

  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    try {
      await this.stagehand.close();
    } catch {
      // session already closed or browser unreachable
    }
    await this.browser.close().catch(() => {});
  }
}

export function compactTelemetryForPrompt(telemetry: PageTelemetry) {
  const { contrastSamples, ...rest } = telemetry;
  const gradeOrder: Record<ContrastSample["wcag"], number> = {
    FAIL: 0,
    AA: 1,
    AAA: 2,
  };
  const sortedSamples = (contrastSamples ?? [])
    .slice()
    .sort((a, b) => gradeOrder[a.wcag] - gradeOrder[b.wcag] || a.contrastRatio - b.contrastRatio);

  return {
    ...rest,
    interactiveElements: telemetry.interactiveElements.slice(0, 4),
    totalInteractiveElements: telemetry.interactiveElements.length,
    ...(sortedSamples.length > 0
      ? {
          realContrast: sortedSamples.slice(0, 6).map((c) => ({
            selector: c.selector,
            role: c.role,
            text: c.textSample,
            fg: c.fgColor,
            bg: c.bgHex,
            ratio: c.contrastRatio,
            wcag: c.wcag,
            large: c.isLargeText,
            ...(c.bgVariance && c.bgVariance >= 0.08 ? { bgVariance: c.bgVariance } : {}),
          })),
        }
      : {}),
  };
}

export function compactAnimationsForPrompt(animations: AnimationTelemetry) {
  return {
    url: animations.url,
    reducedMotion: animations.reducedMotion,
    animatedElementCount: animations.animatedElementCount,
    webAnimationsCount: animations.webAnimations.length,
    webAnimationsSample: animations.webAnimations.slice(0, 2),
    cssAnimationsSample: animations.cssAnimations.slice(0, 3),
    cssTransitionsSample: animations.cssTransitions.slice(0, 3),
    canvases: animations.canvases.slice(0, 3),
  };
}

export async function openBrowserSession(
  options: BrowserSessionOptions = {}
): Promise<BrowserSession> {
  return await BrowserSession.open(options);
}
