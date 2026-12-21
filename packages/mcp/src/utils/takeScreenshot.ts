import { BrowserSession } from "./browserSession.js";
import type { ScreenshotResult } from "./browserSession.js";

export type {
  AnimationTelemetry,
  BrowserSessionOptions,
  CaptureScreenshotOptions,
  ContrastRole,
  ContrastSample,
  ElementStyleSample,
  FunctionalSnapshot,
  InteractionCheckResult,
  InteractiveElementHint,
  MultiViewportCapture,
  NavigateOptions,
  NavigateResult,
  PageTelemetry,
  ResponsiveChecks,
  ScreenshotResult,
  ViewportCaptureSpec,
  ViewportPresetName,
} from "./browserSession.js";

export {
  BrowserSession,
  MULTI_VIEWPORT_PRESETS,
  normalizeUrl,
  openBrowserSession,
} from "./browserSession.js";

/**
 * Captura rápida/estruturada de uma página usando uma sessão local do Stagehand.
 * Mantém o mesmo contrato anterior (screenshot + telemetria) e sempre encerra
 * o browser/Stagehand ao final, inclusive em caso de erro.
 */
export async function takeScreenshot(url: string): Promise<ScreenshotResult> {
  const session = await BrowserSession.open();
  try {
    return await session.captureStructured(url);
  } finally {
    await session.close();
  }
}
