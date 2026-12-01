import { createAgent } from "langchain";
import { REFERENCE_ANALYST_SYSTEM_PROMPT } from "./prompts.js";
import { getAgencyModel, lastMessageText } from "./model.js";
import type { ScreenshotResult } from "./takeScreenshot.js";

let referenceAgent: any = null;
function getReferenceAgent() {
  referenceAgent ??= createAgent({
    name: "UX Designer",
    model: getAgencyModel(),
    tools: [],
    systemPrompt: REFERENCE_ANALYST_SYSTEM_PROMPT,
  });
  return referenceAgent;
}

/** Recebe o screenshot já capturado e devolve o REFERENCE.md preenchido. */
export async function analyzeReference(url: string, shot: ScreenshotResult): Promise<string> {
  const result = await getReferenceAgent().invoke({
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: `Screenshot of the design reference ${url}. Fill in the REFERENCE.md.` },
          { type: "image_url", image_url: { url: `data:${shot.mimeType};base64,${shot.base64}` } },
        ],
      },
    ],
  });
  return lastMessageText(result);
}
