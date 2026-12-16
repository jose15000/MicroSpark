import { ChatGroq } from "@langchain/groq";
import { ChatOpenAI } from "@langchain/openai";
import { loadEnv } from "./env.js";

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

/** Extrai o texto da última mensagem do resultado de um agente. */
export function lastMessageText(result: any): string {
  const content = result?.messages?.at(-1)?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((c: any) => (typeof c === "string" ? c : c?.text || JSON.stringify(c)))
      .join("\n");
  }
  return typeof result === "string" ? result : JSON.stringify(result, null, 2);
}
