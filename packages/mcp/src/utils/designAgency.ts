import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createAgent } from "langchain";
import { HumanMessage } from "@langchain/core/messages";
import { buildDesignerSystemPrompt } from "./prompts.js";
import { getAgencyModel, lastMessageText } from "./model.js";
import {
  BrowserSession,
  compactAnimationsForPrompt,
  compactTelemetryForPrompt,
} from "./browserSession.js";
import { createBrowserTools } from "./screenshotTool.js";
import { saveScreenshot } from "./saveScreenshot.js";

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
  device?: "desktop" | "mobile";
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
  const viewport =
    options.device === "mobile"
      ? { width: 390, height: 844 }
      : { width: 1440, height: 900 };
  const session = await BrowserSession.open({ viewport });

  try {
    // Modo estruturado / captura rápida inicial (sempre executado).
    const shot = await session.captureStructured(url);

    if (options.screenshotPath) {
      await saveScreenshot(shot, options.screenshotPath);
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

    const userText = `Audite: ${url}${intentLine}${overlayWarning}
Captura inicial anexa (screenshot + DOM_TELEMETRY + ANIMATION_TELEMETRY compactos). A sessão Stagehand continua aberta com tools interativas; se a página for estática responda direto, ou faça no máximo 3-4 chamadas de ferramentas para testar interações/animações relevantes antes de concluir.

DOM_TELEMETRY:${JSON.stringify(compactTelemetryForPrompt(shot.telemetry))}${
  animations
    ? `\nANIMATION_TELEMETRY:${JSON.stringify(compactAnimationsForPrompt(animations))}`
    : ""
}`;

    try {
      const result = await agent.invoke(
        {
          messages: [
            new HumanMessage({
              content: [
                { type: "text", text: userText },
                {
                  type: "image_url",
                  image_url: {
                    url: `data:${shot.mimeType};base64,${shot.base64}`,
                  },
                },
              ],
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
