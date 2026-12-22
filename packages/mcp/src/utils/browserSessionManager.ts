import crypto from "node:crypto";
import {
  BrowserSession,
  type AnimationTelemetry,
  type BrowserSessionOptions,
  type PageTelemetry,
  type ScreenshotResult,
} from "./browserSession.js";

export type InteractionAction =
  | "navigate"
  | "observe"
  | "act"
  | "extract"
  | "viewport"
  | "capture"
  | "inspect";

export interface CapturedEvidence {
  id: string;
  label: string;
  capturedAt: string;
  url: string;
  viewport: { width: number; height: number };
  viewportOnly: boolean;
  shot: ScreenshotResult;
  animations?: AnimationTelemetry;
  note?: string;
}

export interface InteractionLogEntry {
  timestamp: string;
  action: InteractionAction;
  url: string;
  detail: string;
  success: boolean;
  resultSummary?: string;
}

export interface ManagedBrowserSession {
  id: string;
  session: BrowserSession;
  createdAt: number;
  lastUsedAt: number;
  captures: CapturedEvidence[];
  interactionLog: InteractionLogEntry[];
  latestTelemetry?: PageTelemetry;
  latestAnimations?: AnimationTelemetry;
  nextCaptureSeq: number;
}

export interface SessionSummary {
  sessionId: string;
  url: string;
  capturesCount: number;
  interactionsCount: number;
  idleMs: number;
}

export const MAX_SESSIONS = 3;
export const IDLE_TTL_MS = 10 * 60 * 1000;
export const MAX_CAPTURES_PER_SESSION = 12;
export const MAX_INTERACTION_LOG = 40;
const CLEANUP_INTERVAL_MS = 60 * 1000;

function truncate(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, Math.max(0, max - 1))}…`;
}

export class BrowserSessionManager {
  private readonly sessions = new Map<string, ManagedBrowserSession>();
  private cleanupTimer: NodeJS.Timeout | null = null;
  private shutdownRegistered = false;
  private readonly opener: (options?: BrowserSessionOptions) => Promise<BrowserSession>;
  private readonly maxSessions: number;
  private readonly idleTtlMs: number;

  constructor(options?: {
    opener?: (sessionOptions?: BrowserSessionOptions) => Promise<BrowserSession>;
    maxSessions?: number;
    idleTtlMs?: number;
  }) {
    this.opener = options?.opener ?? ((opts) => BrowserSession.open(opts));
    this.maxSessions = options?.maxSessions ?? MAX_SESSIONS;
    this.idleTtlMs = options?.idleTtlMs ?? IDLE_TTL_MS;
  }

  private ensureLifecycleHooks(): void {
    if (!this.cleanupTimer) {
      this.cleanupTimer = setInterval(() => {
        void this.evictExpired();
      }, CLEANUP_INTERVAL_MS);
      this.cleanupTimer.unref();
    }
    if (!this.shutdownRegistered) {
      this.shutdownRegistered = true;
      const cleanup = () => {
        void this.closeAll();
      };
      process.once("SIGINT", cleanup);
      process.once("SIGTERM", cleanup);
      process.once("beforeExit", cleanup);
    }
  }

  private async evictExpired(): Promise<void> {
    const now = Date.now();
    const expiredIds: string[] = [];
    for (const [id, managed] of this.sessions) {
      if (now - managed.lastUsedAt > this.idleTtlMs) {
        expiredIds.push(id);
      }
    }
    await Promise.all(expiredIds.map((id) => this.closeSession(id)));
  }

  private async evictOldestIfFull(): Promise<void> {
    while (this.sessions.size >= this.maxSessions) {
      let oldest: ManagedBrowserSession | null = null;
      for (const managed of this.sessions.values()) {
        if (!oldest || managed.lastUsedAt < oldest.lastUsedAt) {
          oldest = managed;
        }
      }
      if (!oldest) break;
      await this.closeSession(oldest.id);
    }
  }

  async openSession(options: BrowserSessionOptions = {}): Promise<ManagedBrowserSession> {
    this.ensureLifecycleHooks();
    await this.evictExpired();
    await this.evictOldestIfFull();

    const session = await this.opener(options);
    const now = Date.now();
    const id = `ms_${crypto.randomBytes(4).toString("hex")}`;
    const managed: ManagedBrowserSession = {
      id,
      session,
      createdAt: now,
      lastUsedAt: now,
      captures: [],
      interactionLog: [],
      nextCaptureSeq: 1,
    };
    this.sessions.set(id, managed);
    return managed;
  }

  getSession(sessionId: string): ManagedBrowserSession {
    const managed = this.sessions.get(sessionId);
    if (!managed) {
      throw new Error(
        `Sessão '${sessionId}' não encontrada ou expirada. Chame browser({ action: "navigate", url: "..." }) para abrir uma nova sessão.`
      );
    }
    managed.lastUsedAt = Date.now();
    return managed;
  }

  addCapture(
    sessionId: string,
    data: Omit<CapturedEvidence, "id" | "capturedAt">
  ): CapturedEvidence {
    const managed = this.getSession(sessionId);
    const capture: CapturedEvidence = {
      id: `cap_${managed.nextCaptureSeq++}`,
      capturedAt: new Date().toISOString(),
      ...data,
    };
    managed.captures.push(capture);
    if (managed.captures.length > MAX_CAPTURES_PER_SESSION) {
      managed.captures.splice(0, managed.captures.length - MAX_CAPTURES_PER_SESSION);
    }
    managed.latestTelemetry = data.shot.telemetry;
    if (data.animations) {
      managed.latestAnimations = data.animations;
    }
    return capture;
  }

  recordInteraction(
    sessionId: string,
    entry: Omit<InteractionLogEntry, "timestamp">
  ): void {
    const managed = this.getSession(sessionId);
    managed.interactionLog.push({
      timestamp: new Date().toISOString(),
      action: entry.action,
      url: entry.url,
      detail: truncate(entry.detail, 200),
      success: entry.success,
      ...(entry.resultSummary
        ? { resultSummary: truncate(entry.resultSummary, 300) }
        : {}),
    });
    if (managed.interactionLog.length > MAX_INTERACTION_LOG) {
      managed.interactionLog.splice(
        0,
        managed.interactionLog.length - MAX_INTERACTION_LOG
      );
    }
  }

  async closeSession(sessionId: string): Promise<boolean> {
    const managed = this.sessions.get(sessionId);
    if (!managed) return false;
    this.sessions.delete(sessionId);
    await managed.session.close().catch(() => {});
    return true;
  }

  async closeAll(): Promise<void> {
    const all = Array.from(this.sessions.values());
    this.sessions.clear();
    await Promise.all(all.map((m) => m.session.close().catch(() => {})));
  }

  listSessions(): SessionSummary[] {
    const now = Date.now();
    return Array.from(this.sessions.values()).map((managed) => ({
      sessionId: managed.id,
      url: managed.latestTelemetry?.url ?? "",
      capturesCount: managed.captures.length,
      interactionsCount: managed.interactionLog.length,
      idleMs: now - managed.lastUsedAt,
    }));
  }
}

export const browserSessionManager = new BrowserSessionManager();

/**
 * Seleciona até `maxImages` capturas da sessão para envio ao modelo juiz.
 * Se `captureIds` for passado, respeita a ordem pedida. Caso contrário,
 * preserva a captura inicial + as `(maxImages - 1)` mais recentes.
 */
export function selectCapturesForJudge(
  managed: ManagedBrowserSession,
  captureIds?: string[],
  maxImages = 4
): CapturedEvidence[] {
  const limit = Math.max(1, maxImages);
  if (captureIds && captureIds.length > 0) {
    const byId = new Map(managed.captures.map((c) => [c.id, c]));
    const selected: CapturedEvidence[] = [];
    for (const id of captureIds) {
      const cap = byId.get(id);
      if (cap && !selected.includes(cap)) {
        selected.push(cap);
      }
      if (selected.length >= limit) break;
    }
    if (selected.length === 0) {
      throw new Error(
        `Nenhuma das capturas solicitadas (${captureIds.join(", ")}) existe na sessão '${managed.id}'.`
      );
    }
    return selected;
  }

  if (managed.captures.length <= limit) {
    return managed.captures.slice();
  }
  if (limit === 1) {
    return [managed.captures[managed.captures.length - 1]];
  }
  return [managed.captures[0], ...managed.captures.slice(-(limit - 1))];
}

export function compactInteractionLogForPrompt(
  entries: InteractionLogEntry[],
  limit = 25
) {
  return entries.slice(-limit).map((e) => ({
    action: e.action,
    url: e.url,
    detail: e.detail,
    success: e.success,
    ...(e.resultSummary ? { resultSummary: e.resultSummary } : {}),
  }));
}
