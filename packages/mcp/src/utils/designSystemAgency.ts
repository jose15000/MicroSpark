import fs from "node:fs/promises";
import path from "node:path";
import {
  buildDesignSystemPrompt,
  type DesignSystemPromptMode,
  type DesignSystemTokenFormat,
} from "./prompts.js";
import {
  invokeJudgeModel,
  invokeJudgeWithTools,
  type JudgeMessageContent,
  type JudgeToolDefinition,
} from "./model.js";
import {
  formatAuditSkillsCatalog,
  listAuditSkills,
  loadAuditSkillContent,
} from "./auditSkills.js";
import {
  BrowserSession,
  compactAnimationsForPrompt,
  compactDesignTokensForPrompt,
  compactTelemetryForPrompt,
  type AnimationTelemetry,
  type DesignTokenTelemetry,
  type ScreenshotResult,
} from "./browserSession.js";
import {
  browserSessionManager,
  compactInteractionLogForPrompt,
  selectCapturesForJudge,
} from "./browserSessionManager.js";
import { saveScreenshot } from "./saveScreenshot.js";

export type DesignSystemMode = DesignSystemPromptMode;
export type DesignTokenFormat = DesignSystemTokenFormat;

export interface DesignSystemOptions {
  mode?: DesignSystemMode;
  brief?: string;
  brandName?: string;
  referencePath?: string;
  existingDesignSystemPath?: string;
  url?: string;
  sessionId?: string;
  captureIds?: string[];
  findings?: string;
  closeSession?: boolean;
  tokenFormat?: DesignTokenFormat;
  outputPath?: string;
  tokensOutputPath?: string;
  screenshotPath?: string;
}

interface DesignSystemCaptureItem {
  label: string;
  width: number;
  height: number;
  viewportOnly: boolean;
  shot: ScreenshotResult;
  note?: string;
}

function resolveMode(options: DesignSystemOptions): DesignSystemMode {
  if (options.mode) return options.mode;
  const hasBrowserSource = Boolean(options.url || options.sessionId);
  const hasDesignDirection = Boolean(
    options.brief?.trim() || options.referencePath || options.existingDesignSystemPath
  );
  if (!hasBrowserSource) return "create";
  return hasDesignDirection ? "evolve" : "extract";
}

function findFencedBlocks(
  text: string
): Array<{ lang: string; content: string }> {
  const blocks: Array<{ lang: string; content: string }> = [];
  const regex = /```([a-zA-Z0-9_-]*)\r?\n([\s\S]*?)```/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    blocks.push({
      lang: (match[1] ?? "").trim().toLowerCase(),
      content: (match[2] ?? "").trim(),
    });
  }
  return blocks;
}

/**
 * Extrai de forma determinística o(s) bloco(s) de tokens executáveis da seção 8
 * (ou do documento inteiro como fallback) do DESIGN_SYSTEM.md.
 */
export function extractTokenBlock(
  markdown: string,
  tokenFormat: DesignTokenFormat
): string | null {
  const section8Match = markdown.match(/##\s*8\.[^\n]*\n([\s\S]*)$/i);
  const searchScope = section8Match ? section8Match[1] : markdown;
  const blocks = findFencedBlocks(searchScope);
  const effectiveBlocks = blocks.length > 0 ? blocks : findFencedBlocks(markdown);

  if (effectiveBlocks.length === 0) return null;

  if (tokenFormat === "json") {
    const jsonBlock = effectiveBlocks.find((b) => b.lang === "json");
    return jsonBlock ? `${jsonBlock.content}\n` : null;
  }

  if (tokenFormat === "tailwind") {
    const cssBlocks = effectiveBlocks.filter((b) => b.lang === "css");
    const tailwindBlock = cssBlocks.find((b) => b.content.includes("@theme"));
    const chosen = tailwindBlock ?? cssBlocks[0];
    return chosen ? `${chosen.content}\n` : null;
  }

  if (tokenFormat === "css") {
    const cssBlocks = effectiveBlocks.filter((b) => b.lang === "css");
    const rootBlock = cssBlocks.find((b) => b.content.includes(":root"));
    const chosen = rootBlock ?? cssBlocks[0];
    return chosen ? `${chosen.content}\n` : null;
  }

  // tokenFormat === "all"
  const tokenBlocks = effectiveBlocks.filter(
    (b) => b.lang === "css" || b.lang === "json"
  );
  if (tokenBlocks.length === 0) return null;
  return `${tokenBlocks.map((b) => b.content).join("\n\n")}\n`;
}

async function writeTextFile(filePath: string, content: string): Promise<void> {
  const resolved = path.resolve(filePath);
  await fs.mkdir(path.dirname(resolved), { recursive: true });
  await fs.writeFile(resolved, content, "utf-8");
}

async function readOptionalFile(filePath: string | undefined, label: string): Promise<string | undefined> {
  if (!filePath) return undefined;
  try {
    return await fs.readFile(path.resolve(filePath), "utf-8");
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`Não foi possível ler ${label} (${filePath}): ${msg}`);
  }
}

async function saveCaptures(
  captures: DesignSystemCaptureItem[],
  screenshotPath: string
): Promise<void> {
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

/**
 * Gera, extrai ou evolui um DESIGN_SYSTEM.md híbrido (regras para LLMs + tokens executáveis).
 */
export async function generateDesignSystem(
  options: DesignSystemOptions
): Promise<string> {
  const hasSource = Boolean(
    options.brief?.trim() ||
      options.referencePath ||
      options.existingDesignSystemPath ||
      options.url ||
      options.sessionId
  );

  if (!hasSource) {
    throw new Error(
      "Informe ao menos uma fonte para gerar o Design System: 'brief', 'referencePath', 'existingDesignSystemPath', 'url' ou 'sessionId'."
    );
  }

  const mode = resolveMode(options);
  const tokenFormat: DesignTokenFormat = options.tokenFormat ?? "css";

  let captures: DesignSystemCaptureItem[] = [];
  let designTokens: DesignTokenTelemetry | undefined;
  let animations: AnimationTelemetry | undefined;
  let interactionLogBlock = "";
  let targetUrl = options.url ?? "";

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

      designTokens = await managed.session.collectDesignTokens().catch(() => undefined);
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
  } else if (options.url) {
    const session = await BrowserSession.open({ viewport: { width: 1440, height: 900 } });
    try {
      const shot = await session.captureStructured(options.url);
      captures = [
        {
          label: "desktop",
          width: 1440,
          height: 900,
          viewportOnly: false,
          shot,
        },
      ];
      targetUrl = shot.telemetry.url;

      if (options.screenshotPath) {
        await saveCaptures(captures, options.screenshotPath);
      }

      designTokens = await session.collectDesignTokens().catch(() => undefined);
      animations = await session.collectAnimations().catch(() => undefined);
    } finally {
      // Fecha o browser antes da inferência do modelo para liberar memória.
      await session.close();
    }
  }

  const referenceMd = await readOptionalFile(options.referencePath, "referencePath");
  const existingDesignSystemMd = await readOptionalFile(
    options.existingDesignSystemPath,
    "existingDesignSystemPath"
  );

  const lines: string[] = [
    `Modo: ${mode}`,
    `Formato de tokens solicitado: ${tokenFormat}`,
  ];
  if (options.brandName?.trim()) {
    lines.push(`Marca / Produto: ${options.brandName.trim()}`);
  }
  if (targetUrl) {
    lines.push(`URL analisada: ${targetUrl}`);
  }
  if (options.brief?.trim()) {
    lines.push(`\nBRIEFING:\n${options.brief.trim()}`);
  }
  if (options.findings?.trim()) {
    lines.push(`\nMAIN_AGENT_FINDINGS:\n${options.findings.trim()}`);
  }

  if (captures.length > 0) {
    lines.push(
      `\nEvidências visuais (${captures.length} captura(s): ${captures
        .map((c) => `${c.label} ${c.width}x${c.height}`)
        .join(", ")}).`
    );
    lines.push(
      `\nDOM_TELEMETRY:${JSON.stringify(compactTelemetryForPrompt(captures[0].shot.telemetry))}`
    );
  }
  if (designTokens) {
    lines.push(
      `\nDESIGN_TOKEN_TELEMETRY:${JSON.stringify(compactDesignTokensForPrompt(designTokens))}`
    );
  }
  if (animations) {
    lines.push(`\nANIMATION_TELEMETRY:${JSON.stringify(compactAnimationsForPrompt(animations))}`);
  }
  if (interactionLogBlock) {
    lines.push(interactionLogBlock);
  }

  const messageContent: Exclude<JudgeMessageContent, string> = [
    { type: "text", text: lines.join("\n") },
  ];

  for (const cap of captures) {
    messageContent.push({
      type: "text",
      text: `Screenshot [${cap.label}] ${cap.width}x${cap.height} (${
        cap.viewportOnly ? "viewport" : "full-page"
      })${cap.note ? ` — ${cap.note}` : ""}`,
    });
    messageContent.push({
      type: "image_url",
      image_url: {
        url: `data:${cap.shot.mimeType};base64,${cap.shot.base64}`,
      },
    });
  }

  let markdown: string;
  if (mode === "extract") {
    const systemPrompt = buildDesignSystemPrompt({
      mode,
      tokenFormat,
      referenceMd,
      existingDesignSystemMd,
    });
    markdown = await invokeJudgeModel(systemPrompt, messageContent);
  } else {
    const skills = listAuditSkills();
    const loadSkillTool: JudgeToolDefinition = {
      name: "load_skill",
      description:
        "Carrega sob demanda uma skill estética especializada quando fizer sentido para o briefing e não conflitar com REFERENCE.md ou DESIGN_SYSTEM.md.",
      parameters: {
        type: "object",
        properties: {
          skillId: {
            type: "string",
            enum: skills.map((s) => s.id),
            description: "ID da skill a ser carregada.",
          },
        },
        required: ["skillId"],
        additionalProperties: false,
      },
      execute: async (args) => {
        const skillId = typeof args.skillId === "string" ? args.skillId : "";
        return await loadAuditSkillContent(skillId);
      },
    };

    const systemPrompt = buildDesignSystemPrompt({
      mode,
      tokenFormat,
      skillsCatalog: formatAuditSkillsCatalog(),
      referenceMd,
      existingDesignSystemMd,
    });

    const result = await invokeJudgeWithTools(systemPrompt, messageContent, [loadSkillTool], {
      maxToolRounds: 2,
    });
    markdown = result.text;
  }

  if (options.outputPath) {
    await writeTextFile(options.outputPath, markdown);
  }

  if (options.tokensOutputPath) {
    const tokenBlock = extractTokenBlock(markdown, tokenFormat);
    if (tokenBlock) {
      await writeTextFile(options.tokensOutputPath, tokenBlock);
    }
  }

  return markdown;
}
