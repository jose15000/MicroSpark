import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface RecipeMetadata {
  id: string;
  name: string;
  genre: string;
  summary: string;
  auditSkill?: string;
  references?: string;
}

export interface LoadedRecipe {
  metadata: RecipeMetadata;
  content: string;
  referencesContent?: string;
  combinedMarkdown: string;
}

async function resolveExistingDir(relativeCandidates: string[]): Promise<string | null> {
  for (const rel of relativeCandidates) {
    const candidate = path.resolve(__dirname, rel);
    try {
      const stat = await fs.stat(candidate);
      if (stat.isDirectory()) return candidate;
    } catch {
      // tenta próximo caminho
    }
  }
  return null;
}

async function resolveRecipesDir(): Promise<string> {
  const dir = await resolveExistingDir(["../recipes", "../../recipes", "../../../recipes"]);
  if (!dir) {
    throw new Error("Diretório de receitas ('recipes/') não encontrado no pacote @microspark/mcp.");
  }
  return dir;
}

async function resolveReferencesDir(): Promise<string | null> {
  return await resolveExistingDir(["../references", "../../references", "../../../references"]);
}

function parseFrontmatter(raw: string): { frontmatter: Record<string, string>; body: string } {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    return { frontmatter: {}, body: raw.trim() };
  }

  const frontmatter: Record<string, string> = {};
  for (const line of match[1].split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const sepIndex = trimmed.indexOf(":");
    if (sepIndex === -1) continue;
    const key = trimmed.slice(0, sepIndex).trim();
    const value = trimmed.slice(sepIndex + 1).trim().replace(/^['"]|['"]$/g, "");
    if (key) {
      frontmatter[key] = value;
    }
  }

  return { frontmatter, body: match[2].trim() };
}

function buildMetadata(fileName: string, fm: Record<string, string>): RecipeMetadata {
  const fallbackId = path.basename(fileName, ".md");
  return {
    id: fm.id || fallbackId,
    name: fm.name || fallbackId,
    genre: fm.genre || "geral",
    summary: fm.summary || "",
    ...(fm.auditSkill ? { auditSkill: fm.auditSkill } : {}),
    ...(fm.references ? { references: fm.references } : {}),
  };
}

export async function listRecipes(): Promise<RecipeMetadata[]> {
  const recipesDir = await resolveRecipesDir();
  const entries = await fs.readdir(recipesDir);
  const mdFiles = entries.filter((name) => name.endsWith(".md")).sort();

  const recipes: RecipeMetadata[] = [];
  for (const file of mdFiles) {
    const raw = await fs.readFile(path.join(recipesDir, file), "utf-8");
    const { frontmatter } = parseFrontmatter(raw);
    recipes.push(buildMetadata(file, frontmatter));
  }

  return recipes;
}

async function loadReferenceFile(refId: string): Promise<string | undefined> {
  const refsDir = await resolveReferencesDir();
  if (!refsDir) return undefined;

  const safeId = refId.endsWith(".md") ? refId : `${refId}.md`;
  const target = path.join(refsDir, path.basename(safeId));
  try {
    return (await fs.readFile(target, "utf-8")).trim();
  } catch {
    return undefined;
  }
}

export async function loadRecipe(
  id: string,
  options: { includeReferences?: boolean } = {}
): Promise<LoadedRecipe> {
  const includeReferences = options.includeReferences ?? true;
  const recipesDir = await resolveRecipesDir();
  const normalizedId = id.trim().replace(/\.md$/, "");

  const entries = await fs.readdir(recipesDir);
  const mdFiles = entries.filter((name) => name.endsWith(".md"));

  for (const file of mdFiles) {
    const raw = await fs.readFile(path.join(recipesDir, file), "utf-8");
    const { frontmatter, body } = parseFrontmatter(raw);
    const metadata = buildMetadata(file, frontmatter);
    if (metadata.id === normalizedId || path.basename(file, ".md") === normalizedId) {
      const referencesContent =
        includeReferences && metadata.references
          ? await loadReferenceFile(metadata.references)
          : undefined;

      const combinedMarkdown = referencesContent
        ? `${body}\n\n---\n\n${referencesContent}`
        : body;

      return {
        metadata,
        content: body,
        ...(referencesContent ? { referencesContent } : {}),
        combinedMarkdown,
      };
    }
  }

  const available = await listRecipes();
  const ids = available.map((r) => r.id).join(", ");
  throw new Error(`Receita '${id}' não encontrada. Receitas disponíveis: ${ids || "nenhuma"}.`);
}

export async function getRecipeAuditSkillId(id: string): Promise<string | undefined> {
  const recipe = await loadRecipe(id, { includeReferences: false });
  return recipe.metadata.auditSkill;
}

export function formatRecipesList(recipes: RecipeMetadata[]): string {
  if (recipes.length === 0) {
    return "Nenhuma receita disponível no catálogo.";
  }

  const lines = ["# Receitas Disponíveis (Oak / MicroSpark)", ""];
  for (const r of recipes) {
    lines.push(`- **\`${r.id}\`** — ${r.name}`);
    lines.push(`  - Gênero: \`${r.genre}\`${r.auditSkill ? ` | Auditoria: \`${r.auditSkill}\`` : ""}`);
    if (r.summary) {
      lines.push(`  - ${r.summary}`);
    }
  }
  lines.push("");
  lines.push("Use `get_recipe(recipeId: \"...\")` para carregar contrato completo, brief de asset e referências medidas.");
  return lines.join("\n");
}
