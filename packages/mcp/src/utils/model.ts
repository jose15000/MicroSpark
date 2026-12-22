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

let model: AgencyModel | null = null;

export function getAgencyModel(): AgencyModel {
  if (!model) {
    loadEnv();

    const nvidiaApiKey = process.env.NVIDIA_API_KEY?.trim();
    if (nvidiaApiKey) {
      model = new ChatOpenAI({
        apiKey: nvidiaApiKey,
        configuration: {
          baseURL: process.env.NVIDIA_BASE_URL?.trim() || "https://integrate.api.nvidia.com/v1",
        },
        model: process.env.NVIDIA_MODEL?.trim() || "nvidia/nemotron-3.5-super-vl-120b-a12b",
        temperature: 0.1,
        maxTokens: 4096,
        maxRetries: 2,
        timeout: 45000,
      });
      return model;
    }

    const groqApiKey = process.env.GROQ_API_KEY?.trim();
    if (groqApiKey) {
      model = new ChatGroq({
        apiKey: groqApiKey,
        model: process.env.GROQ_MODEL?.trim() || "qwen/qwen3.8-27b",
        temperature: 0.1,
        maxTokens: 900,
        maxRetries: 4,
      });
      return model;
    }

    throw new Error(
      "API key is required to run the design agency. Set NVIDIA_API_KEY (recommended, e.g. moonshotai/kimi-k2.5) or GROQ_API_KEY in your environment or .env file."
    );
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

  const configuredModel =
    process.env.STAGEHAND_MODEL?.trim() ||
    process.env.GROQ_MODEL?.trim() ||
    "groq/openai/gpt-oss-20b";
  const providerPattern: RegExp = /^(openai|anthropic|google|groq|cerebras)\//;
  const modelName = (
    providerPattern.test(configuredModel) ? configuredModel : `groq/${configuredModel}`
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
 * Executa uma chamada única (single-shot, sem tools nem loop ReAct) ao modelo juiz.
 */
export async function invokeJudgeModel(
  systemPrompt: string,
  content: JudgeMessageContent
): Promise<string> {
  const judge = getAgencyModel();
  const response = await judge.invoke([
    new SystemMessage(systemPrompt),
    new HumanMessage({ content }),
  ]);
  return extractMessageText(response);
}

/**
 * Executa o modelo juiz com acesso opcional a tools locais leves (ex.: `load_skill`).
 * Faz fallback gracioso para `invokeJudgeModel` caso o provider/VLM rejeite tool-calling com imagem.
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

  const judge = getAgencyModel();
  const toolSpecs = tools.map((t) => ({
    type: "function" as const,
    function: {
      name: t.name,
      description: t.description,
      parameters: t.parameters,
    },
  }));
  const toolMap = new Map(tools.map((t) => [t.name, t]));

  const boundJudge =
    judge instanceof ChatOpenAI
      ? judge.bindTools(toolSpecs)
      : judge.bindTools(toolSpecs);

  const initialMessages = [
    new SystemMessage(systemPrompt),
    new HumanMessage({ content }),
  ];

  let response: Awaited<ReturnType<typeof boundJudge.invoke>>;
  try {
    response = await boundJudge.invoke(initialMessages);
  } catch (err) {
    console.warn(
      `[microspark-mcp] Tool-calling com imagem indisponível no modelo juiz; usando fallback single-shot: ${
        err instanceof Error ? err.message : String(err)
      }`
    );
    const text = await invokeJudgeModel(systemPrompt, content);
    return { text, loadedTools: [] };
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

  const finalResponse = await judge.invoke([
    new SystemMessage(enrichedSystemPrompt),
    new HumanMessage({ content }),
  ]);

  return { text: extractMessageText(finalResponse), loadedTools };
}
