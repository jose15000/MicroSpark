import { takeScreenshot } from "./takeScreenshot.js";

export interface AnalyseUrlOptions {
  siteName?: string;
}

export function buildReferenceAnalysisPrompt(url: string, siteName?: string): string {
  let hostname = url;
  try {
    hostname = new URL(url.startsWith("http") ? url : `https://${url}`).hostname.replace(/^www\./, "");
  } catch {
    // fallback
  }

  const targetName = siteName || hostname;

  return `# MicroSpark Reference Aesthetic Analysis // Mission Directive

Você acaba de receber a captura visual de alta resolução da URL de referência: **${targetName}** (${url}).

## Seu Objetivo
Como Senior Design Director do MicroSpark, analise minuciosamente a imagem anexada e decodifique o DNA visual desta referência.
Você deve avaliar criticamente o design e **SALVAR / ATUALIZAR** essa análise estruturada diretamente no arquivo **\`REFERENCES.md\`** na raiz do projeto.

---

## Estrutura Obrigatória para o \`REFERENCES.md\`

Se o arquivo \`REFERENCES.md\` ainda NÃO existir, crie-o iniciando com:
\`\`\`markdown
# MicroSpark Design References & Aesthetic Benchmarks

Este documento reúne análises visuais de referências de design do mundo real para guiar a direção de arte e o desenvolvimento das interfaces do MicroSpark, prevenindo vícios e clichês de IA (AI Visual Slop).
\`\`\`

Em seguida, adicione (ou atualize) o registro desta referência seguindo estritamente a estrutura abaixo:

\`\`\`markdown
## ${targetName}
- **URL**: ${url}
- **Data da Análise**: ${new Date().toISOString().split("T")[0]}

### 1. Arquétipo Visual & Atmosfera
- **Estilo Dominante**: [ex: Swiss International Editorial / Industrial Brutalism / Neo-Technical Minimalist / Cyber-Clean]
- **Sensação & Vibe**: [Descreva a impressão emocional: autoridade institucional, densidade utilitária, respiro contemplativo, etc.]
- **Como evita clichês de IA**: [Como o design escapa da fórmula genérica de 3 cards idênticos, blur-3xl roxos ou hero centralizado preguiçoso?]

### 2. Paleta de Cores & Superfícies
- **Fundo / Backgrounds**: [Cores predominantes com códigos HEX aproximados, texturas, ausência de preto puro lavado]
- **Superfícies & Camadas**: [Tons de superfície, recortes, transparências sutis, bordas nítidas de 1px com baixa opacidade]
- **Bordas & Linhas Divisórias**: [Uso de divisores sutis em vez de caixas fechadas para todo conteúdo]
- **Tipografia**: [Cores de texto primário, secundário e muted]
- **Cores de Destaque / Accent**: [Cores de destaque pontuais, aplicadas com parcimônia cirúrgica]

### 3. Tipografia & Hierarquia
- **Família Tipográfica**: [Grotesk sans, Serif editorial, Monospaced técnico, ou combinação híbrida]
- **Escala de Títulos (H1/H2)**: [Proporção monumental vs modesta, bold/light, tracking largo ou condensado]
- **Ritmo de Leitura**: [Entrelinha (leading), peso das fontes, hierarquia de subtítulos]
- **Micro-tipografia**: [Uso de tags técnicas, números tabulares, dados numéricos autênticos]

### 4. Disposição dos Elementos na Imagem (Spatial Composition)
- **Estrutura do Hero**: [Assimétrico, full-bleed, sobreposição de planos, stage amplo]
- **Grid e Ritmo Vertical**: [Variação de escalas, respiração entre blocos, ausência de 'Boxitis' repetitivo]
- **Uso do Espaço Negativo**: [Áreas generosas de respiro que transmitem solidez e confiança]
- **Tratamento de Recursos & Mídia**: [Artefatos operacionais autênticos, código ao vivo, capturas sem molduras genéricas]

### 5. Diretrizes de Aplicação para o MicroSpark
- **O que adotar imediatamente**: [3 diretrizes concretas para incorporar nos componentes do MicroSpark]
- **O que evitar**: [Armadilhas comuns se tentar copiar de forma superficial]
\`\`\`

---

## Instrução de Ação para o Agente:
1. Examine com atenção as cores, proporções tipográficas e distribuição espacial na imagem de captura anexada.
2. Verifique o conteúdo atual de \`REFERENCES.md\` (se existir, mantenha as referências anteriores e adicione esta ao final).
3. Escreva ou atualize \`REFERENCES.md\` na raiz do projeto com os dados preenchidos da análise acima.
4. Apresente um resumo executivo dos pontos visuais mais fortes desta referência.`;
}

export async function analyseUrl(url: string, siteName?: string) {
  try {
    const formattedUrl = url.startsWith("http://") || url.startsWith("https://") ? url : `https://${url}`;
    const screenshot = await takeScreenshot(formattedUrl);

    if (!screenshot) {
      return {
        isError: true,
        content: [
          {
            type: "text" as const,
            text: `Não foi possível capturar o screenshot da URL "${url}". Verifique se o endereço está correto e acessível.`,
          },
        ],
      };
    }

    const prompt = buildReferenceAnalysisPrompt(formattedUrl, siteName);

    return {
      content: [
        {
          type: "text" as const,
          text: prompt,
        },
        {
          type: "image" as const,
          data: screenshot.base64,
          mimeType: screenshot.mimeType,
        },
      ],
    };
  } catch (error: unknown) {
    return {
      isError: true,
      content: [
        {
          type: "text" as const,
          text: `Erro ao analisar URL de referência: ${error instanceof Error ? error.message : String(error)}`,
        },
      ],
    };
  }
}