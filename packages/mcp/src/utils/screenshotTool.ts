import { tool } from "langchain";
import { Command } from "@langchain/langgraph";
import { HumanMessage, ToolMessage } from "@langchain/core/messages";
import * as z from "zod";
import { takeScreenshot } from "./takeScreenshot.js";

/** Tool de captura compartilhada; `caption` descreve ao agente o que a imagem representa. */
export function createScreenshotTool(caption: string, description: string) {
  return tool(
    async ({ url }: { url: string }, config) => {
      const shot = await takeScreenshot(url);
      if (!shot) return `Failed to capture a screenshot of ${url}.`;

      return new Command({
        update: {
          messages: [
            new ToolMessage({
              tool_call_id: config?.toolCall?.id ?? "",
              name: "take_screenshot",
              content: `Captured screenshot of ${url}.`,
            }),
            new HumanMessage({
              content: [
                { type: "text", text: caption },
                {
                  type: "image_url",
                  image_url: { url: `data:${shot.mimeType};base64,${shot.base64}` },
                },
              ],
            }),
          ],
        },
      });
    },
    {
      name: "take_screenshot",
      description,
      schema: z.object({ url: z.string() }),
    }
  );
}
