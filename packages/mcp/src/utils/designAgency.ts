import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildDesignerSystemPrompt } from "./prompts.js";
import { invokeJudgeModel, type JudgeMessageContent } from "./model.js";
import {
  BrowserSession,
  MULTI_VIEWPORT_PRESETS,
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
import {
  compactFunctionalDiffForPrompt,
  compareFunctionalSnapshots,
  loadFunctionalSnapshot,
  saveFunctionalSnapshot,
} from "./functionalSnapshot.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const FALLBACK_MANIFESTO = `# Microspark Aesthetic Manifesto // Anti-AI Design System
- Assimetria intencional em vez de 3 cards idênticos ou heros centralizados monótonos.
- Tipografia monumental no H1 (text-7xl+) combinada com metadados monoespaçados.
- Superfícies táteis, shaders WebGL ou ruído SVG em vez de blur-blobs e glassmorphism barrento.
- Contraste real com bordas precisas de 1px em vez de sombras difusas pesadas.`;

export interface AuditOptions {
  referencePath?: string;
  intent?: string;
  screenshotPath?: string;
  device?: "desktop" | "mobile" | "all";
  saveSnapshotPath?: string;
  compareSnapshotPath?: string;
  expectedChanges?: string[];
  sessionId?: string;
  captureIds?: string[];
  findings?: string;
  closeSession?: boolean;
}

interface JudgeCaptureItem {
  label: string;
  width: number;
  height: number;
  viewportOnly: boolean;
  shot: ScreenshotResult;
  note?: string;
}

let cachedManifesto: string | null = null;

async function loadManifesto(): Promise<string> {
  if (cachedManifesto) return cachedManifesto;

  const candidates = [
    path.resolve(__dirname, "../DESIGN.md"),
    path.resolve(__dirname, "../../DESIGN.md"),
    path.resolve(__dirname, "../../../DESIGN.md"),
  ];

  for (const candidate of candidates) {
    try {
      cachedManifesto = await fs.readFile(candidate, "utf-8");
      return cachedManifesto;
    } catch {
      // tenta próximo caminho
    }
  }

  return FALLBACK_MANIFESTO;
}

async function saveCaptures(captures: JudgeCaptureItem[], screenshotPath: string): Promise<void> {
  const parsed = path.parse(screenshotPath);
  for (let i = 0; i < captures.length; i++) {
    const cap = captures[i];
    const targetPath =
      i === 0
        ? screenshotPath
        : path.join(parsed.dir, `${parsed.name}-${cap.label}${parsed.ext || ".jpg"}`);
    await saveScreenshot(cap.shot, targetPath);
  }
}

export async function startAgency(
  url?: string,
  options: AuditOptions = {}
): Promise<string> {
  if (!options.sessionId && !url) {
    throw new Error("Informe 'sessionId' ou 'url' para executar a auditoria.");
  }

  let captures: JudgeCaptureItem[] = [];
  let animations: AnimationTelemetry | undefined;
  let functionalDiffBlock = "";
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
        await saveCaptures(captures, options.screenshotPath);
      }

      if (options.saveSnapshotPath || options.compareSnapshotPath) {
        const currentSnapshot = await managed.session.collectFunctionalSnapshot();
        if (options.saveSnapshotPath) {
          await saveFunctionalSnapshot(currentSnapshot, options.saveSnapshotPath);
        }
        if (options.compareSnapshotPath) {
          const baseline = await loadFunctionalSnapshot(options.compareSnapshotPath);
          const diff = compareFunctionalSnapshots(
            baseline,
            currentSnapshot,
            options.expectedChanges ?? []
          );
          functionalDiffBlock = `\nFUNCTIONAL_INTEGRITY_DIFF:${JSON.stringify(
            compactFunctionalDiffForPrompt(diff)
          )}`;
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
    const device = options.device ?? "all";
    const initialViewport =
      device === "mobile"
        ? { width: 375, height: 844 }
        : { width: 1440, height: 900 };
    const session = await BrowserSession.open({ viewport: initialViewport });

    try {
      if (device === "all") {
        const multi = await session.captureMultiViewport(url!, MULTI_VIEWPORT_PRESETS);
        captures = multi.map((cap) => ({
          label: cap.name,
          width: cap.width,
          height: cap.height,
          viewportOnly: cap.viewportOnly,
          shot: cap.shot,
        }));
      } else {
        const shot = await session.captureStructured(url!);
        captures = [
          {
            label: device,
            width: initialViewport.width,
            height: initialViewport.height,
            viewportOnly: false,
            shot,
          },
        ];
      }

      targetUrl = captures[0].shot.telemetry.url;

      if (options.screenshotPath) {
        await saveCaptures(captures, options.screenshotPath);
      }

      if (options.saveSnapshotPath || options.compareSnapshotPath) {
        const currentSnapshot = await session.collectFunctionalSnapshot();
        if (options.saveSnapshotPath) {
          await saveFunctionalSnapshot(currentSnapshot, options.saveSnapshotPath);
        }
        if (options.compareSnapshotPath) {
          const baseline = await loadFunctionalSnapshot(options.compareSnapshotPath);
          const diff = compareFunctionalSnapshots(
            baseline,
            currentSnapshot,
            options.expectedChanges ?? []
          );
          functionalDiffBlock = `\nFUNCTIONAL_INTEGRITY_DIFF:${JSON.stringify(
            compactFunctionalDiffForPrompt(diff)
          )}`;
        }
      }

      animations = await session.collectAnimations().catch(() => undefined);
    } finally {
      // Fecha o browser antes da inferência do modelo juiz para liberar memória.
      await session.close();
    }
  }

  const manifesto = await loadManifesto();

  let referenceMd: string | undefined;
  if (options.referencePath) {
    try {
      referenceMd = await fs.readFile(path.resolve(options.referencePath), "utf-8");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(`Não foi possível ler referencePath (${options.referencePath}): ${msg}`);
    }
  }

  const primary = captures[0];
  const shot = primary.shot;

  const intentLine = options.intent
    ? `\nContexto / Intenção declarada da marca: ${options.intent}\n`
    : "";

  const findingsBlock = options.findings?.trim()
    ? `\nMAIN_AGENT_FINDINGS:\n${options.findings.trim()}\n`
    : "";

  const overlayWarning = shot.telemetry.blockingOverlay
    ? `\nALERTA DE CAPTURA: \`DOM_TELEMETRY.blockingOverlay\` detectou um overlay bloqueando ${Math.round(
        shot.telemetry.blockingOverlay.viewportCoverage * 100
      )}% da primeira dobra (${shot.telemetry.blockingOverlay.selector}, zIndex=${
        shot.telemetry.blockingOverlay.zIndex
      }${
        shot.telemetry.blockingOverlay.textSample
          ? `, texto="${shot.telemetry.blockingOverlay.textSample}"`
          : ""
      }). Retorne Status: RECAPTURE imediatamente citando os dados do bloqueio.\n`
    : "";

  const multiCaptureTelemetryBlock =
    captures.length > 1
      ? `\nMULTI_VIEWPORT_TELEMETRY:${JSON.stringify(
          captures.map((cap) => {
            const compact = compactTelemetryForPrompt(cap.shot.telemetry);
            return {
              label: cap.label,
              url: cap.shot.telemetry.url,
              viewport: `${cap.width}x${cap.height}`,
              viewportOnly: cap.viewportOnly,
              documentHeight: compact.documentHeight,
              responsiveChecks: compact.responsiveChecks,
              ...(compact.realContrast ? { realContrast: compact.realContrast } : {}),
              ...(cap.note ? { note: cap.note } : {}),
            };
          })
        )}`
      : "";

  const userText = `Audite: ${targetUrl}${intentLine}${overlayWarning}
Evidências em modo single-shot (${captures.length} captura(s): ${captures.map((c) => `${c.label} ${c.width}x${c.height}`).join(", ")}).

DOM_TELEMETRY:${JSON.stringify(compactTelemetryForPrompt(shot.telemetry))}${multiCaptureTelemetryBlock}${functionalDiffBlock}${interactionLogBlock}${findingsBlock}${
    animations
      ? `\nANIMATION_TELEMETRY:${JSON.stringify(compactAnimationsForPrompt(animations))}`
      : ""
  }`;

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

  return await invokeJudgeModel(
    buildDesignerSystemPrompt(manifesto, referenceMd),
    messageContent
  );
}
