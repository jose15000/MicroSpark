import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let cachedSkill: string | null = null;

export async function loadDesignSystemGrillSkill(): Promise<string> {
  if (cachedSkill) return cachedSkill;

  const candidates = [
    path.resolve(__dirname, "../skills/design-system-grill.md"),
    path.resolve(__dirname, "../../skills/design-system-grill.md"),
    path.resolve(__dirname, "../../../skills/design-system-grill.md"),
  ];

  for (const candidate of candidates) {
    try {
      cachedSkill = await fs.readFile(candidate, "utf-8");
      return cachedSkill;
    } catch {
      // tenta próximo caminho
    }
  }

  throw new Error(
    `Skill 'design-system-grill' não encontrada. Caminhos verificados: ${candidates.join(", ")}`
  );
}
