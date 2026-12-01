import { createAgent } from "langchain";
import { createScreenshotTool } from "./screenshotTool.js";
import { DESIGNER_SYSTEM_PROMPT } from "./prompts.js";
import { getAgencyModel, lastMessageText } from "./model.js";

const implementationScreenshot = createScreenshotTool(
  "This is a screenshot of the current implementation.",
  "Takes a screenshot of the current implementation for visual guidance and better feedback."
);

let designAgent: any = null;
function getDesignAgent() {
  designAgent ??= createAgent({
    name: "UX Designer",
    model: getAgencyModel(),
    tools: [implementationScreenshot],
    systemPrompt: DESIGNER_SYSTEM_PROMPT,
  });
  return designAgent;
}

export async function startAgency(url: string): Promise<string> {
  const result = await getDesignAgent().invoke({
    messages: [{ role: "user", content: `Audit the implementation running at: ${url}` }],
  });
  return lastMessageText(result);
}
