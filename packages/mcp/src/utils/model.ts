import { ChatOpenRouter } from "@langchain/openrouter";
import { loadEnv } from "./env.js";

let model: ChatOpenRouter | null = null;

export function getAgencyModel(): ChatOpenRouter {
  if (!model) {
    loadEnv();
    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
      throw new Error(
        "OpenRouter API key is required to run the design agency. Please set OPENROUTER_API_KEY in your environment or .env file."
      );
    }
    model = new ChatOpenRouter({
      apiKey,
      model: process.env.OPENROUTER_MODEL || "nvidia/nemotron-3.5-super-vl:free",
      temperature: 0.1,
    });
  }
  return model;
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
