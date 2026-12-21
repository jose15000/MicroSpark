#!/usr/bin/env node

import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { takeScreenshot } from "./utils/takeScreenshot.js";
import { shadersRegistry } from "./registry/index.js";
import { startAgency } from "./utils/designAgency.js";
import { analyzeReference } from "./utils/referenceAgency.js";
import { verifyFunctionalIntegrity } from "./utils/qaAgency.js";
import { loadEnv } from "./utils/env.js";

loadEnv();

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

// Shader Resources (Permite ao agente descobrir quais shaders anti-slop existem)
for (const shader of Object.values(shadersRegistry)) {
  server.resource(
    shader.name,
    `shaders:///${shader.id}`,
    {
      description: `${shader.description} Propriedades ajustáveis: ${JSON.stringify(shader.properties)}`,
      mimeType: "text/javascript",
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "text/javascript",
          text: shader.code,
        },
      ],
    })
  );
}

// Shader Resource Template (permite ao agente ler o código do shader selecionado por URI template)
server.resource(
  "shader",
  new ResourceTemplate("shaders:///{shaderId}", { list: undefined }),
  {
    description: "Recupera o código de um shader anti-slop pelo seu ID.",
    mimeType: "text/javascript",
  },
  async (uri, { shaderId }) => {
    const id = Array.isArray(shaderId) ? shaderId[0] : shaderId;
    const shader = shadersRegistry[id];

    if (!shader) {
      throw new Error(`Shader ${id} não encontrado.`);
    }

    return {
      contents: [
        {
          uri: uri.href,
          mimeType: "text/javascript",
          text: shader.code,
        },
      ],
    };
  }
);

// Tools
server.tool(
  "audit",
  "Captura um screenshot em alta nitidez + telemetria real de estilos computados (DOM) do site e executa uma auditoria visual baseada no Manifesto MicroSpark (DESIGN.md), sugerindo refinamentos cirúrgicos sem descaracterizar a identidade da marca.",
  {
    url: z
      .string()
      .default("http://localhost:3000")
      .describe("URL da página a ser capturada e auditada."),
    referencePath: z
      .string()
      .optional()
      .describe("Opcional: caminho para um REFERENCE.md usado como referência visual do projeto."),
    intent: z
      .string()
      .optional()
      .describe("Opcional: breve descrição da identidade/objetivo do site para evitar sugestões que descaracterizem a marca."),
    screenshotPath: z
      .string()
      .optional()
      .describe("Opcional: caminho onde salvar o screenshot capturado para inspeção."),
    device: z
      .enum(["desktop", "mobile", "all"])
      .optional()
      .default("all")
      .describe(
        "Viewport da auditoria: 'all' (1440x900 + dobra 1280x800 + mobile 375x844 na mesma sessão), 'desktop' (1440x900) ou 'mobile' (375x844)."
      ),
    saveSnapshotPath: z
      .string()
      .optional()
      .describe("Opcional: caminho JSON para salvar o inventário funcional atual (baseline antes de um redesign)."),
    compareSnapshotPath: z
      .string()
      .optional()
      .describe("Opcional: caminho JSON de um baseline anterior para injetar FUNCTIONAL_INTEGRITY_DIFF na auditoria."),
    expectedChanges: z
      .array(z.string())
      .optional()
      .describe("Opcional: termos de itens removidos intencionalmente para não gerar alerta de remoção."),
  },
  async ({
    url,
    referencePath,
    intent,
    screenshotPath,
    device,
    saveSnapshotPath,
    compareSnapshotPath,
    expectedChanges,
  }) => {
    try {
      const report = await startAgency(url, {
        referencePath,
        intent,
        screenshotPath,
        device,
        saveSnapshotPath,
        compareSnapshotPath,
        expectedChanges,
      });
      return {
        content: [
          {
            type: "text" as const,
            text: typeof report === "string" ? report : JSON.stringify(report, null, 2),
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


server.tool(
  "verify_integrity",
  "Valida integridade funcional antes/depois de redesigns (persona MicroSpark QA Tester): salva inventário leve em modo 'baseline' ou compara diff + executa testes interativos read-only via Stagehand em modo 'verify'.",
  {
    url: z.string().describe("URL da página a ser verificada."),
    mode: z
      .enum(["baseline", "verify"])
      .optional()
      .default("verify")
      .describe("'baseline' salva o inventário funcional em JSON; 'verify' compara e testa interações read-only."),
    snapshotPath: z
      .string()
      .optional()
      .describe("Caminho do arquivo JSON de baseline (obrigatório em 'baseline'; opcional em 'verify')."),
    expectedChanges: z
      .array(z.string())
      .optional()
      .describe("Opcional: termos de remoções intencionais justificadas no redesign."),
    runInteractions: z
      .boolean()
      .optional()
      .default(true)
      .describe("Executar verificações interativas read-only no modo 'verify'."),
    maxInteractions: z
      .number()
      .int()
      .min(1)
      .max(5)
      .optional()
      .default(5)
      .describe("Máximo de interações read-only (1 a 5)."),
  },
  async ({ url, mode, snapshotPath, expectedChanges, runInteractions, maxInteractions }) => {
    try {
      const report = await verifyFunctionalIntegrity(url, {
        mode,
        snapshotPath,
        expectedChanges,
        runInteractions,
        maxInteractions,
      });
      return { content: [{ type: "text" as const, text: report }] };
    } catch (error: unknown) {
      return {
        isError: true,
        content: [
          {
            type: "text" as const,
            text: `Erro ao verificar integridade funcional: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
      };
    }
  }
);

server.tool(
  "references",
  "Tira um screenshot de um site de referência e o envia ao agente designer, que retorna um REFERENCE.md preenchido com as características de design identificadas.",
  {
    url: z.string().describe("URL do site de referência."),
    screenshotPath: z
      .string()
      .optional()
      .describe("Opcional: caminho onde salvar o screenshot capturado."),
    focus: z
      .string()
      .optional()
      .describe("Opcional: seção, interação ou detalhe específico que o agente deve navegar e analisar."),
  },
  async ({ url, screenshotPath, focus }) => {
    try {
      const referenceMd = await analyzeReference(url, { screenshotPath, focus });
      return { content: [{ type: "text" as const, text: referenceMd }] };
    } catch (error: unknown) {
      return {
        isError: true,
        content: [
          {
            type: "text" as const,
            text: `Erro ao analisar referência: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
      };
    }
  }
);

server.tool(
  "generate_shader_component",
  "Gera o código de um shader injetando novos valores padrão customizados pelo agente.",
  {
    shaderId: z.string().describe("O ID do shader (ex: 'grain')"),
    defaultAmount: z.number().optional().describe("Valor padrão para a intensidade do efeito"),
  },
  async ({ shaderId, defaultAmount }) => {
    const shader = shadersRegistry[shaderId];

    if (!shader) {
      return {
        isError: true,
        content: [{ type: "text" as const, text: "Shader não encontrado." }],
      };
    }

    let code = shader.code;
    if (defaultAmount !== undefined) {
      // Modifica o default dinamicamente no código retornado se o agente solicitar
      code = code.replace(/(amount\s*=\s*)-?\d+(?:\.\d+)?/g, `$1${defaultAmount}`);
    }

    return {
      content: [{ type: "text" as const, text: code }],
    };
  }
);

export {
  server,
  takeScreenshot,
  shadersRegistry,
  verifyFunctionalIntegrity,
};

export {
  startAgency,
} from "./utils/designAgency.js";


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
