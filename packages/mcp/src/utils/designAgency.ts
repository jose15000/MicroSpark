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

    const userText = `Audite: ${url}${intentLine}
Captura inicial anexa (screenshot + DOM_TELEMETRY + ANIMATION_TELEMETRY compactos). A sessão Stagehand continua aberta com tools interativas; se a página for estática responda direto, ou faça no máximo 3-4 chamadas de ferramentas para testar interações/animações relevantes antes de concluir.

DOM_TELEMETRY:${JSON.stringify(compactTelemetryForPrompt(shot.telemetry))}${
  animations
    ? `\nANIMATION_TELEMETRY:${JSON.stringify(compactAnimationsForPrompt(animations))}`
    : ""
}`;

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
  } finally {
    await session.close();
  }
}
