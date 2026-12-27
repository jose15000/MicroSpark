import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const FALLBACK_MANIFESTO = `# Microspark Aesthetic Manifesto // Anti-AI Design System
- Assimetria intencional em vez de 3 cards idênticos ou heros centralizados monótonos.
- Tipografia monumental no H1 (text-7xl+) combinada com metadados monoespaçados.
- Superfícies táteis, shaders WebGL ou ruído SVG em vez de blur-blobs e glassmorphism barrento.
- Contraste real com bordas precisas de 1px em vez de sombras difusas pesadas.`;

export interface AuditSkillMetadata {
  id: string;
  name: string;
  description: string;
  whenToUse: string;
  loadContent: () => Promise<string>;
}

let cachedManifesto: string | null = null;

async function loadManifesto(): Promise<string> {
  if (cachedManifesto) return cachedManifesto;

  const candidates = [
    path.resolve(__dirname, "../DESIGN.md"),
    path.resolve(__dirname, "../../DESIGN.md"),
    path.resolve(__dirname, "../../../DESIGN.md"),
  ];

  for (const candidate of candidates) {
    try {
      cachedManifesto = await fs.readFile(candidate, "utf-8");
      return cachedManifesto;
    } catch {
      // tenta próximo caminho
    }
  }

  return FALLBACK_MANIFESTO;
}

const AUDIT_SKILLS: AuditSkillMetadata[] = [
  {
    id: "microspark-manifesto",
    name: "MicroSpark Aesthetic Manifesto",
    description:
      "Diretrizes de estética editorial, brutalismo industrial, dark mode de alto contraste, tipografia monumental e superfícies táteis/WebGL.",
    whenToUse:
      "Carregue em landing pages ou portfólios dark/técnicos/editoriais/autorais — mesmo quando houver `DESIGN_SYSTEM.md` — para reforçar o senso crítico contra AI slop. Só deixe de carregar quando `DESIGN_SYSTEM.md` ou `REFERENCE.md` especificar explicitamente uma estética incompatível (ex.: dashboard SaaS funcional, site light-mode corporativo/minimalista, e-commerce tradicional ou app utilitário).",
    loadContent: loadManifesto,
  },
];

export function listAuditSkills(): AuditSkillMetadata[] {
  return AUDIT_SKILLS;
}

export function getAuditSkill(id: string): AuditSkillMetadata | undefined {
  return AUDIT_SKILLS.find((skill) => skill.id === id);
}

export async function loadAuditSkillContent(id: string): Promise<string> {
  const skill = getAuditSkill(id);
  if (!skill) {
    const validIds = AUDIT_SKILLS.map((s) => s.id).join(", ");
    return `Skill '${id}' não encontrada. IDs válidos: ${validIds}.`;
  }
  return await skill.loadContent();
}

export function formatAuditSkillsCatalog(): string {
  return AUDIT_SKILLS.map(
    (skill) =>
      `- \`${skill.id}\` (**${skill.name}**): ${skill.description}\n  - **Quando carregar:** ${skill.whenToUse}`
  ).join("\n");
}
