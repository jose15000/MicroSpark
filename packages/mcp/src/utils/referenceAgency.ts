import path from "node:path";
import { REFERENCE_ANALYST_SYSTEM_PROMPT } from "./prompts.js";
import { invokeJudgeModel, type JudgeMessageContent } from "./model.js";
import {
  BrowserSession,
  compactAnimationsForPrompt,
  compactTelemetryForPrompt,
  type AnimationTelemetry,
  type ScreenshotResult,
} from "./browserSession.js";
import {
  browserSessionManager,
  compactInteractionLogForPrompt,
  selectCapturesForJudge,
} from "./browserSessionManager.js";
import { saveScreenshot } from "./saveScreenshot.js";

export interface ReferenceOptions {
  screenshotPath?: string;
  focus?: string;
  sessionId?: string;
  captureIds?: string[];
  findings?: string;
  closeSession?: boolean;
}

export interface ReferenceCaptureImage {
  label: string;
  width: number;
  height: number;
  viewportOnly: boolean;
  mimeType: string;
  base64: string;
}

export interface AnalyzeReferenceResult {
  markdown: string;
  captures: ReferenceCaptureImage[];
}

interface ReferenceCaptureItem {
  label: string;
  width: number;
  height: number;
  viewportOnly: boolean;
  shot: ScreenshotResult;
  note?: string;
}

/**
 * Analisa um site de referência em modo single-shot (sem loop de agente no modelo juiz).
 * Quando `sessionId` é fornecido, lê capturas e `interactionLog` do buffer da sessão;
 * caso contrário, faz captura estruturada rápida por `url`, fecha o browser e envia
 * as evidências para o modelo juiz.
 */
export async function analyzeReference(
  url?: string,
  options: ReferenceOptions = {}
): Promise<AnalyzeReferenceResult> {
  if (!options.sessionId && !url) {
    throw new Error("Informe 'sessionId' ou 'url' para analisar uma referência.");
  }

  let captures: ReferenceCaptureItem[] = [];
  let animations: AnimationTelemetry | undefined;
  let interactionLogBlock = "";
  let targetUrl = url ?? "";

  if (options.sessionId) {
    const managed = browserSessionManager.getSession(options.sessionId);
    try {
      if (managed.captures.length === 0) {
        const shot = await managed.session.captureScreenshot({ viewportOnly: false });
        const anim = await managed.session.collectAnimations().catch(() => undefined);
        browserSessionManager.addCapture(options.sessionId, {
          label: "initial",
          url: shot.telemetry.url,
          viewport: shot.telemetry.viewport,
          viewportOnly: false,
          shot,
          ...(anim ? { animations: anim } : {}),
        });
      }

      const selected = selectCapturesForJudge(managed, options.captureIds, 4);
      captures = selected.map((cap) => ({
        label: cap.label,
        width: cap.viewport.width,
        height: cap.viewport.height,
        viewportOnly: cap.viewportOnly,
        shot: cap.shot,
        ...(cap.note ? { note: cap.note } : {}),
      }));
      targetUrl = captures[0].shot.telemetry.url;

      if (options.screenshotPath) {
        const parsed = path.parse(options.screenshotPath);
        for (let i = 0; i < captures.length; i++) {
          const cap = captures[i];
          const targetPath =
            i === 0
              ? options.screenshotPath
              : path.join(parsed.dir, `${parsed.name}-${cap.label}${parsed.ext || ".jpg"}`);
          await saveScreenshot(cap.shot, targetPath);
        }
      }

      animations =
        managed.latestAnimations ??
        selected.find((c) => c.animations)?.animations ??
        (await managed.session.collectAnimations().catch(() => undefined));

      if (managed.interactionLog.length > 0) {
        interactionLogBlock = `\nINTERACTION_LOG:${JSON.stringify(
          compactInteractionLogForPrompt(managed.interactionLog)
        )}`;
      }
    } finally {
      if (options.closeSession) {
        await browserSessionManager.closeSession(options.sessionId);
      }
    }
  } else {
    const session = await BrowserSession.open();
    try {
      const shot = await session.captureStructured(url!);
      targetUrl = shot.telemetry.url;

      if (options.screenshotPath) {
        await saveScreenshot(shot, options.screenshotPath);
      }

      animations = await session.collectAnimations().catch(() => undefined);
      captures = [
        {
          label: "reference",
          width: shot.telemetry.viewport.width,
          height: shot.telemetry.viewport.height,
          viewportOnly: false,
          shot,
        },
      ];
    } finally {
      await session.close();
    }
  }

  const primary = captures[0];
  const focusBlock = options.focus
    ? `\n\nSPECIFIC FOCUS REQUESTED BY USER:\n${options.focus}\nDocument the exact visual, DOM, layout, and motion mechanics visible for this focus (especially under Motion & Interaction and Microdetails).\n`
    : "";

  const findingsBlock = options.findings?.trim()
    ? `\n\nMAIN_AGENT_FINDINGS:\n${options.findings.trim()}\n`
    : "";

  const userText = `Design reference: ${targetUrl}${focusBlock}${findingsBlock}

Single-shot evidence attached (${captures.length} capture(s): ${captures.map((c) => `${c.label} ${c.width}x${c.height}`).join(", ")}).

DOM_TELEMETRY:${JSON.stringify(compactTelemetryForPrompt(primary.shot.telemetry))}${interactionLogBlock}${
    animations
      ? `\nANIMATION_TELEMETRY:${JSON.stringify(compactAnimationsForPrompt(animations))}`
      : ""
  }

Return ONLY the filled REFERENCE.md.`;

  const messageContent: Exclude<JudgeMessageContent, string> = [{ type: "text", text: userText }];

  for (const cap of captures) {
    messageContent.push({
      type: "text",
      text: `Screenshot [${cap.label}] ${cap.width}x${cap.height} (${cap.viewportOnly ? "viewport" : "full-page"})${cap.note ? ` — ${cap.note}` : ""}`,
    });
    messageContent.push({
      type: "image_url",
      image_url: {
        url: `data:${cap.shot.mimeType};base64,${cap.shot.base64}`,
      },
    });
  }

  const markdown = await invokeJudgeModel(REFERENCE_ANALYST_SYSTEM_PROMPT, messageContent);

  return {
    markdown,
    captures: captures.map((cap) => ({
      label: cap.label,
      width: cap.width,
      height: cap.height,
      viewportOnly: cap.viewportOnly,
      mimeType: cap.shot.mimeType,
      base64: cap.shot.base64,
    })),
  };
}
