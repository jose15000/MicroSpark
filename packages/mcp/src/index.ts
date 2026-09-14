#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { auditFile, auditFiles } from "./utils/auditFile.js";
import { takeScreenshot } from "./utils/takeScreenshot.js";
import { analyseUrl } from "./utils/analyseUrl.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DESIGN_MD_PATH = path.resolve(__dirname, "../DESIGN.md");

const server = new McpServer({
  name: "microspark-mcp",
  version: "0.1.0",
});

// Resources
server.resource(
  "Microspark Aesthetic Manifesto (Anti-AI)",
  "microspark://manifesto/aesthetic",
  {
    description:
      "Princípios de design e diretrizes arquiteturais para interfaces autênticas, eliminando clichês visuais de IA.",
    mimeType: "text/markdown",
  },
  async (uri) => {
    try {
      const content = await fs.readFile(DESIGN_MD_PATH, "utf-8");
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "text/markdown",
            text: content,
          },
        ],
      };
    } catch {
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "text/markdown",
            text: `# Microspark Aesthetic Manifesto // Anti-AI Design System\n\n- Rejeite simetrias preguiçosas (3 cards idênticos).\n- Use tipografia monumental no H1 (text-6xl+).\n- Elimine 'blur-3xl' artificiais e gradientes roxos genéricos.\n- Prefira iluminação física e shaders WebGL.`,
          },
        ],
      };
    }
  }
);

// Tools
server.tool(
  "audit_file",
  "Tira um screenshot do site e gera as diretrizes e instruções do MicroSpark Design Analyst para revisar criticamente a implementação de front-end contra clichês de IA e direcionar melhorias estéticas.",
  {
    url: z
      .string()
      .default("http://localhost:3000")
      .describe("URL da página a ser capturada e auditada."),
    paths: z
      .array(z.string())
      .optional()
      .describe("Nomes ou caminhos relativos dos arquivos a serem auditados (ex: ['Hero.tsx'])."),
  },
  async ({ url, paths }) => {
    try {
      const screenshot = await takeScreenshot(url);
      const prompt = auditFile(paths, { url, hasScreenshot: Boolean(screenshot) });

      const content: Array<
        | { type: "text"; text: string }
        | { type: "image"; data: string; mimeType: string }
      > = [
        {
          type: "text" as const,
          text: prompt,
        },
      ];

      if (screenshot) {
        content.push({
          type: "image" as const,
          data: screenshot.base64,
          mimeType: screenshot.mimeType,
        });
      }

      return {
        content,
      };
    } catch (error: unknown) {
      return {
        isError: true,
        content: [
          {
            type: "text" as const,
            text: `Erro ao gerar auditoria: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
      };
    }
  }
);


server.tool(
  "analyze_url",
  "Captura screenshot em alta resolução de uma URL de referência visual, envia a imagem para o agente analisar suas características estéticas (paleta de cores, arquétipo visual, tipografia e disposição de elementos) e instrui a salvar o contexto estruturado em REFERENCES.md.",
  {
    url: z.string().describe("URL do site de referência a ser capturado e analisado (ex: https://linear.app)."),
    siteName: z.string().optional().describe("Nome opcional do site ou marca de referência (ex: 'Linear')."),
  },
  async ({ url, siteName }) => {
    return analyseUrl(url, siteName);
  }
);

server.tool(
  "ref",
  "Atalho para analyze_url: tira screenshot da URL de referência e instrui o agente a analisar o estilo visual e salvar em REFERENCES.md.",
  {
    url: z.string().describe("URL do site de referência (ex: https://linear.app)."),
    siteName: z.string().optional().describe("Nome opcional do site de referência."),
  },
  async ({ url, siteName }) => {
    return analyseUrl(url, siteName);
  }
);

export { server, auditFile, auditFiles, takeScreenshot, analyseUrl };

export async function startMcpServer(): Promise<void> {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Microspark MCP Server conectado e escutando via stdio.");
}

// Se executado diretamente como CLI/processo
if (
  process.argv[1] &&
  (process.argv[1].endsWith("index.js") ||
    process.argv[1].endsWith("index.ts") ||
    process.argv[1].includes("microspark-mcp"))
) {
  startMcpServer().catch((error) => {
    console.error("Falha fatal ao iniciar Microspark MCP Server:", error);
    process.exit(1);
  });
}
