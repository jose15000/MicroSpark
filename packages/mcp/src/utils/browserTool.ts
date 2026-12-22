import path from "node:path";
import { z } from "zod";
import {
  MULTI_VIEWPORT_PRESETS,
  compactAnimationsForPrompt,
  compactTelemetryForPrompt,
  type ViewportPresetName,
} from "./browserSession.js";
import {
  browserSessionManager,
  type CapturedEvidence,
} from "./browserSessionManager.js";
import { DESTRUCTIVE_ACTION_REGEX } from "./functionalSnapshot.js";
import { saveScreenshot } from "./saveScreenshot.js";

export const BROWSER_TOOL_DESCRIPTION =
  "Controla uma sessão local Stagehand/Chromium em nome do modelo principal para explorar a implementação ou referência antes de chamar o modelo juiz. Fluxo recomendado: navigate (abre ou reutiliza sessionId) -> observe/act/extract/viewport -> capture/inspect (salva screenshots e telemetria no buffer da sessão sem inflar o contexto) -> passar sessionId + findings para audit, references ou verify_integrity -> close.";

const VIEWPORT_DIMENSIONS: Record<ViewportPresetName, { width: number; height: number }> = {
  desktop: { width: 1440, height: 900 },
  laptop: { width: 1280, height: 800 },
  mobile: { width: 375, height: 844 },
};

export const browserToolSchema = {
  action: z
    .enum([
      "navigate",
      "observe",
      "act",
      "extract",
      "viewport",
      "capture",
      "inspect",
      "status",
      "close",
    ])
    .describe("Ação a executar na sessão Stagehand/Chromium."),
  sessionId: z
    .string()
    .optional()
    .describe("ID da sessão (opcional apenas em 'navigate' e 'status'; obrigatório nas demais ações)."),
  url: z
    .string()
    .optional()
    .describe("URL alvo (obrigatório em 'navigate')."),
  instruction: z
    .string()
    .optional()
    .describe("Instrução em linguagem natural para 'observe' (opcional), 'act' ou 'extract' (obrigatório)."),
  schema: z
    .union([z.record(z.string(), z.unknown()), z.string()])
    .optional()
    .describe("JSON Schema opcional (objeto ou string JSON) para 'extract'."),
  preset: z
    .enum(["desktop", "laptop", "mobile"])
    .optional()
    .describe("Preset de viewport para 'navigate' ou 'viewport' (desktop 1440x900, laptop 1280x800, mobile 375x844)."),
  width: z
    .number()
    .int()
    .min(200)
    .max(3840)
    .optional()
    .describe("Largura customizada do viewport em px."),
  height: z
    .number()
    .int()
    .min(200)
    .max(3840)
    .optional()
    .describe("Altura customizada do viewport em px."),
  scroll: z
    .boolean()
    .optional()
    .describe("Se true em 'navigate', executa scroll gradual para ativar lazy loads e reveals."),
  settleMs: z
    .number()
    .int()
    .min(0)
    .max(10000)
    .optional()
    .describe("Tempo de espera após load em 'navigate' (padrão 1200ms)."),
  readOnly: z
    .boolean()
    .optional()
    .describe("Se true em 'act', bloqueia ações destrutivas/submit e saída do domínio (útil para QA)."),
  label: z
    .string()
    .optional()
    .describe("Rótulo curto da captura para identificar o estado no buffer (ex.: 'hero', 'modal-aberto')."),
  fullPage: z
    .boolean()
    .optional()
    .describe("Se true em 'capture', captura a página inteira (padrão: apenas viewport quando false)."),
  multiViewport: z
    .boolean()
    .optional()
    .describe("Se true em 'capture', captura os 3 viewports (desktop, laptop dobra, mobile) na mesma sessão."),
  includeAnimations: z
    .boolean()
    .optional()
    .describe("Se true, coleta ANIMATION_TELEMETRY em 'capture' (padrão true) ou 'inspect' (padrão false)."),
  includeImage: z
    .boolean()
    .optional()
    .default(false)
    .describe("Se true em 'capture', retorna também a imagem no MCP. Padrão false (mantém a imagem apenas no buffer pro juiz)."),
  screenshotPath: z
    .string()
    .optional()
    .describe("Caminho opcional em disco para salvar a(s) captura(s) em 'capture'."),
  note: z
    .string()
    .optional()
    .describe("Anotação curta anexada à captura para o modelo juiz."),
  selectors: z
    .array(z.string())
    .optional()
    .describe("Seletores CSS extras para amostrar em 'inspect'."),
};

const browserArgsParser = z.object(browserToolSchema);
export type BrowserToolArgs = z.input<typeof browserArgsParser>;

export type McpToolContentItem =
  | { type: "text"; text: string }
  | { type: "image"; data: string; mimeType: string };

function resolveViewport(
  preset?: ViewportPresetName,
  width?: number,
  height?: number
): { width: number; height: number } | undefined {
  if (width !== undefined && height !== undefined) {
    return { width, height };
  }
  if (preset) {
    return VIEWPORT_DIMENSIONS[preset];
  }
  return undefined;
}

function requireSessionId(args: BrowserToolArgs): string {
  if (!args.sessionId) {
    throw new Error(`'sessionId' é obrigatório para a ação '${args.action}'.`);
  }
  return args.sessionId;
}

function jsonText(payload: unknown): McpToolContentItem[] {
  return [{ type: "text", text: JSON.stringify(payload, null, 2) }];
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function executeBrowserAction(
  rawArgs: BrowserToolArgs
): Promise<McpToolContentItem[]> {
  const args = browserArgsParser.parse(rawArgs);

  switch (args.action) {
    case "navigate": {
      if (!args.url) {
        throw new Error("'url' é obrigatório para a ação 'navigate'.");
      }
      const viewport = resolveViewport(args.preset, args.width, args.height);
      const managed = args.sessionId
        ? browserSessionManager.getSession(args.sessionId)
        : await browserSessionManager.openSession(viewport ? { viewport } : {});

      if (args.sessionId && viewport) {
        await managed.session.setViewport(viewport.width, viewport.height);
      }

      const navResult = await managed.session.navigate(args.url, {
        waitForAssets: true,
        scroll: args.scroll ?? false,
        settleMs: args.settleMs ?? 1200,
        focusHash: true,
      });

      const telemetry = await managed.session.collectTelemetry();
      managed.latestTelemetry = telemetry;

      browserSessionManager.recordInteraction(managed.id, {
        action: "navigate",
        url: navResult.url,
        detail: args.url,
        success: true,
        resultSummary: `status=${navResult.status ?? "n/a"}, title="${navResult.title}", overlay=${Boolean(telemetry.blockingOverlay)}`,
      });

      return jsonText({
        sessionId: managed.id,
        ...navResult,
        telemetry: compactTelemetryForPrompt(telemetry),
      });
    }

    case "observe": {
      const sessionId = requireSessionId(args);
      const managed = browserSessionManager.getSession(sessionId);
      const currentUrl = await managed.session.page.url();

      const result = await managed.session.stagehand.observe(args.instruction, {
        page: managed.session.page,
      });
      const actions = result.data.slice(0, 25);

      browserSessionManager.recordInteraction(sessionId, {
        action: "observe",
        url: currentUrl,
        detail: args.instruction ?? "(página inteira)",
        success: true,
        resultSummary: `${result.data.length} elementos acionáveis encontrados`,
      });

      return jsonText({
        sessionId,
        count: result.data.length,
        actions,
      });
    }

    case "act": {
      const sessionId = requireSessionId(args);
      if (!args.instruction || !args.instruction.trim()) {
        throw new Error("'instruction' é obrigatório para a ação 'act'.");
      }
      const managed = browserSessionManager.getSession(sessionId);
      const startUrl = await managed.session.page.url();

      if (args.readOnly && DESTRUCTIVE_ACTION_REGEX.test(args.instruction)) {
        browserSessionManager.recordInteraction(sessionId, {
          action: "act",
          url: startUrl,
          detail: args.instruction,
          success: false,
          resultSummary: "SKIPPED: bloqueado pela guarda readOnly",
        });
        return jsonText({
          sessionId,
          success: false,
          blocked: true,
          message: `SKIPPED: ação bloqueada pela guarda readOnly ("${args.instruction}").`,
        });
      }

      let startOrigin: string | null = null;
      try {
        startOrigin = new URL(startUrl).origin;
      } catch {
        startOrigin = null;
      }

      const result = await managed.session.stagehand.act(args.instruction, {
        page: managed.session.page,
      });
      await managed.session.page.waitForTimeout(250).catch(() => {});

      const currentUrl = await managed.session.page.url();
      if (args.readOnly && startOrigin) {
        try {
          if (new URL(currentUrl).origin !== startOrigin) {
            await managed.session.page
              .goto(startUrl, { waitUntil: "domcontentloaded", timeout: 10000 })
              .catch(() => {});
            browserSessionManager.recordInteraction(sessionId, {
              action: "act",
              url: startUrl,
              detail: args.instruction,
              success: false,
              resultSummary: `SKIPPED: tentou navegar para origem externa (${currentUrl})`,
            });
            return jsonText({
              sessionId,
              success: false,
              blocked: true,
              message: `SKIPPED: ação tentou navegar para domínio externo (${currentUrl}); retornando à origem (${startUrl}).`,
              currentUrl: startUrl,
            });
          }
        } catch {
          // ignore URL parse error
        }
      }

      browserSessionManager.recordInteraction(sessionId, {
        action: "act",
        url: currentUrl,
        detail: args.instruction,
        success: result.data.success,
        resultSummary: result.data.message || result.data.actionDescription,
      });

      return jsonText({
        sessionId,
        success: result.data.success,
        message: result.data.message,
        actionDescription: result.data.actionDescription,
        currentUrl,
      });
    }

    case "extract": {
      const sessionId = requireSessionId(args);
      if (!args.instruction || !args.instruction.trim()) {
        throw new Error("'instruction' é obrigatório para a ação 'extract'.");
      }
      const managed = browserSessionManager.getSession(sessionId);
      const currentUrl = await managed.session.page.url();

      let extractedData: unknown;
      if (args.schema !== undefined) {
        let parsedSchema: unknown = args.schema;
        if (typeof args.schema === "string") {
          try {
            parsedSchema = JSON.parse(args.schema);
          } catch {
            throw new Error("Invalid JSON Schema: could not parse schema string as JSON.");
          }
        }
        const fromJSONSchema = (
          z as unknown as {
            fromJSONSchema?: (value: unknown) => z.ZodType;
          }
        ).fromJSONSchema;
        if (!fromJSONSchema) {
          throw new Error(
            "Schema-based extraction is unavailable in this Zod version. Call browser extract without a schema."
          );
        }
        let zodSchema: z.ZodType;
        try {
          zodSchema = fromJSONSchema(parsedSchema);
        } catch (error: unknown) {
          throw new Error(`Invalid JSON Schema for extract: ${errorMessage(error)}`);
        }
        // Cast necessário devido à diferença de patch entre zod do workspace e zod do Stagehand.
        const result = await managed.session.stagehand.extract(
          args.instruction,
          zodSchema as never,
          { page: managed.session.page }
        );
        extractedData = result.data;
      } else {
        const result = await managed.session.stagehand.extract(args.instruction, {
          page: managed.session.page,
        });
        extractedData = result.data;
      }

      browserSessionManager.recordInteraction(sessionId, {
        action: "extract",
        url: currentUrl,
        detail: args.instruction,
        success: true,
        resultSummary: JSON.stringify(extractedData),
      });

      return jsonText({
        sessionId,
        data: extractedData,
      });
    }

    case "viewport": {
      const sessionId = requireSessionId(args);
      const viewport = resolveViewport(args.preset, args.width, args.height);
      if (!viewport) {
        throw new Error(
          "Informe 'preset' ('desktop' | 'laptop' | 'mobile') ou 'width' e 'height' para a ação 'viewport'."
        );
      }
      const managed = browserSessionManager.getSession(sessionId);
      await managed.session.setViewport(viewport.width, viewport.height);
      const currentUrl = await managed.session.page.url();

      browserSessionManager.recordInteraction(sessionId, {
        action: "viewport",
        url: currentUrl,
        detail: `${viewport.width}x${viewport.height}${args.preset ? ` (${args.preset})` : ""}`,
        success: true,
      });

      return jsonText({
        sessionId,
        viewport,
      });
    }

    case "capture": {
      const sessionId = requireSessionId(args);
      const managed = browserSessionManager.getSession(sessionId);
      const shouldCollectAnimations = args.includeAnimations ?? true;
      const animations = shouldCollectAnimations
        ? await managed.session.collectAnimations().catch(() => undefined)
        : undefined;

      const captured: CapturedEvidence[] = [];

      if (args.multiViewport) {
        const initialViewport = managed.latestTelemetry?.viewport ?? VIEWPORT_DIMENSIONS.desktop;
        for (let i = 0; i < MULTI_VIEWPORT_PRESETS.length; i++) {
          const preset = MULTI_VIEWPORT_PRESETS[i];
          await managed.session.setViewport(preset.width, preset.height);
          const shot = await managed.session.captureScreenshot({
            viewportOnly: preset.viewportOnly,
          });
          const cap = browserSessionManager.addCapture(sessionId, {
            label: args.label ? `${args.label}-${preset.name}` : preset.name,
            url: shot.telemetry.url,
            viewport: shot.telemetry.viewport,
            viewportOnly: preset.viewportOnly,
            shot,
            ...(i === 0 && animations ? { animations } : {}),
            ...(args.note ? { note: args.note } : {}),
          });
          captured.push(cap);
          if (i === 0 && shot.telemetry.blockingOverlay) {
            break;
          }
        }
        await managed.session
          .setViewport(initialViewport.width, initialViewport.height)
          .catch(() => {});
      } else {
        const viewportOnly = !(args.fullPage ?? false);
        const shot = await managed.session.captureScreenshot({ viewportOnly });
        const cap = browserSessionManager.addCapture(sessionId, {
          label: args.label || "capture",
          url: shot.telemetry.url,
          viewport: shot.telemetry.viewport,
          viewportOnly,
          shot,
          ...(animations ? { animations } : {}),
          ...(args.note ? { note: args.note } : {}),
        });
        captured.push(cap);
      }

      if (args.screenshotPath) {
        const parsed = path.parse(args.screenshotPath);
        for (let i = 0; i < captured.length; i++) {
          const cap = captured[i];
          const targetPath =
            i === 0
              ? args.screenshotPath
              : path.join(parsed.dir, `${parsed.name}-${cap.label}${parsed.ext || ".jpg"}`);
          await saveScreenshot(cap.shot, targetPath);
        }
      }

      browserSessionManager.recordInteraction(sessionId, {
        action: "capture",
        url: captured[0].url,
        detail: args.multiViewport
          ? `multiViewport (${captured.length})`
          : `${args.label || "capture"} (${captured[0].viewportOnly ? "viewport" : "full-page"})`,
        success: true,
        resultSummary: `captureIds=${captured.map((c) => c.id).join(",")}`,
      });

      const content: McpToolContentItem[] = jsonText({
        sessionId,
        captures: captured.map((cap) => ({
          id: cap.id,
          label: cap.label,
          url: cap.url,
          viewport: cap.viewport,
          viewportOnly: cap.viewportOnly,
          blockingOverlay: cap.shot.telemetry.blockingOverlay,
          responsiveChecks: cap.shot.telemetry.responsiveChecks,
          telemetry: compactTelemetryForPrompt(cap.shot.telemetry),
        })),
        ...(animations ? { animations: compactAnimationsForPrompt(animations) } : {}),
        totalBufferedCaptures: managed.captures.length,
      });

      if (args.includeImage) {
        for (const cap of captured) {
          content.push({
            type: "image",
            data: cap.shot.base64,
            mimeType: cap.shot.mimeType,
          });
        }
      }

      return content;
    }

    case "inspect": {
      const sessionId = requireSessionId(args);
      const managed = browserSessionManager.getSession(sessionId);
      const telemetry = await managed.session.collectTelemetry(args.selectors ?? []);
      managed.latestTelemetry = telemetry;

      const animations = args.includeAnimations
        ? await managed.session.collectAnimations().catch(() => undefined)
        : undefined;
      if (animations) {
        managed.latestAnimations = animations;
      }

      browserSessionManager.recordInteraction(sessionId, {
        action: "inspect",
        url: telemetry.url,
        detail: args.selectors?.length
          ? `selectors=${args.selectors.join(", ")}`
          : "telemetry",
        success: true,
      });

      return jsonText({
        sessionId,
        telemetry: compactTelemetryForPrompt(telemetry),
        ...(animations ? { animations: compactAnimationsForPrompt(animations) } : {}),
      });
    }

    case "status": {
      if (!args.sessionId) {
        return jsonText({ sessions: browserSessionManager.listSessions() });
      }
      const managed = browserSessionManager.getSession(args.sessionId);
      return jsonText({
        sessionId: managed.id,
        url: managed.latestTelemetry?.url ?? "",
        captures: managed.captures.map((c) => ({
          id: c.id,
          label: c.label,
          url: c.url,
          viewport: c.viewport,
          viewportOnly: c.viewportOnly,
          capturedAt: c.capturedAt,
          ...(c.note ? { note: c.note } : {}),
        })),
        interactionLog: managed.interactionLog,
      });
    }

    case "close": {
      const sessionId = requireSessionId(args);
      const closed = await browserSessionManager.closeSession(sessionId);
      return jsonText({
        sessionId,
        closed,
      });
    }
  }
}
