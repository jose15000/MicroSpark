import { tool } from "langchain";
import { Command } from "@langchain/langgraph";
import { HumanMessage, ToolMessage } from "@langchain/core/messages";
import * as z from "zod";
import type { BrowserSession, ScreenshotResult } from "./browserSession.js";
import { takeScreenshot } from "./takeScreenshot.js";

interface ImageCommandParams {
  shot: ScreenshotResult;
  caption: string;
  toolName: string;
  toolCallId: string;
  toolContent: string;
}

function createImageCommand({
  shot,
  caption,
  toolName,
  toolCallId,
  toolContent,
}: ImageCommandParams): Command {
  return new Command({
    update: {
      messages: [
        new ToolMessage({
          tool_call_id: toolCallId,
          name: toolName,
          content: toolContent,
        }),
        new HumanMessage({
          content: [
            { type: "text", text: caption },
            {
              type: "image_url",
              image_url: { url: `data:${shot.mimeType};base64,${shot.base64}` },
            },
          ],
        }),
      ],
    },
  });
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Tool legada de captura avulsa (abre uma sessão Stagehand, captura e fecha). */
export function createScreenshotTool(caption: string, description: string) {
  return tool(
    async ({ url }: { url: string }, config) => {
      let shot: ScreenshotResult;
      try {
        shot = await takeScreenshot(url);
      } catch (error: unknown) {
        return `Failed to capture a screenshot of ${url}: ${errorMessage(error)}`;
      }

      return createImageCommand({
        shot,
        caption,
        toolName: "take_screenshot",
        toolCallId: config?.toolCall?.id ?? "",
        toolContent: `Captured screenshot of ${url}.`,
      });
    },
    {
      name: "take_screenshot",
      description,
      schema: z.object({ url: z.string() }),
    }
  );
}

export interface BrowserToolsOptions {
  screenshotCaption?: string;
}

/**
 * Cria o conjunto de ferramentas interativas (LangChain) vinculado a uma
 * sessão Stagehand já aberta. O agente escolhe dinamicamente entre usar apenas
 * a captura estruturada inicial ou interagir com a página para coletar
 * evidências reais de estados, interações e animações.
 */
export function createBrowserTools(session: BrowserSession, options: BrowserToolsOptions = {}) {
  const screenshotCaption =
    options.screenshotCaption ??
    "Screenshot of the current browser state captured by Stagehand. Use it as visual evidence for the interaction/state under test.";

  const takeBrowserScreenshot = tool(
    async (
      { url, fullPage }: { url?: string; fullPage?: boolean },
      config
    ) => {
      try {
        const t0 = Date.now();
        if (url) {
          await session.navigate(url, {
            waitForAssets: true,
            scroll: false,
            settleMs: 800,
            focusHash: true,
          });
        }
        const shot = await session.captureScreenshot({
          viewportOnly: !(fullPage ?? false),
        });
        console.error(`[stagehand-tool] take_screenshot (${Date.now() - t0}ms)`);
        const location = `${shot.telemetry.url} — "${shot.telemetry.title}"`;
        return createImageCommand({
          shot,
          caption: `${screenshotCaption}\nURL: ${shot.telemetry.url}\nTitle: ${shot.telemetry.title}`,
          toolName: "take_screenshot",
          toolCallId: config?.toolCall?.id ?? "",
          toolContent: `Captured screenshot of ${location}.`,
        });
      } catch (error: unknown) {
        return `Failed to capture a screenshot: ${errorMessage(error)}`;
      }
    },
    {
      name: "take_screenshot",
      description:
        "Captura um screenshot do estado atual da página (viewport por padrão; use fullPage=true para página inteira) e envia a imagem de volta para análise visual. Aceita url opcional para navegar antes de capturar. Use antes/depois de interações para registrar evidência visual real.",
      schema: z.object({
        url: z
          .string()
          .optional()
          .describe("URL opcional para navegar antes de capturar (rota ou âncora)."),
        fullPage: z
          .boolean()
          .optional()
          .describe("Se true, captura a página inteira; padrão é capturar apenas o viewport."),
      }),
    }
  );

  const browserNavigate = tool(
    async ({ url }: { url: string }) => {
      try {
        const result = await session.navigate(url, {
          waitForAssets: true,
          scroll: false,
          settleMs: 800,
          focusHash: true,
        });
        return JSON.stringify(result, null, 2);
      } catch (error: unknown) {
        return `Failed to navigate to ${url}: ${errorMessage(error)}`;
      }
    },
    {
      name: "browser_navigate",
      description:
        "Navega para outra URL, rota ou âncora na mesma sessão do browser (ex.: abrir uma página interna ou seção com #hash) e retorna URL/título/status finais.",
      schema: z.object({
        url: z.string().describe("URL absoluta ou caminho/rota a navegar."),
      }),
    }
  );

  const browserObserve = tool(
    async ({ instruction }: { instruction?: string }) => {
      try {
        const t0 = Date.now();
        const result = await session.stagehand.observe(instruction, {
          page: session.page,
        });
        console.error(`[stagehand-tool] browser_observe (${Date.now() - t0}ms, ${result.data.length} items)`);
        if (!result.data.length) {
          return "No actionable elements were observed on the current page.";
        }
        return JSON.stringify(
          {
            count: result.data.length,
            actions: result.data,
          },
          null,
          2
        );
      } catch (error: unknown) {
        return `Failed to observe the page: ${errorMessage(error)}`;
      }
    },
    {
      name: "browser_observe",
      description:
        "Lista elementos acionáveis reais da página atual usando Stagehand observe (com seletores CSS/XPath e descrição da ação). Use para descobrir menus, botões, tabs, modais, formulários, drawers e gatilhos de estado antes de interagir.",
      schema: z.object({
        instruction: z
          .string()
          .optional()
          .describe(
            "O que observar (ex.: 'botões que abrem menu ou modal', 'campos do formulário'). Omita para observar ações disponíveis em geral."
          ),
      }),
    }
  );

  const browserAct = tool(
    async ({ instruction }: { instruction: string }) => {
      try {
        const t0 = Date.now();
        const result = await session.stagehand.act(instruction, {
          page: session.page,
        });
        await session.page.waitForTimeout(250).catch(() => {});
        console.error(`[stagehand-tool] browser_act "${instruction.slice(0, 40)}" (${Date.now() - t0}ms, ok=${result.data.success})`);
        const summary = {
          success: result.data.success,
          message: result.data.message,
          actionDescription: result.data.actionDescription,
          actions: result.data.actions,
        };
        if (!result.data.success) {
          return `Action failed: ${JSON.stringify(summary, null, 2)}`;
        }
        return JSON.stringify(summary, null, 2);
      } catch (error: unknown) {
        return `Failed to perform action "${instruction}": ${errorMessage(error)}`;
      }
    },
    {
      name: "browser_act",
      description:
        "Executa uma interação real na página atual via Stagehand act (ex.: clicar em um botão, abrir modal/drawer/menu, hover em um card, focar campo, trocar de tab, preencher formulário). Após a ação, use take_screenshot, inspect_dom_telemetry ou inspect_animations para coletar evidência do novo estado.",
      schema: z.object({
        instruction: z
          .string()
          .min(1)
          .describe(
            "Instrução de ação em linguagem natural (ex.: 'hover no segundo card', 'clicar no botão de abrir menu', 'selecionar a tab Arquitetura')."
          ),
      }),
    }
  );

  const browserExtract = tool(
    async ({
      instruction,
      schema,
    }: {
      instruction: string;
      schema?: Record<string, unknown> | string;
    }) => {
      try {
        if (schema !== undefined) {
          let parsedSchema: unknown = schema;
          if (typeof schema === "string") {
            try {
              parsedSchema = JSON.parse(schema);
            } catch {
              return "Invalid JSON Schema: could not parse the schema string as JSON.";
            }
          }
          const fromJSONSchema = (
            z as unknown as {
              fromJSONSchema?: (value: unknown) => z.ZodType;
            }
          ).fromJSONSchema;
          if (!fromJSONSchema) {
            return "Schema-based extraction is unavailable in this Zod version. Call browser_extract without a schema instead.";
          }
          let zodSchema: z.ZodType;
          try {
            zodSchema = fromJSONSchema(parsedSchema);
          } catch (error: unknown) {
            return `Invalid JSON Schema for browser_extract: ${errorMessage(error)}`;
          }
          // Cast necessário devido à diferença de patch entre zod@4.6.4 (workspace) e zod@4.6.6 (stagehand).
          const result = await session.stagehand.extract(
            instruction,
            zodSchema as never,
            {
              page: session.page,
            }
          );
          return JSON.stringify(result.data, null, 2);
        }

        const result = await session.stagehand.extract(instruction, {
          page: session.page,
        });
        return JSON.stringify(result.data, null, 2);
      } catch (error: unknown) {
        return `Failed to extract data from the page: ${errorMessage(error)}`;
      }
    },
    {
      name: "browser_extract",
      description:
        "Extrai dados estruturados da página atual via Stagehand extract (ex.: textos de um modal aberto, labels de tabs, estado de um formulário). Pode receber um JSON Schema opcional para dar forma ao resultado.",
      schema: z.object({
        instruction: z.string().describe("O que extrair da página/estado atual."),
        schema: z
          .union([z.record(z.string(), z.unknown()), z.string()])
          .optional()
          .describe(
            "JSON Schema opcional (objeto ou string JSON) descrevendo o formato desejado da extração."
          ),
      }),
    }
  );

  const inspectDomTelemetry = tool(
    async ({ selectors }: { selectors?: string[] }) => {
      try {
        const telemetry = await session.collectTelemetry(selectors);
        return JSON.stringify(telemetry, null, 2);
      } catch (error: unknown) {
        return `Failed to inspect DOM telemetry: ${errorMessage(error)}`;
      }
    },
    {
      name: "inspect_dom_telemetry",
      description:
        "Lê a telemetria real do DOM atual via getComputedStyle (fontes, tamanhos, cores, bordas, sombras, transições/animações computadas, contagens e elementos interativos). Pode receber seletores CSS extras para amostrar elementos específicos após uma interação.",
      schema: z.object({
        selectors: z
          .array(z.string())
          .optional()
          .describe("Seletores CSS extras para incluir amostras computadas no resultado."),
      }),
    }
  );

  const inspectAnimations = tool(
    async () => {
      try {
        const animations = await session.collectAnimations();
        return JSON.stringify(animations, null, 2);
      } catch (error: unknown) {
        return `Failed to inspect animations: ${errorMessage(error)}`;
      }
    },
    {
      name: "inspect_animations",
      description:
        "Inspeciona animações e transições reais da página atual: Web Animations API (playState, duração, iterações, easing), animações/transições CSS computadas por elemento, prefers-reduced-motion e canvases. Use após interações para verificar durações, curvas e presença de transições genéricas.",
      schema: z.object({}),
    }
  );

  return [
    takeBrowserScreenshot,
    browserNavigate,
    browserObserve,
    browserAct,
    browserExtract,
    inspectDomTelemetry,
    inspectAnimations,
  ];
}
