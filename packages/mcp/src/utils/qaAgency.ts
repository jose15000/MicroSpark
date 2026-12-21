import { createAgent, tool } from "langchain";
import { HumanMessage } from "@langchain/core/messages";
import { z } from "zod";
import { QA_TESTER_SYSTEM_PROMPT } from "./prompts.js";
import { getAgencyModel, lastMessageText } from "./model.js";
import { BrowserSession, compactTelemetryForPrompt } from "./browserSession.js";
import {
  DESTRUCTIVE_ACTION_REGEX,
  compactFunctionalDiffForPrompt,
  compareFunctionalSnapshots,
  computeIntegrityStatus,
  formatIntegrityReportMarkdown,
  loadFunctionalSnapshot,
  saveFunctionalSnapshot,
  type FunctionalDiff,
  type IntegrityReport,
} from "./functionalSnapshot.js";

export interface VerifyIntegrityOptions {
  mode?: "baseline" | "verify";
  snapshotPath?: string;
  expectedChanges?: string[];
  runInteractions?: boolean;
  maxInteractions?: number;
  useAgent?: boolean;
}

function hasModelApiKey(): boolean {
  return Boolean(process.env.NVIDIA_API_KEY || process.env.GROQ_API_KEY);
}

function createSafeQaTools(session: BrowserSession, maxInteractions: number) {
  let remainingActions = maxInteractions;

  const browserObserve = tool(
    async ({ instruction }: { instruction?: string }) => {
      try {
        const result = await session.stagehand.observe(instruction, {
          page: session.page,
        });
        return JSON.stringify(
          { count: result.data.length, actions: result.data.slice(0, 20) },
          null,
          2
        );
      } catch (error: unknown) {
        return `Erro em browser_observe: ${error instanceof Error ? error.message : String(error)}`;
      }
    },
    {
      name: "browser_observe",
      description: "Lista controles acionáveis na página atual usando Stagehand observe.",
      schema: z.object({
        instruction: z.string().optional().describe("Foco opcional da observação."),
      }),
    }
  );

  const safeBrowserAct = tool(
    async ({ instruction }: { instruction: string }) => {
      if (remainingActions <= 0) {
        return `SKIPPED: orçamento máximo de ${maxInteractions} interações atingido.`;
      }
      if (DESTRUCTIVE_ACTION_REGEX.test(instruction)) {
        return `SKIPPED: ação bloqueada pela guarda read-only ("${instruction}").`;
      }

      const startUrl = await session.page.url();
      let startOrigin: string | null = null;
      try {
        startOrigin = new URL(startUrl).origin;
      } catch {
        startOrigin = null;
      }

      remainingActions--;
      try {
        const result = await session.stagehand.act(instruction, {
          page: session.page,
        });
        await session.page.waitForTimeout(250).catch(() => {});

        const currentUrl = await session.page.url();
        if (startOrigin) {
          try {
            if (new URL(currentUrl).origin !== startOrigin) {
              await session.page.goto(startUrl, { waitUntil: "domcontentloaded", timeout: 10000 }).catch(() => {});
              return `SKIPPED: ação tentou navegar para domínio externo (${currentUrl}); retornando à origem (${startUrl}).`;
            }
          } catch {
            // ignore URL parse error
          }
        }

        return JSON.stringify(
          {
            success: result.data.success,
            message: result.data.message,
            actionDescription: result.data.actionDescription,
            currentUrl,
            remainingActions,
          },
          null,
          2
        );
      } catch (error: unknown) {
        return `BROKEN: falha ao executar "${instruction}": ${error instanceof Error ? error.message : String(error)}`;
      }
    },
    {
      name: "safe_browser_act",
      description:
        "Executa uma interação read-only segura via Stagehand act (bloqueia submit, ações destrutivas e saída de domínio).",
      schema: z.object({
        instruction: z
          .string()
          .min(1)
          .describe("Ação não-destrutiva em linguagem natural."),
      }),
    }
  );

  const inspectDomTelemetry = tool(
    async ({ selectors }: { selectors?: string[] }) => {
      try {
        const telemetry = await session.collectTelemetry(selectors ?? []);
        return JSON.stringify(compactTelemetryForPrompt(telemetry), null, 2);
      } catch (error: unknown) {
        return `Erro em inspect_dom_telemetry: ${error instanceof Error ? error.message : String(error)}`;
      }
    },
    {
      name: "inspect_dom_telemetry",
      description: "Lê telemetria computada do DOM após uma interação.",
      schema: z.object({
        selectors: z.array(z.string()).optional(),
      }),
    }
  );

  return [browserObserve, safeBrowserAct, inspectDomTelemetry];
}

export async function verifyFunctionalIntegrity(
  url: string,
  options: VerifyIntegrityOptions = {}
): Promise<string> {
  const mode = options.mode ?? "verify";
  const maxInteractions = Math.max(1, Math.min(5, options.maxInteractions ?? 5));
  const runInteractions = options.runInteractions ?? true;
  const shouldUseAgent = options.useAgent ?? true;

  const session = await BrowserSession.open({ viewport: { width: 1440, height: 900 } });

  try {
    await session.navigate(url, {
      waitForAssets: true,
      scroll: false,
      settleMs: 800,
      focusHash: false,
    });

    const currentSnapshot = await session.collectFunctionalSnapshot();

    if (mode === "baseline") {
      if (!options.snapshotPath) {
        throw new Error("snapshotPath é obrigatório no modo 'baseline'.");
      }
      const savedAt = await saveFunctionalSnapshot(currentSnapshot, options.snapshotPath);
      return [
        "# Baseline Funcional Salvo (MicroSpark QA)",
        "",
        `- **URL:** ${currentSnapshot.url}`,
        `- **Arquivo:** \`${savedAt}\``,
        `- **Capturado em:** ${currentSnapshot.capturedAt}`,
        `- **Links:** ${currentSnapshot.links.length}`,
        `- **Botões / Toggles / Tabs:** ${currentSnapshot.buttons.length}`,
        `- **Formulários:** ${currentSnapshot.forms.length}`,
        `- **Headings (h1–h3):** ${currentSnapshot.headings.length}`,
      ].join("\n");
    }

    let diff: FunctionalDiff | undefined;
    if (options.snapshotPath) {
      const baseline = await loadFunctionalSnapshot(options.snapshotPath);
      diff = compareFunctionalSnapshots(
        baseline,
        currentSnapshot,
        options.expectedChanges ?? []
      );
    }

    if (runInteractions && shouldUseAgent && hasModelApiKey()) {
      try {
        const agent = createAgent({
          name: "MicroSpark QA Tester",
          model: getAgencyModel(),
          tools: createSafeQaTools(session, maxInteractions),
          systemPrompt: QA_TESTER_SYSTEM_PROMPT,
        });

        const diffBlock = diff
          ? `\nFUNCTIONAL_INTEGRITY_DIFF:${JSON.stringify(compactFunctionalDiffForPrompt(diff))}`
          : "\nNenhum baseline fornecido; faça apenas um smoke test interativo read-only.";

        const prompt = `Verifique a integridade funcional (read-only, máx. ${maxInteractions} ações) de: ${url}
Título: ${currentSnapshot.title}
Inventário atual: ${currentSnapshot.links.length} links, ${currentSnapshot.buttons.length} botões/toggles/tabs, ${currentSnapshot.forms.length} formulários, ${currentSnapshot.headings.length} headings.
Amostra de controles: ${JSON.stringify(
          currentSnapshot.buttons.slice(0, 12).map((b) => ({
            text: b.text,
            selector: b.selector,
            type: b.type,
            role: b.role,
            ariaExpanded: b.ariaExpanded,
          }))
        )}${diffBlock}`;

        const result = await agent.invoke(
          { messages: [new HumanMessage({ content: prompt })] },
          { recursionLimit: 10 }
        );
        return lastMessageText(result);
      } catch (agentError: unknown) {
        console.error(
          `[qa-agency] fallback determinístico após erro no agente QA: ${
            agentError instanceof Error ? agentError.message : String(agentError)
          }`
        );
      }
    }

    const interactions = runInteractions
      ? await session.runSafeInteractiveChecks({ maxInteractions })
      : [];

    const report: IntegrityReport = {
      url: currentSnapshot.url,
      diff,
      interactions,
      brokenInteractionsCount: interactions.filter((i) => i.status === "BROKEN").length,
      removalWarningsCount: diff?.removalWarningsCount ?? 0,
      status: computeIntegrityStatus(diff, interactions),
    };

    return formatIntegrityReportMarkdown(report);
  } finally {
    await session.close();
  }
}
