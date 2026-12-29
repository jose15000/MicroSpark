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

const FALLBACK_CAMPANHA_NARRATIVA = `# Auditoria de Gênero — Campanha / Narrativa por Scroll
- Floor: artefato central quebrado/vazio no estado parado ou reduced-motion, ausência de saída direta para conversão na 1ª dobra, ou loader bloqueando a dobra reprovam sem waiver.
- Reflex: scroll excessivo (>150vh/cena), cena sem transformação real, inconsistência de luz/câmera entre cenas, vídeo sem poster e pin travado no mobile exigem waiver com custo nomeado.`;

export interface AuditSkillMetadata {
  id: string;
  name: string;
  description: string;
  whenToUse: string;
  loadContent: () => Promise<string>;
}

let cachedManifesto: string | null = null;
let cachedCampanhaNarrativa: string | null = null;

async function loadSkillFile(candidates: string[], fallback: string): Promise<string> {
  for (const candidate of candidates) {
    try {
      return await fs.readFile(candidate, "utf-8");
    } catch {
      // tenta próximo caminho
    }
  }
  return fallback;
}

async function loadManifesto(): Promise<string> {
  if (cachedManifesto) return cachedManifesto;

  cachedManifesto = await loadSkillFile(
    [
      path.resolve(__dirname, "../DESIGN.md"),
      path.resolve(__dirname, "../../DESIGN.md"),
      path.resolve(__dirname, "../../../DESIGN.md"),
    ],
    FALLBACK_MANIFESTO
  );
  return cachedManifesto;
}

async function loadCampanhaNarrativaSkill(): Promise<string> {
  if (cachedCampanhaNarrativa) return cachedCampanhaNarrativa;

  cachedCampanhaNarrativa = await loadSkillFile(
    [
      path.resolve(__dirname, "../skills/audit-campanha-narrativa.md"),
      path.resolve(__dirname, "../../skills/audit-campanha-narrativa.md"),
      path.resolve(__dirname, "../../../skills/audit-campanha-narrativa.md"),
    ],
    FALLBACK_CAMPANHA_NARRATIVA
  );
  return cachedCampanhaNarrativa;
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
  {
    id: "campanha-narrativa",
    name: "Auditoria de Gênero: Campanha / Narrativa por Scroll",
    description:
      "Regras específicas para sites narrativos guiados por scroll (processo-em-cenas): estado parado/fallback, saída direta na 1ª dobra, teto de scroll, peso de mídia e coerência entre cenas.",
    whenToUse:
      "Carregue quando a página for um site narrativo guiado por scroll, produto em cenas (processo-em-cenas) ou campanha com seções pinned/vídeo/canvas central.",
    loadContent: loadCampanhaNarrativaSkill,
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
