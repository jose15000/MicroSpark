import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createAgent } from "langchain";
import { HumanMessage } from "@langchain/core/messages";
import { buildDesignerSystemPrompt } from "./prompts.js";
import { getAgencyModel, lastMessageText } from "./model.js";
import {
  BrowserSession,
  MULTI_VIEWPORT_PRESETS,
  compactAnimationsForPrompt,
  compactTelemetryForPrompt,
  type MultiViewportCapture,
} from "./browserSession.js";
import { createBrowserTools } from "./screenshotTool.js";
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

export async function startAgency(
  url: string,
  options: AuditOptions = {}
): Promise<string> {
  const device = options.device ?? "all";
  const initialViewport =
    device === "mobile"
      ? { width: 375, height: 844 }
      : { width: 1440, height: 900 };
  const session = await BrowserSession.open({ viewport: initialViewport });

  try {
    let captures: MultiViewportCapture[];
    if (device === "all") {
      captures = await session.captureMultiViewport(url, MULTI_VIEWPORT_PRESETS);
    } else {
      const shot = await session.captureStructured(url);
      captures = [
        {
          name: device,
          width: initialViewport.width,
          height: initialViewport.height,
          viewportOnly: false,
          shot,
        },
      ];
    }

    const primary = captures[0];
    const shot = primary.shot;

    if (options.screenshotPath) {
      const parsed = path.parse(options.screenshotPath);
      for (let i = 0; i < captures.length; i++) {
        const cap = captures[i];
        const targetPath =
          i === 0
            ? options.screenshotPath
            : path.join(parsed.dir, `${parsed.name}-${cap.name}${parsed.ext || ".jpg"}`);
        await saveScreenshot(cap.shot, targetPath);
      }
    }

    let functionalDiffBlock = "";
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

    const animations = await session.collectAnimations().catch(() => undefined);
    const tools = createBrowserTools(session, {
      screenshotCaption:
        "Screenshot do estado atual da implementação auditada após a interação/estado testado. Use como evidência visual real.",
    });
    const agent = createAgent({
      name: "MicroSpark Design Director",
      model: getAgencyModel(),
      tools,
      systemPrompt: buildDesignerSystemPrompt(manifesto, referenceMd),
    });

    const intentLine = options.intent
      ? `\nContexto / Intenção declarada da marca: ${options.intent}\n`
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
        }). Siga o protocolo RECAPTURE: faça no máximo 1 tentativa controlada se houver ação clara de dispensa; se o bloqueio persistir, retorne Status: RECAPTURE imediatamente sem entrar em loop.\n`
      : "";

    const multiViewportTelemetryBlock =
      captures.length > 1
        ? `\nMULTI_VIEWPORT_TELEMETRY:${JSON.stringify(
            captures.map((cap) => {
              const compact = compactTelemetryForPrompt(cap.shot.telemetry);
              return {
                name: cap.name,
                viewport: `${cap.width}x${cap.height}`,
                viewportOnly: cap.viewportOnly,
                documentHeight: compact.documentHeight,
                responsiveChecks: compact.responsiveChecks,
                ...(compact.realContrast ? { realContrast: compact.realContrast } : {}),
              };
            })
          )}`
        : "";

    const userText = `Audite: ${url}${intentLine}${overlayWarning}
Captura inicial anexa (${captures.length > 1 ? `multi-viewport: ${captures.map((c) => `${c.name} ${c.width}x${c.height}`).join(", ")}` : `${primary.name} ${primary.width}x${primary.height}`} + DOM_TELEMETRY + ANIMATION_TELEMETRY compactos). A sessão Stagehand continua aberta com tools interativas; se a página for estática responda direto, ou faça no máximo 3-4 chamadas de ferramentas para testar interações/animações relevantes antes de concluir.

DOM_TELEMETRY:${JSON.stringify(compactTelemetryForPrompt(shot.telemetry))}${multiViewportTelemetryBlock}${functionalDiffBlock}${
  animations
    ? `\nANIMATION_TELEMETRY:${JSON.stringify(compactAnimationsForPrompt(animations))}`
    : ""
}`;

    const messageContent: Array<
      | { type: "text"; text: string }
      | { type: "image_url"; image_url: { url: string } }
    > = [{ type: "text", text: userText }];

    for (const cap of captures) {
      messageContent.push({
        type: "text",
        text: `Screenshot [${cap.name}] ${cap.width}x${cap.height} (${cap.viewportOnly ? "primeira dobra" : "full-page"})`,
      });
      messageContent.push({
        type: "image_url",
        image_url: {
          url: `data:${cap.shot.mimeType};base64,${cap.shot.base64}`,
        },
      });
    }

    try {
      const result = await agent.invoke(
        {
          messages: [
            new HumanMessage({
              content: messageContent,
            }),
          ],
        },
        { recursionLimit: 14 }
      );
      return lastMessageText(result);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      const isRecursionError =
        (error instanceof Error && error.name === "GraphRecursionError") ||
        msg.includes("Recursion limit");

      if (isRecursionError) {
        const overlay = shot.telemetry.blockingOverlay;
        const overlayDetails = overlay
          ? `Foi detectado um overlay bloqueando ${Math.round(
              overlay.viewportCoverage * 100
            )}% da primeira dobra (\`${overlay.selector}\`, \`position: ${overlay.position}\`, \`z-index: ${overlay.zIndex}\`${
              overlay.textSample ? `, texto: "${overlay.textSample}"` : ""
            }, \`bodyOverflowHidden: ${overlay.bodyOverflowHidden}\`).`
          : "A página exigiu mais interações do que o orçamento de auditoria (limite de recursão atingido sem condição de parada).";

        return `# Auditoria MicroSpark

## 1. Veredito Geral
- **Status:** \`RECAPTURE\`
- **Resumo:** Não foi possível concluir a auditoria visual de \`${url}\` porque a captura ficou bloqueada ou entrou em loop de interação. ${overlayDetails}

## 2. Identidade e Pontos Fortes a Preservar
- N/A (bloqueado para captura).

## 3. Rubrica MicroSpark (1–5)
| Dimensão | Nota | Evidência Observada |
| --- | --- | --- |
| Tipografia & Escala Monumental | N/A | Bloqueado para captura |
| Assimetria & Ritmo de Layout | N/A | Bloqueado para captura |
| Superfícies, Contraste & Iluminação | N/A | Bloqueado para captura |
| Autenticidade (Anti-Slop) | N/A | Bloqueado para captura |
| Densidade & Acabamento Editorial | N/A | Bloqueado para captura |

## 4. Evidências de Interação e Movimento
- A sessão atingiu o limite máximo de passos (\`recursionLimit\`) tentando liberar o estado inicial da página.

## 5. Refinamentos Cirúrgicos Recomendados
- **[Severidade: Alta] Onde:** Carregamento inicial / primeira dobra (\`${overlay?.selector ?? "viewport inicial"}\`)
- **Evidência:** ${overlayDetails}
- **Ajuste sugerido:** Verifique se há preloader travado, erro de hidratação/runtime no console ou modal/overlay bloqueando o conteúdo principal e rode a auditoria novamente após liberar a primeira dobra.`;
      }

      throw error;
    }
  } finally {
    await session.close();
  }
}
