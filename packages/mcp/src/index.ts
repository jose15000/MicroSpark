#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { auditFile, auditFiles } from "./utils/auditFile.js";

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
  "Gera as diretrizes e instruções do MicroSpark Design Analyst para revisar criticamente a implementação de front-end contra clichês de IA e direcionar melhorias estéticas.",
  {
    paths: z
      .array(z.string())
      .optional()
      .describe("Nomes ou caminhos relativos dos arquivos a serem auditados (ex: ['Hero.tsx'])."),
  },
  async ({ paths }) => {
    try {
      const prompt = auditFile(paths);

      return {
        content: [
          {
            type: "text" as const,
            text: prompt,
          },
        ],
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

export { server, auditFile, auditFiles };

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
