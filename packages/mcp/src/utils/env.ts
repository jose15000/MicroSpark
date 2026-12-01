import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as dotenv from "dotenv";

let envLoaded = false;

export function loadEnv(): void {
  if (envLoaded && process.env.OPENROUTER_API_KEY) return;
  envLoaded = true;

  if (process.env.OPENROUTER_API_KEY) {
    return;
  }

  // 1. Standard cwd attempt
  dotenv.config();
  if (process.env.OPENROUTER_API_KEY) {
    return;
  }

  // 2. Upward search from cwd and from this module's directory
  try {
    const currentModuleDir = path.dirname(fileURLToPath(import.meta.url));
    const searchStarts = [process.cwd(), currentModuleDir];

    for (const startDir of searchStarts) {
      let dir = path.resolve(startDir);
      while (true) {
        for (const envFile of [".env.local", ".env"]) {
          const envPath = path.join(dir, envFile);
          if (fs.existsSync(envPath)) {
            dotenv.config({ path: envPath });
            if (process.env.OPENROUTER_API_KEY) {
              return;
            }
          }
        }
        const parentDir = path.dirname(dir);
        if (parentDir === dir) {
          break;
        }
        dir = parentDir;
      }
    }
  } catch {
    // Silently fall through if path resolution fails
  }
}
