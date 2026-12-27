import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as dotenv from "dotenv";

let envLoaded = false;

function hasApiKey(): boolean {
  return Boolean(
    process.env.NVIDIA_API_KEY ||
      process.env.GEMINI_API_KEY ||
      process.env.GOOGLE_API_KEY ||
      process.env.OPENROUTER_API_KEY ||
      process.env.GROQ_API_KEY
  );
}

export function loadEnv(): void {
  if (envLoaded) return;
  envLoaded = true;

  // 1. Standard cwd attempt (não sobrescreve variáveis já definidas no ambiente/MCP config)
  dotenv.config({ quiet: true });

  // 2. Upward search from cwd and from this module's directory to complement missing keys
  try {
    const currentModuleDir = path.dirname(fileURLToPath(import.meta.url));
    const searchStarts = [process.cwd(), currentModuleDir];
    const loadedPaths = new Set<string>();

    for (const startDir of searchStarts) {
      let dir = path.resolve(startDir);
      while (true) {
        for (const envFile of [".env.local", ".env"]) {
          const envPath = path.join(dir, envFile);
          if (!loadedPaths.has(envPath) && fs.existsSync(envPath)) {
            loadedPaths.add(envPath);
            dotenv.config({ path: envPath, quiet: true });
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

  // Garante compatibilidade para checagens futuras
  void hasApiKey;
}
