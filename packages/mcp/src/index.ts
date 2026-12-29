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
import { loadDesignSystemGrillSkill } from "./utils/designSystemSkill.js";
import {
  formatRecipesList,
  listRecipes,
  loadRecipe,
} from "./utils/recipeRegistry.js";
import { analyzeReference } from "./utils/referenceAgency.js";
import {
  REFERENCE_AGGREGATOR_IDS,
  formatReferenceSearchResult,
  searchReferenceAggregators,
} from "./utils/referenceAggregators.js";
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

server.resource(
  "Design System via Grill",
  "microspark://skills/design-system-grill",
  {
    description:
      "Skill de criação de design system por interrogatório grill-me (máx. 10 perguntas), gerando DESIGN.md com ledger de decisões auditável e tokens no formato do projeto.",
    mimeType: "text/markdown",
  },
  async (uri) => ({
    contents: [
      {
        uri: uri.href,
        mimeType: "text/markdown",
        text: await loadDesignSystemGrillSkill(),
      },
    ],
  })
);

server.resource(
  "Receita: Processo em Cenas",
  "microspark://recipes/processo-em-cenas",
  {
    description:
      "Contrato estrutural, brief de direção de asset e referências medidas para sites narrativos guiados por scroll (processo de transformação em 3 a 5 etapas).",
    mimeType: "text/markdown",
  },
  async (uri) => {
    const recipe = await loadRecipe("processo-em-cenas", { includeReferences: true });
    return {
      contents: [
        {
          uri: uri.href,
          mimeType: "text/markdown",
          text: recipe.combinedMarkdown,
        },
      ],
    };
  }
);

server.resource(
  "recipe",
  new ResourceTemplate("microspark://recipes/{recipeId}", { list: undefined }),
  {
    description: "Recupera uma receita do catálogo pelo seu ID (contrato + brief + referências).",
    mimeType: "text/markdown",
  },
  async (uri, { recipeId }) => {
    const id = Array.isArray(recipeId) ? recipeId[0] : recipeId;
    const recipe = await loadRecipe(id, { includeReferences: true });
    return {
      contents: [
        {
          uri: uri.href,
          mimeType: "text/markdown",
          text: recipe.combinedMarkdown,
        },
      ],
    };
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
  "Executa uma auditoria visual grounded, agnóstica de estilo e adversarial contra AI slop estrutural (dark e light) por padrão, com Reality Checks (Boxitis, Metrônomo Estrutural e Logo Swap Test) apoiados em `structuralSignals` do DOM. Permite carregar skills estéticas sob demanda (ex.: `microspark-manifesto`) via `load_skill`. Prefira explorar antes com a tool `browser` e passar `sessionId` + `findings`; se apenas `url` for informada, faz captura estruturada rápida e fecha o browser antes de chamar o juiz.",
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
      .describe(
        "Opcional: caminho para um DESIGN.md (ou DESIGN_SYSTEM.md) para validar aderência aos tokens e regras do projeto."
      ),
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
    skills: z
      .array(z.string())
      .optional()
      .describe(
        "Opcional: IDs de skills estéticas a pré-carregar obrigatoriamente na auditoria (ex.: ['microspark-manifesto'])."
      ),
    recipeId: z
      .string()
      .optional()
      .describe(
        "Opcional: ID de uma receita do catálogo (ex.: 'processo-em-cenas') para cobrar o contrato da receita e pré-carregar a auditoria específica do gênero."
      ),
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
    skills,
    recipeId,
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
        skills,
        recipeId,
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
  "Busca referências reais em agregadores (Godly, Minimal Gallery, Httpster ao vivo; links prontos para Awwwards, SiteInspire, Land-book, Lapa Ninja, Landing.love e Mobbin) e analisa um site em modo single-shot retornando REFERENCE.md medido + screenshot(s) reais para o agente gerador enxergar a referência. `action` é inferido como 'search' quando `query`/`sources` forem informados sem `url`/`sessionId`; caso contrário 'analyze'.",
  {
    action: z
      .enum(["analyze", "search"])
      .optional()
      .describe("Opcional: 'search' para buscar em agregadores ou 'analyze' para extrair REFERENCE.md + imagens de uma URL/sessão."),
    query: z
      .string()
      .optional()
      .describe("Modo 'search': termos de busca, gênero ou direção estética (ex.: 'editorial typography dark', 'minimal portfolio')."),
    sources: z
      .array(z.enum(REFERENCE_AGGREGATOR_IDS))
      .optional()
      .describe("Modo 'search': agregadores a consultar. Se omitido, busca nos 3 abertos (godly, minimal-gallery, httpster) e lista links manuais dos demais."),
    limit: z
      .number()
      .int()
      .min(1)
      .max(15)
      .optional()
      .default(6)
      .describe("Modo 'search': quantidade máxima de referências retornadas."),
    url: z
      .string()
      .optional()
      .describe("Modo 'analyze': URL do site de referência (obrigatório se `sessionId` não for informado)."),
    sessionId: z
      .string()
      .optional()
      .describe("Modo 'analyze': ID da sessão aberta via tool `browser` com capturas e `interactionLog`."),
    captureIds: z
      .array(z.string())
      .optional()
      .describe("Modo 'analyze': IDs específicos de capturas da sessão (máx. 4 enviadas ao juiz)."),
    findings: z
      .string()
      .optional()
      .describe("Modo 'analyze': observações de layout, movimento e interação coletadas pelo modelo principal."),
    closeSession: z
      .boolean()
      .optional()
      .describe("Modo 'analyze': se true, encerra a sessão `browser` após ler as evidências."),
    screenshotPath: z
      .string()
      .optional()
      .describe("Modo 'analyze': caminho onde salvar o(s) screenshot(s) capturado(s)."),
    focus: z
      .string()
      .optional()
      .describe("Modo 'analyze': seção, interação ou detalhe específico que o juiz deve priorizar no REFERENCE.md."),
    includeImages: z
      .boolean()
      .optional()
      .default(true)
      .describe("Modo 'analyze': quando true, inclui o(s) screenshot(s) capturado(s) como bloco(s) de imagem junto do REFERENCE.md."),
  },
  async ({
    action,
    query,
    sources,
    limit,
    url,
    sessionId,
    captureIds,
    findings,
    closeSession,
    screenshotPath,
    focus,
    includeImages,
  }) => {
    try {
      const effectiveAction =
        action ?? (!url && !sessionId && (query || (sources && sources.length > 0)) ? "search" : "analyze");

      if (effectiveAction === "search") {
        const result = await searchReferenceAggregators({ query, sources, limit });
        return {
          content: [{ type: "text" as const, text: formatReferenceSearchResult(result) }],
        };
      }

      const result = await analyzeReference(url, {
        sessionId,
        captureIds,
        findings,
        closeSession,
        screenshotPath,
        focus,
      });

      const content: Array<
        | { type: "text"; text: string }
        | { type: "image"; data: string; mimeType: string }
      > = [{ type: "text" as const, text: result.markdown }];

      if (includeImages) {
        for (const cap of result.captures) {
          content.push({
            type: "image" as const,
            data: cap.base64,
            mimeType: cap.mimeType,
          });
        }
      }

      return { content };
    } catch (error: unknown) {
      return {
        isError: true,
        content: [
          {
            type: "text" as const,
            text: `Erro na tool references: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
      };
    }
  }
);

server.tool(
  "get_recipe",
  "Retorna uma receita estrutural do catálogo Oak/MicroSpark (contrato obrigatório, custos declarados, tells de falha, brief de direção de asset e referências medidas do gênero). Sem `recipeId` (ou com 'list'), lista as receitas disponíveis.",
  {
    recipeId: z
      .string()
      .optional()
      .describe("ID da receita (ex.: 'processo-em-cenas'). Omita ou use 'list' para listar o catálogo."),
    includeReferences: z
      .boolean()
      .optional()
      .default(true)
      .describe("Quando true, anexa o repertório de exemplares medidos do gênero à receita."),
  },
  async ({ recipeId, includeReferences }) => {
    try {
      if (!recipeId || recipeId.trim() === "" || recipeId.trim().toLowerCase() === "list") {
        const recipes = await listRecipes();
        return { content: [{ type: "text" as const, text: formatRecipesList(recipes) }] };
      }

      const recipe = await loadRecipe(recipeId, { includeReferences });
      return { content: [{ type: "text" as const, text: recipe.combinedMarkdown }] };
    } catch (error: unknown) {
      return {
        isError: true,
        content: [
          {
            type: "text" as const,
            text: `Erro ao carregar receita: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
      };
    }
  }
);

server.tool(
  "design_system",
  "Carrega a skill interna design-system-grill para criar um design system por interrogatório grill-me (máx. 10 perguntas, uma por vez), gerando DESIGN.md com ledger de decisões auditável e tokens no formato do projeto. Chame esta tool sempre que pedirem design system, identidade visual, tema ou tokens para um projeto sem sistema (ou quando o brief vier apenas com adjetivos vagos como premium, clean ou moderno) e siga rigorosamente as instruções retornadas diretamente com o usuário.",
  {},
  async () => {
    try {
      const skillContent = await loadDesignSystemGrillSkill();
      return { content: [{ type: "text" as const, text: skillContent }] };
    } catch (error: unknown) {
      return {
        isError: true,
        content: [
          {
            type: "text" as const,
            text: `Erro ao carregar skill design-system-grill: ${error instanceof Error ? error.message : String(error)}`,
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
  loadDesignSystemGrillSkill,
} from "./utils/designSystemSkill.js";

export {
  listRecipes,
  loadRecipe,
  formatRecipesList,
  getRecipeAuditSkillId,
} from "./utils/recipeRegistry.js";

export {
  searchReferenceAggregators,
  formatReferenceSearchResult,
  REFERENCE_AGGREGATOR_IDS,
} from "./utils/referenceAggregators.js";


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
