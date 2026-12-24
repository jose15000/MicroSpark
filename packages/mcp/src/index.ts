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
import { generateDesignSystem } from "./utils/designSystemAgency.js";
import { analyzeReference } from "./utils/referenceAgency.js";
import { verifyFunctionalIntegrity } from "./utils/qaAgency.js";
import { browserSessionManager } from "./utils/browserSessionManager.js";
import {
  BROWSER_TOOL_DESCRIPTION,
  browserToolSchema,
  executeBrowserAction,
} from "./utils/browserTool.js";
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
  "browser",
  BROWSER_TOOL_DESCRIPTION,
  browserToolSchema,
  async (args) => {
    try {
      const content = await executeBrowserAction(args);
      return { content };
    } catch (error: unknown) {
      return {
        isError: true,
        content: [
          {
            type: "text" as const,
            text: `Erro na tool browser (${args.action}): ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
      };
    }
  }
);

server.tool(
  "audit",
  "Executa uma auditoria visual grounded neutra por padrão (sem impor o manifesto a todo site), permitindo que o próprio juiz carregue skills estéticas sob demanda (ex.: `microspark-manifesto`) via `load_skill` quando aplicável. Prefira explorar antes com a tool `browser` e passar `sessionId` + `findings`; se apenas `url` for informada, faz captura estruturada rápida e fecha o browser antes de chamar o juiz.",
  {
    url: z
      .string()
      .optional()
      .describe("URL da página a auditar (obrigatório se `sessionId` não for informado)."),
    sessionId: z
      .string()
      .optional()
      .describe("ID da sessão aberta via tool `browser` com capturas e `interactionLog`."),
    captureIds: z
      .array(z.string())
      .optional()
      .describe("Opcional: IDs específicos de capturas da sessão (máx. 4 enviadas ao juiz)."),
    findings: z
      .string()
      .optional()
      .describe("Opcional: resumo das interações, estados e observações coletadas pelo modelo principal."),
    closeSession: z
      .boolean()
      .optional()
      .describe("Opcional: se true, encerra a sessão `browser` após ler as evidências."),
    referencePath: z
      .string()
      .optional()
      .describe("Opcional: caminho para um REFERENCE.md usado como referência visual do projeto."),
    designSystemPath: z
      .string()
      .optional()
      .describe("Opcional: caminho para um DESIGN_SYSTEM.md para validar aderência aos tokens e regras do projeto."),
    intent: z
      .string()
      .optional()
      .describe("Opcional: breve descrição da identidade/objetivo do site para evitar sugestões que descaracterizem a marca."),
    screenshotPath: z
      .string()
      .optional()
      .describe("Opcional: caminho onde salvar o(s) screenshot(s) enviado(s) ao juiz."),
    device: z
      .enum(["desktop", "mobile", "all"])
      .optional()
      .default("all")
      .describe(
        "Viewport no modo fallback por `url`: 'all' (1440x900 + dobra 1280x800 + mobile 375x844), 'desktop' (1440x900) ou 'mobile' (375x844)."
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
    sessionId,
    captureIds,
    findings,
    closeSession,
    referencePath,
    designSystemPath,
    intent,
    screenshotPath,
    device,
    saveSnapshotPath,
    compareSnapshotPath,
    expectedChanges,
  }) => {
    try {
      const report = await startAgency(url, {
        sessionId,
        captureIds,
        findings,
        closeSession,
        referencePath,
        designSystemPath,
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
  "Valida integridade funcional antes/depois de redesigns em modo single-shot (persona MicroSpark QA Tester, sem runner determinístico): em 'baseline' salva inventário funcional JSON; em 'verify' envia diff + `interactionLog` + `findings` (da sessão `browser`) em 1 chamada única para o juiz QA.",
  {
    url: z
      .string()
      .optional()
      .describe("URL da página a verificar (obrigatório se `sessionId` não for informado)."),
    sessionId: z
      .string()
      .optional()
      .describe("ID da sessão aberta via tool `browser` após explorar os controles com `readOnly: true`."),
    captureIds: z
      .array(z.string())
      .optional()
      .describe("Opcional: até 2 IDs de capturas da sessão como evidência visual de estado."),
    findings: z
      .string()
      .optional()
      .describe("Opcional: resumo das verificações interativas executadas pelo modelo principal."),
    closeSession: z
      .boolean()
      .optional()
      .describe("Opcional: se true, encerra a sessão `browser` após ler as evidências."),
    mode: z
      .enum(["baseline", "verify"])
      .optional()
      .default("verify")
      .describe("'baseline' salva o inventário funcional em JSON; 'verify' compara e envia ao juiz QA."),
    snapshotPath: z
      .string()
      .optional()
      .describe("Caminho do arquivo JSON de baseline (obrigatório em 'baseline'; opcional em 'verify')."),
    expectedChanges: z
      .array(z.string())
      .optional()
      .describe("Opcional: termos de remoções intencionais justificadas no redesign."),
  },
  async ({
    url,
    sessionId,
    captureIds,
    findings,
    closeSession,
    mode,
    snapshotPath,
    expectedChanges,
  }) => {
    try {
      const report = await verifyFunctionalIntegrity(url, {
        sessionId,
        captureIds,
        findings,
        closeSession,
        mode,
        snapshotPath,
        expectedChanges,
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
  "Analisa um site de referência em modo single-shot e retorna um REFERENCE.md preenchido. Prefira explorar antes com a tool `browser` e passar `sessionId` + `findings`; se apenas `url` for informada, faz captura estruturada rápida e fecha o browser antes de chamar o juiz.",
  {
    url: z
      .string()
      .optional()
      .describe("URL do site de referência (obrigatório se `sessionId` não for informado)."),
    sessionId: z
      .string()
      .optional()
      .describe("ID da sessão aberta via tool `browser` com capturas e `interactionLog`."),
    captureIds: z
      .array(z.string())
      .optional()
      .describe("Opcional: IDs específicos de capturas da sessão (máx. 4 enviadas ao juiz)."),
    findings: z
      .string()
      .optional()
      .describe("Opcional: observações de layout, movimento e interação coletadas pelo modelo principal."),
    closeSession: z
      .boolean()
      .optional()
      .describe("Opcional: se true, encerra a sessão `browser` após ler as evidências."),
    screenshotPath: z
      .string()
      .optional()
      .describe("Opcional: caminho onde salvar o(s) screenshot(s) capturado(s)."),
    focus: z
      .string()
      .optional()
      .describe("Opcional: seção, interação ou detalhe específico que o juiz deve priorizar no REFERENCE.md."),
  },
  async ({ url, sessionId, captureIds, findings, closeSession, screenshotPath, focus }) => {
    try {
      const referenceMd = await analyzeReference(url, {
        sessionId,
        captureIds,
        findings,
        closeSession,
        screenshotPath,
        focus,
      });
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
  "design_system",
  "Gera, extrai ou evolui um DESIGN_SYSTEM.md híbrido (regras para LLMs + tokens executáveis em CSS, Tailwind v4 @theme ou W3C JSON). Sem url/sessionId opera em 'create'; com url/sessionId sem briefing opera em 'extract'; com ambos opera em 'evolve'.",
  {
    mode: z
      .enum(["create", "extract", "evolve"])
      .optional()
      .describe("Opcional: força o modo ('create', 'extract' ou 'evolve'). Inferido automaticamente se omitido."),
    brief: z
      .string()
      .optional()
      .describe("Briefing, direção estética, público ou objetivos do Design System."),
    brandName: z
      .string()
      .optional()
      .describe("Opcional: nome da marca ou produto."),
    referencePath: z
      .string()
      .optional()
      .describe("Opcional: caminho para um REFERENCE.md usado como direção visual."),
    existingDesignSystemPath: z
      .string()
      .optional()
      .describe("Opcional: caminho para um DESIGN_SYSTEM.md existente a preservar/evoluir."),
    url: z
      .string()
      .optional()
      .describe("Opcional: URL de um site/app para extrair tokens reais via browser."),
    sessionId: z
      .string()
      .optional()
      .describe("Opcional: ID de uma sessão aberta via tool `browser`."),
    captureIds: z
      .array(z.string())
      .optional()
      .describe("Opcional: IDs específicos de capturas da sessão (máx. 4)."),
    findings: z
      .string()
      .optional()
      .describe("Opcional: observações coletadas pelo agente principal durante a navegação."),
    closeSession: z
      .boolean()
      .optional()
      .describe("Opcional: se true, encerra a sessão `browser` após ler as evidências."),
    tokenFormat: z
      .enum(["css", "tailwind", "json", "all"])
      .optional()
      .default("css")
      .describe("Formato dos tokens executáveis na seção 8: 'css' (:root), 'tailwind' (@theme), 'json' (W3C DTCG) ou 'all'."),
    outputPath: z
      .string()
      .optional()
      .describe("Opcional: caminho onde gravar o DESIGN_SYSTEM.md gerado."),
    tokensOutputPath: z
      .string()
      .optional()
      .describe("Opcional: caminho onde gravar o bloco de tokens extraído."),
    screenshotPath: z
      .string()
      .optional()
      .describe("Opcional: caminho onde salvar o(s) screenshot(s) capturado(s)."),
  },
  async ({
    mode,
    brief,
    brandName,
    referencePath,
    existingDesignSystemPath,
    url,
    sessionId,
    captureIds,
    findings,
    closeSession,
    tokenFormat,
    outputPath,
    tokensOutputPath,
    screenshotPath,
  }) => {
    try {
      const designSystemMd = await generateDesignSystem({
        mode,
        brief,
        brandName,
        referencePath,
        existingDesignSystemPath,
        url,
        sessionId,
        captureIds,
        findings,
        closeSession,
        tokenFormat,
        outputPath,
        tokensOutputPath,
        screenshotPath,
      });
      return { content: [{ type: "text" as const, text: designSystemMd }] };
    } catch (error: unknown) {
      return {
        isError: true,
        content: [
          {
            type: "text" as const,
            text: `Erro ao gerar design system: ${error instanceof Error ? error.message : String(error)}`,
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
  browserSessionManager,
  executeBrowserAction,
};

export {
  startAgency,
} from "./utils/designAgency.js";

export {
  generateDesignSystem,
} from "./utils/designSystemAgency.js";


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
