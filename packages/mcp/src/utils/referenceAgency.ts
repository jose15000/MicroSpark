import { createAgent } from "langchain";
import { HumanMessage } from "@langchain/core/messages";
import { REFERENCE_ANALYST_SYSTEM_PROMPT } from "./prompts.js";
import { getAgencyModel, lastMessageText } from "./model.js";
import {
  BrowserSession,
  compactAnimationsForPrompt,
  compactTelemetryForPrompt,
} from "./browserSession.js";
import { createBrowserTools } from "./screenshotTool.js";
import { saveScreenshot } from "./saveScreenshot.js";

export interface ReferenceOptions {
  screenshotPath?: string;
  focus?: string;
}

/**
 * Abre uma sessão Stagehand local, faz a captura estruturada inicial da
 * referência e entrega ao agente ferramentas interativas para testar estados,
 * interações e animações antes de preencher o REFERENCE.md.
 */
export async function analyzeReference(
  url: string,
  options: ReferenceOptions = {}
): Promise<string> {
  const session = await BrowserSession.open();

  try {
    const shot = await session.captureStructured(url);

    if (options.screenshotPath) {
      await saveScreenshot(shot, options.screenshotPath);
    }

    const animations = await session.collectAnimations().catch(() => undefined);
    const tools = createBrowserTools(session, {
      screenshotCaption:
        "Screenshot of the design reference after the interaction/state you tested. Use it as visual evidence.",
    });
    const agent = createAgent({
      name: "UX Designer",
      model: getAgencyModel(),
      tools,
      systemPrompt: REFERENCE_ANALYST_SYSTEM_PROMPT,
    });

    const focusBlock = options.focus
      ? `\n\nSPECIFIC FOCUS REQUESTED BY USER:\n${options.focus}\nUse your interactive Stagehand tools (browser_act, browser_observe, browser_extract, take_screenshot, inspect_dom_telemetry, inspect_animations) to scroll/navigate to that exact section, interact with it across states, and document the exact visual, DOM, layout, and motion mechanics you observe in detail (especially under Motion & Interaction and Microdetails).\n`
      : "";

    const userText = `Design reference: ${url}${focusBlock}

Initial capture attached (screenshot + compact DOM_TELEMETRY + ANIMATION_TELEMETRY). Stagehand session is open with tools: take_screenshot, browser_navigate, browser_observe, browser_act, browser_extract, inspect_dom_telemetry, inspect_animations.
If static/simple and no specific focus requires navigation, fill REFERENCE.md directly. Otherwise, use the tools (up to 5-6 focused calls) to navigate/scroll to the target interaction and observe before/during/after states, then return ONLY the filled REFERENCE.md.

DOM_TELEMETRY:${JSON.stringify(compactTelemetryForPrompt(shot.telemetry))}${
  animations
    ? `\nANIMATION_TELEMETRY:${JSON.stringify(compactAnimationsForPrompt(animations))}`
    : ""
}

Return ONLY the filled REFERENCE.md.`;

    const result = await agent.invoke(
      {
        messages: [
          new HumanMessage({
            content: [
              { type: "text", text: userText },
              {
                type: "image_url",
                image_url: {
                  url: `data:${shot.mimeType};base64,${shot.base64}`,
                },
              },
            ],
          }),
        ],
      },
      { recursionLimit: 14 }
    );
    return lastMessageText(result);
  } finally {
    await session.close();
  }
}
