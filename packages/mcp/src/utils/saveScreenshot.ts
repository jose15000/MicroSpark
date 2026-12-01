import fs from "node:fs/promises";
import path from "node:path";
import type { ScreenshotResult } from "./takeScreenshot.js";

export async function saveScreenshot(shot: ScreenshotResult, filePath: string): Promise<string> {
  const target = path.resolve(filePath);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, Buffer.from(shot.base64, "base64"));
  return target;
}
