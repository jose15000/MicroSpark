import { QA_TESTER_SYSTEM_PROMPT } from "./prompts.js";
import { invokeJudgeModel, type JudgeMessageContent } from "./model.js";
import { BrowserSession, type FunctionalSnapshot } from "./browserSession.js";
import {
  browserSessionManager,
  compactInteractionLogForPrompt,
  selectCapturesForJudge,
  type CapturedEvidence,
} from "./browserSessionManager.js";
import {
  compactFunctionalDiffForPrompt,
  compareFunctionalSnapshots,
  loadFunctionalSnapshot,
  saveFunctionalSnapshot,
  type FunctionalDiff,
} from "./functionalSnapshot.js";

export interface VerifyIntegrityOptions {
  mode?: "baseline" | "verify";
  snapshotPath?: string;
  expectedChanges?: string[];
  sessionId?: string;
  captureIds?: string[];
  findings?: string;
  closeSession?: boolean;
}

/**
 * Valida integridade funcional em modo single-shot (sem agente QA e sem runner determinístico).
 * - 'baseline': coleta FunctionalSnapshot via `sessionId` ou `url` e salva em JSON.
 * - 'verify': coleta FunctionalSnapshot atual, compara com baseline (se informado) e envia
 *   `FUNCTIONAL_INTEGRITY_DIFF` + `INTERACTION_LOG` + `MAIN_AGENT_FINDINGS` + até 2 screenshots
 *   da sessão para o modelo juiz QA em 1 chamada única.
 */
export async function verifyFunctionalIntegrity(
  url?: string,
  options: VerifyIntegrityOptions = {}
): Promise<string> {
  if (!options.sessionId && !url) {
    throw new Error("Informe 'sessionId' ou 'url' para verificar integridade funcional.");
  }

  const mode = options.mode ?? "verify";
  let currentSnapshot: FunctionalSnapshot;
  let interactionLogBlock = "";
  let evidenceCaptures: CapturedEvidence[] = [];

  if (options.sessionId) {
    const managed = browserSessionManager.getSession(options.sessionId);
    try {
      currentSnapshot = await managed.session.collectFunctionalSnapshot();

      if (mode === "verify") {
        if (managed.interactionLog.length > 0) {
          interactionLogBlock = `\nINTERACTION_LOG:${JSON.stringify(
            compactInteractionLogForPrompt(managed.interactionLog)
          )}`;
        }
        if (managed.captures.length > 0) {
          evidenceCaptures = selectCapturesForJudge(managed, options.captureIds, 2);
        }
      }
    } finally {
      if (options.closeSession) {
        await browserSessionManager.closeSession(options.sessionId);
      }
    }
  } else {
    const session = await BrowserSession.open({ viewport: { width: 1440, height: 900 } });
    try {
      await session.navigate(url!, {
        waitForAssets: true,
        scroll: false,
        settleMs: 800,
        focusHash: false,
      });
      currentSnapshot = await session.collectFunctionalSnapshot();
    } finally {
      // Fecha o browser antes da inferência do modelo juiz.
      await session.close();
    }
  }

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

  const diffBlock = diff
    ? `\nFUNCTIONAL_INTEGRITY_DIFF:${JSON.stringify(compactFunctionalDiffForPrompt(diff))}`
    : "\nNenhum baseline fornecido; avalie com base no inventário atual e nas evidências interativas fornecidas.";

  const findingsBlock = options.findings?.trim()
    ? `\nMAIN_AGENT_FINDINGS:\n${options.findings.trim()}`
    : "";

  const noInteractionNote =
    !interactionLogBlock && !findingsBlock
      ? "\nNenhuma exploração interativa foi fornecida pelo agente principal; avalie apenas o inventário funcional e o diff de baseline (se houver)."
      : "";

  const userText = `Verifique a integridade funcional (single-shot, read-only) de: ${currentSnapshot.url}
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
  )}${diffBlock}${interactionLogBlock}${findingsBlock}${noInteractionNote}`;

  const messageContent: Exclude<JudgeMessageContent, string> = [{ type: "text", text: userText }];

  for (const cap of evidenceCaptures) {
    messageContent.push({
      type: "text",
      text: `Screenshot [${cap.label}] ${cap.viewport.width}x${cap.viewport.height}${cap.note ? ` — ${cap.note}` : ""}`,
    });
    messageContent.push({
      type: "image_url",
      image_url: {
        url: `data:${cap.shot.mimeType};base64,${cap.shot.base64}`,
      },
    });
  }

  return await invokeJudgeModel(QA_TESTER_SYSTEM_PROMPT, messageContent);
}
