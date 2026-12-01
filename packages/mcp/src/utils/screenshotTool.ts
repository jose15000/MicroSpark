import { tool } from "langchain";
import * as z from "zod";
import { takeScreenshot } from "./takeScreenshot.js";

/** Tool de captura compartilhada; `caption` descreve ao agente o que a imagem representa. */
export function createScreenshotTool(caption: string, description: string) {
  return tool(
    async ({ url }: { url: string }) => {
      const shot = await takeScreenshot(url);
      if (!shot) return [{ type: "text", text: `Failed to capture a screenshot of ${url}.` }];
      return [
        { type: "text", text: caption },
        { type: "image", data: shot.base64, mimeType: shot.mimeType },
      ];
    },
    {
      name: "take_screenshot",
      description,
      schema: z.object({ url: z.string() }),
    }
  );
}
