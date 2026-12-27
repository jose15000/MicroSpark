import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { ChatGroq } from "@langchain/groq";
import { ChatOpenAI } from "@langchain/openai";
import { loadEnv } from "./env.js";

export type JudgeMessageContent =
  | string
  | Array<
      | { type: "text"; text: string }
      | { type: "image_url"; image_url: { url: string } }
    >;

export type StagehandProvider = "openai" | "anthropic" | "google" | "groq" | "cerebras";
export type StagehandModelName = `${StagehandProvider}/${string}`;

export interface StagehandModelConfig {
  modelName: StagehandModelName;
  apiKey: string;
}

export type AgencyModel = ChatOpenAI | ChatGroq;
export type JudgeProviderName = "nvidia" | "gemini" | "openrouter" | "groq";

export interface JudgeCandidate {
  provider: JudgeProviderName;
  modelName: string;
  createModel: () => AgencyModel;
}

const DEFAULT_PROVIDER_ORDER: JudgeProviderName[] = [
  "nvidia",
  "gemini",
  "openrouter",
  "groq",
];

const TEXT_ONLY_GROQ_MODEL_PATTERN = /^(openai\/gpt-oss|qwen\/qwen3|allam)/i;

let model: AgencyModel | null = null;

function parseProviderOrder(): JudgeProviderName[] {
  const raw = process.env.JUDGE_PROVIDER_ORDER?.trim();
  const valid = new Set<JudgeProviderName>(DEFAULT_PROVIDER_ORDER);
  if (!raw) return [...DEFAULT_PROVIDER_ORDER];

  const ordered: JudgeProviderName[] = [];
  for (const part of raw.split(",")) {
    const name = part.trim().toLowerCase() as JudgeProviderName;
    if (valid.has(name) && !ordered.includes(name)) {
      ordered.push(name);
    }
  }
  return ordered.length > 0 ? ordered : [...DEFAULT_PROVIDER_ORDER];
}

export function getJudgeCandidates(): JudgeCandidate[] {
  loadEnv();

  const candidates: JudgeCandidate[] = [];
  const order = parseProviderOrder();

  for (const provider of order) {
    if (provider === "nvidia") {
      const apiKey = process.env.NVIDIA_API_KEY?.trim();
      if (!apiKey) continue;
      const modelName =
        process.env.NVIDIA_MODEL?.trim() || "nvidia/nemotron-3.5-super-vl-120b-a12b";
      const baseURL =
        process.env.NVIDIA_BASE_URL?.trim() || "https://integrate.api.nvidia.com/v1";
      candidates.push({
        provider,
        modelName,
        createModel: () =>
          new ChatOpenAI({
            apiKey,
            configuration: { baseURL },
            model: modelName,
            temperature: 0.1,
            maxTokens: 8192,
            maxRetries: 1,
            timeout: 120000,
          }),
      });
    } else if (provider === "gemini") {
      const apiKey =
        process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_API_KEY?.trim();
      if (!apiKey) continue;
      const modelName = process.env.GEMINI_MODEL?.trim() || "gemini-3.6-flash";
      const baseURL =
        process.env.GEMINI_BASE_URL?.trim() ||
        "https://generativelanguage.googleapis.com/v1beta/openai/";
      candidates.push({
        provider,
        modelName,
        createModel: () =>
          new ChatOpenAI({
            apiKey,
            configuration: { baseURL },
            model: modelName,
            temperature: 0.1,
            maxTokens: 8192,
            maxRetries: 1,
            timeout: 120000,
          }),
      });
    } else if (provider === "openrouter") {
      const apiKey = process.env.OPENROUTER_API_KEY?.trim();
      if (!apiKey) continue;
      const modelName =
        process.env.OPENROUTER_MODEL?.trim() || "openrouter/free";
      const baseURL =
        process.env.OPENROUTER_BASE_URL?.trim() || "https://openrouter.ai/api/v1";
      candidates.push({
        provider,
        modelName,
        createModel: () =>
          new ChatOpenAI({
            apiKey,
            configuration: {
              baseURL,
              defaultHeaders: {
                "HTTP-Referer": "https://microspark.dev",
                "X-Title": "MicroSpark MCP",
              },
            },
            model: modelName,
            temperature: 0.1,
            maxTokens: 8192,
            maxRetries: 1,
            timeout: 120000,
          }),
      });
    } else if (provider === "groq") {
      const apiKey = process.env.GROQ_API_KEY?.trim();
      if (!apiKey) continue;
      const modelName = process.env.GROQ_MODEL?.trim() || "qwen/qwen3.8-27b";
      candidates.push({
        provider,
        modelName,
        createModel: () =>
          new ChatGroq({
            apiKey,
            model: modelName,
            temperature: 0.1,
            maxTokens: 2048,
            maxRetries: 2,
          }),
      });
    }
  }

  if (candidates.length === 0) {
    throw new Error(
      "API key is required to run the design agency. Set GEMINI_API_KEY, OPENROUTER_API_KEY, NVIDIA_API_KEY or GROQ_API_KEY in your environment or .env file."
    );
  }

  return candidates;
}

function contentHasImages(content: JudgeMessageContent): boolean {
  return (
    Array.isArray(content) &&
    content.some((part) => part.type === "image_url")
  );
}

function filterCandidatesForContent(
  candidates: JudgeCandidate[],
  content: JudgeMessageContent
): JudgeCandidate[] {
  if (!contentHasImages(content)) return candidates;

  const multimodal = candidates.filter((c) => {
    if (c.provider === "groq" && TEXT_ONLY_GROQ_MODEL_PATTERN.test(c.modelName)) {
      return false;
    }
    return true;
  });

  if (multimodal.length > 0 && multimodal.length < candidates.length) {
    const skipped = candidates
      .filter((c) => !multimodal.includes(c))
      .map((c) => `${c.provider}:${c.modelName}`)
      .join(", ");
    console.warn(
      `[microspark-mcp] Pulando modelo(s) text-only para requisição com imagem: ${skipped}`
    );
    return multimodal;
  }

  return candidates;
}

function formatProviderError(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function isProviderLevelError(err: unknown): boolean {
  const msg = formatProviderError(err);
  return /\b(401|403|404|408|429|500|502|503|504)\b|timeout|timed out|ECONN|ENOTFOUND|network|fetch failed|rate limit|quota|high demand/i.test(
    msg
  );
}

export function getAgencyModel(): AgencyModel {
  if (!model) {
    const [primary] = getJudgeCandidates();
    model = primary.createModel();
  }
  return model;
}

/**
 * Configuração do LLM usada pelo Stagehand (act/observe/extract).
 * Usa Groq por padrão (openai/gpt-oss-20b para não competir com modelos de visão),
 * aceitando STAGEHAND_MODEL como override e STAGEHAND_API_KEY opcional.
 */
export function getStagehandModelConfig(): StagehandModelConfig {
  loadEnv();

  const stagehandModel = process.env.STAGEHAND_MODEL?.trim();
  const groqModel = process.env.GROQ_MODEL?.trim();
  const providerPattern: RegExp = /^(openai|anthropic|google|groq|cerebras)\//;
  const modelName = (
    stagehandModel
      ? providerPattern.test(stagehandModel)
        ? stagehandModel
        : `groq/${stagehandModel}`
      : groqModel
        ? groqModel.startsWith("groq/")
          ? groqModel
          : `groq/${groqModel}`
        : "groq/openai/gpt-oss-20b"
  ) as StagehandModelName;

  const apiKey =
    process.env.STAGEHAND_API_KEY?.trim() ||
    (modelName.startsWith("groq/") ? process.env.GROQ_API_KEY?.trim() : undefined) ||
    process.env.GROQ_API_KEY?.trim();

  if (!apiKey) {
    throw new Error(
      "Stagehand API key is required to initialize the browser session. Set GROQ_API_KEY (or STAGEHAND_API_KEY) in your environment or .env file."
    );
  }

  return { modelName, apiKey };
}

/** Extrai o texto de uma resposta direta (AIMessage) ou objeto legado de agente. */
export function extractMessageText(message: unknown): string {
  if (typeof message === "string") return message;
  const content = (message as { content?: unknown } | null)?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((c: unknown) =>
        typeof c === "string"
          ? c
          : (c as { text?: string } | null)?.text ?? JSON.stringify(c)
      )
      .join("\n");
  }
  return JSON.stringify(message, null, 2);
}

/** Extrai o texto da última mensagem do resultado de um agente ou resposta direta. */
export function lastMessageText(result: any): string {
  const messages = result?.messages;
  if (Array.isArray(messages) && messages.length > 0) {
    return extractMessageText(messages.at(-1));
  }
  return extractMessageText(result);
}

export interface JudgeToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  execute: (args: Record<string, unknown>) => Promise<string>;
}

/**
 * Executa uma chamada única (single-shot, sem tools nem loop ReAct) ao modelo juiz,
 * com fallback automático entre os provedores configurados.
 */
export async function invokeJudgeModel(
  systemPrompt: string,
  content: JudgeMessageContent
): Promise<string> {
  const candidates = filterCandidatesForContent(getJudgeCandidates(), content);
  const errors: string[] = [];

  for (const candidate of candidates) {
    try {
      const judge = candidate.createModel();
      const response = await judge.invoke([
        new SystemMessage(systemPrompt),
        new HumanMessage({ content }),
      ]);
      return extractMessageText(response);
    } catch (err) {
      const msg = formatProviderError(err);
      errors.push(`${candidate.provider} (${candidate.modelName}): ${msg}`);
      console.warn(
        `[microspark-mcp] Provider '${candidate.provider}' (${candidate.modelName}) falhou: ${msg}`
      );
    }
  }

  throw new Error(
    `Todos os provedores do modelo juiz falharam:\n- ${errors.join("\n- ")}`
  );
}

/**
 * Executa o modelo juiz com acesso opcional a tools locais leves (ex.: `load_skill`).
 * Faz fallback gracioso entre provedores configurados e, quando tool-calling não é
 * suportado pelo modelo (erro 400 não-transporte), cai para single-shot no mesmo provider.
 *
 * Em vez de reenviar `AIMessage(tool_calls)` + `ToolMessage` no Turno 2 (o que falha em modelos
 * Gemini com thinking atrás de proxies OpenAI-compat que descartam `thought_signature`), injeta
 * os conteúdos carregados diretamente no system prompt de uma chamada final limpa sem tools.
 */
export async function invokeJudgeWithTools(
  systemPrompt: string,
  content: JudgeMessageContent,
  tools: JudgeToolDefinition[],
  _options: { maxToolRounds?: number } = {}
): Promise<{ text: string; loadedTools: string[] }> {
  if (tools.length === 0) {
    const text = await invokeJudgeModel(systemPrompt, content);
    return { text, loadedTools: [] };
  }

  const candidates = filterCandidatesForContent(getJudgeCandidates(), content);
  const toolSpecs = tools.map((t) => ({
    type: "function" as const,
    function: {
      name: t.name,
      description: t.description,
      parameters: t.parameters,
    },
  }));
  const toolMap = new Map(tools.map((t) => [t.name, t]));
  const initialMessages = [
    new SystemMessage(systemPrompt),
    new HumanMessage({ content }),
  ];

  const errors: string[] = [];

  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i];
    const judge = candidate.createModel();
    const boundJudge =
      judge instanceof ChatOpenAI
        ? judge.bindTools(toolSpecs)
        : judge.bindTools(toolSpecs);

    let response: Awaited<ReturnType<typeof boundJudge.invoke>>;
    try {
      response = await boundJudge.invoke(initialMessages);
    } catch (err) {
      const msg = formatProviderError(err);
      if (isProviderLevelError(err)) {
        errors.push(`${candidate.provider} (${candidate.modelName}): ${msg}`);
        console.warn(
          `[microspark-mcp] Provider '${candidate.provider}' (${candidate.modelName}) falhou; tentando próximo fallback: ${msg}`
        );
        continue;
      }

      console.warn(
        `[microspark-mcp] Tool-calling com imagem indisponível em '${candidate.provider}' (${candidate.modelName}); tentando single-shot: ${msg}`
      );
      try {
        const singleShot = await judge.invoke(initialMessages);
        return { text: extractMessageText(singleShot), loadedTools: [] };
      } catch (singleErr) {
        const singleMsg = formatProviderError(singleErr);
        errors.push(`${candidate.provider} (${candidate.modelName}): ${singleMsg}`);
        console.warn(
          `[microspark-mcp] Single-shot também falhou em '${candidate.provider}' (${candidate.modelName}): ${singleMsg}`
        );
        continue;
      }
    }

    const toolCalls = response.tool_calls ?? [];
    if (toolCalls.length === 0) {
      return { text: extractMessageText(response), loadedTools: [] };
    }

    const loadedTools: string[] = [];
    const loadedSections: string[] = [];

    for (const tc of toolCalls) {
      const def = toolMap.get(tc.name);
      const args = (tc.args ?? {}) as Record<string, unknown>;
      const toolOutput = def
        ? await def.execute(args)
        : `Tool '${tc.name}' não encontrada.`;
      const label =
        tc.name === "load_skill" && typeof args.skillId === "string"
          ? `${tc.name}:${args.skillId}`
          : tc.name;
      loadedTools.push(label);
      loadedSections.push(`### Resultado de ${label}\n\n${toolOutput}`);
    }

    const enrichedSystemPrompt = `${systemPrompt}

---

## Conteúdo Carregado via Tools (Solicitado pelo Juiz)
Os conteúdos abaixo foram carregados sob demanda a seu pedido (${loadedTools.join(", ")}). Aplique-os nesta auditoria, liste as skills carregadas em "Skills aplicadas" e produza agora o relatório final completo (sem chamar novas tools).

${loadedSections.join("\n\n---\n\n")}`;

    const finalMessages = [
      new SystemMessage(enrichedSystemPrompt),
      new HumanMessage({ content }),
    ];

    try {
      const finalResponse = await judge.invoke(finalMessages);
      return { text: extractMessageText(finalResponse), loadedTools };
    } catch (finalErr) {
      const finalMsg = formatProviderError(finalErr);
      errors.push(`${candidate.provider} (${candidate.modelName}, final): ${finalMsg}`);
      console.warn(
        `[microspark-mcp] Chamada final falhou em '${candidate.provider}' (${candidate.modelName}); tentando fallback com skills pré-carregadas: ${finalMsg}`
      );
      for (let j = i + 1; j < candidates.length; j++) {
        const fallback = candidates[j];
        try {
          const fallbackJudge = fallback.createModel();
          const fallbackResponse = await fallbackJudge.invoke(finalMessages);
          return { text: extractMessageText(fallbackResponse), loadedTools };
        } catch (fbErr) {
          const fbMsg = formatProviderError(fbErr);
          errors.push(`${fallback.provider} (${fallback.modelName}, final): ${fbMsg}`);
          console.warn(
            `[microspark-mcp] Fallback final '${fallback.provider}' (${fallback.modelName}) falhou: ${fbMsg}`
          );
        }
      }
      break;
    }
  }

  throw new Error(
    `Todos os provedores do modelo juiz falharam:\n- ${errors.join("\n- ")}`
  );
}
