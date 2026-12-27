export const REFERENCE_AGGREGATOR_IDS = [
  "awwwards",
  "godly",
  "siteinspire",
  "land-book",
  "lapa-ninja",
  "mobbin",
  "httpster",
  "landing-love",
  "minimal-gallery",
] as const;

export type ReferenceAggregatorId = (typeof REFERENCE_AGGREGATOR_IDS)[number];

export interface ReferenceAggregatorMeta {
  id: ReferenceAggregatorId;
  name: string;
  baseUrl: string;
  bestFor: string;
  liveSearchSupported: boolean;
  requiresAuth?: boolean;
  buildSearchUrl: (query: string) => string;
}

export const REFERENCE_AGGREGATORS: Record<ReferenceAggregatorId, ReferenceAggregatorMeta> = {
  awwwards: {
    id: "awwwards",
    name: "Awwwards",
    baseUrl: "https://www.awwwards.com",
    bestFor: "Sites premiados, direção de arte, WebGL e motion expressivo",
    liveSearchSupported: false,
    buildSearchUrl: (q) =>
      q ? `https://www.awwwards.com/websites/?text=${encodeURIComponent(q)}` : "https://www.awwwards.com/websites/",
  },
  godly: {
    id: "godly",
    name: "Godly (recent.design)",
    baseUrl: "https://recent.design",
    bestFor: "Referências modernas de produto, SaaS, estúdios e portfólios",
    liveSearchSupported: true,
    buildSearchUrl: (q) =>
      q ? `https://recent.design/websites?q=${encodeURIComponent(q)}` : "https://recent.design/websites",
  },
  siteinspire: {
    id: "siteinspire",
    name: "SiteInspire",
    baseUrl: "https://www.siteinspire.com",
    bestFor: "Editorial, institucional, tipografia e minimalismo",
    liveSearchSupported: false,
    buildSearchUrl: (q) =>
      q ? `https://www.siteinspire.com/websites?q=${encodeURIComponent(q)}` : "https://www.siteinspire.com/websites",
  },
  "land-book": {
    id: "land-book",
    name: "Land-book",
    baseUrl: "https://land-book.com",
    bestFor: "Landing pages de produto, SaaS e marketing",
    liveSearchSupported: false,
    buildSearchUrl: (q) =>
      q ? `https://land-book.com/?q=${encodeURIComponent(q)}` : "https://land-book.com/",
  },
  "lapa-ninja": {
    id: "lapa-ninja",
    name: "Lapa Ninja",
    baseUrl: "https://www.lapa.ninja",
    bestFor: "Landing pages de startups e produtos digitais",
    liveSearchSupported: false,
    buildSearchUrl: () => "https://www.lapa.ninja/",
  },
  mobbin: {
    id: "mobbin",
    name: "Mobbin",
    baseUrl: "https://mobbin.com",
    bestFor: "Fluxos reais de UI/UX web e mobile (requer login)",
    liveSearchSupported: false,
    requiresAuth: true,
    buildSearchUrl: () => "https://mobbin.com/browse/web/apps",
  },
  httpster: {
    id: "httpster",
    name: "Httpster",
    baseUrl: "https://httpster.net",
    bestFor: "Tipografia, brutalismo, minimalismo e layouts incomuns",
    liveSearchSupported: true,
    buildSearchUrl: (q) => `https://httpster.net${resolveHttpsterPath(q)}`,
  },
  "landing-love": {
    id: "landing-love",
    name: "Landing.love",
    baseUrl: "https://www.landing.love",
    bestFor: "Landing pages animadas e interativas",
    liveSearchSupported: false,
    buildSearchUrl: () => "https://www.landing.love/",
  },
  "minimal-gallery": {
    id: "minimal-gallery",
    name: "Minimal Gallery",
    baseUrl: "https://minimal.gallery",
    bestFor: "Portfólios, estúdios, editorial e design minimalista",
    liveSearchSupported: true,
    buildSearchUrl: (q) =>
      q ? `https://minimal.gallery/?s=${encodeURIComponent(q)}` : "https://minimal.gallery/",
  },
};

const OPEN_AGGREGATOR_IDS: ReferenceAggregatorId[] = [
  "godly",
  "minimal-gallery",
  "httpster",
];

const HTTPSTER_STYLE_MAP: Array<{ keywords: string[]; path: string }> = [
  { keywords: ["brutalist", "brutalismo", "brutal"], path: "/style/brutalist/" },
  { keywords: ["dark", "escuro", "noir"], path: "/style/dark/" },
  { keywords: ["light", "claro", "editorial"], path: "/style/light/" },
  { keywords: ["minimal", "minimalista", "clean"], path: "/style/minimal/" },
  { keywords: ["grid", "grade", "index"], path: "/style/grid/" },
  { keywords: ["colourful", "colorful", "colorido"], path: "/style/colourful/" },
  { keywords: ["fullscreen", "full-screen", "tela cheia"], path: "/style/fullscreen/" },
  { keywords: ["illustrative", "ilustrativo", "illustration"], path: "/style/illustrative/" },
  { keywords: ["interactive", "interativo", "motion", "webgl"], path: "/style/interactive/" },
  { keywords: ["monotone", "monochrome", "monocromatico", "monocromático"], path: "/style/monotone/" },
  { keywords: ["asymmetric", "assimetrico", "assimétrico", "unusual", "experimental"], path: "/style/non-standard-layout/" },
];

const USER_AGENT =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const FETCH_TIMEOUT_MS = 10_000;

export interface ReferenceSearchItem {
  title: string;
  url: string;
  source: ReferenceAggregatorId;
  sourceName: string;
  detailUrl?: string;
  category?: string;
}

export type ReferenceSourceStatusKind =
  | "ok"
  | "empty"
  | "blocked_by_antibot"
  | "auth_required"
  | "error";

export interface ReferenceSourceStatus {
  id: ReferenceAggregatorId;
  name: string;
  status: ReferenceSourceStatusKind;
  searchUrl: string;
  count: number;
  note?: string;
}

export interface ManualAggregatorLink {
  id: ReferenceAggregatorId;
  name: string;
  bestFor: string;
  searchUrl: string;
  reason: "antibot_protection" | "auth_required";
}

export interface ReferenceSearchOptions {
  query?: string;
  sources?: ReferenceAggregatorId[];
  limit?: number;
}

export interface ReferenceSearchResult {
  query: string;
  items: ReferenceSearchItem[];
  sourceStatuses: ReferenceSourceStatus[];
  manualAggregators: ManualAggregatorLink[];
}

function resolveHttpsterPath(query: string): string {
  const lower = query.toLowerCase();
  for (const entry of HTTPSTER_STYLE_MAP) {
    if (entry.keywords.some((kw) => lower.includes(kw))) {
      return entry.path;
    }
  }
  return "/";
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) ? String.fromCodePoint(n) : _;
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const n = parseInt(hex, 16);
      return Number.isFinite(n) ? String.fromCodePoint(n) : _;
    })
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&ndash;/g, "–")
    .replace(/&mdash;/g, "—")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanExternalUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(decodeHtmlEntities(rawUrl));
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    parsed.searchParams.delete("ref");
    parsed.searchParams.delete("utm_source");
    parsed.searchParams.delete("utm_medium");
    parsed.searchParams.delete("utm_campaign");
    return parsed.toString();
  } catch {
    return null;
  }
}

function tokenizeQuery(query: string): string[] {
  return query
    .toLowerCase()
    .split(/[\s,;/]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

function scoreItem(item: { title: string; url: string; category?: string }, tokens: string[]): number {
  if (tokens.length === 0) return 0;
  const haystack = `${item.title} ${item.url} ${item.category ?? ""}`.toLowerCase();
  let score = 0;
  for (const token of tokens) {
    if (haystack.includes(token)) score += 1;
  }
  return score;
}

async function fetchWithTimeout(url: string, timeoutMs = FETCH_TIMEOUT_MS): Promise<Response> {
  return await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/json;q=0.9,*/*;q=0.8" },
    redirect: "follow",
    signal: AbortSignal.timeout(timeoutMs),
  });
}

function isAntiBotResponse(status: number, bodySample: string): boolean {
  if (status === 403 || status === 429 || status === 503) return true;
  return /just a moment|cf-challenge|cloudflare|vercel security checkpoint|attention required/i.test(
    bodySample.slice(0, 4000)
  );
}

async function searchGodly(query: string, limit: number): Promise<{
  items: ReferenceSearchItem[];
  status: ReferenceSourceStatus;
}> {
  const meta = REFERENCE_AGGREGATORS.godly;
  const searchUrl = meta.buildSearchUrl(query);

  try {
    const res = await fetchWithTimeout(searchUrl);
    const html = await res.text();
    if (!res.ok || isAntiBotResponse(res.status, html)) {
      return {
        items: [],
        status: {
          id: meta.id,
          name: meta.name,
          status: isAntiBotResponse(res.status, html) ? "blocked_by_antibot" : "error",
          searchUrl,
          count: 0,
          note: `HTTP ${res.status}`,
        },
      };
    }

    const candidates: ReferenceSearchItem[] = [];
    const seen = new Set<string>();

    // Extrai objetos serializados do payload SSR do recent.design (Godly)
    const entryRegex =
      /id:"([a-z0-9]{5,12})",slug:"([^"]+)",title:"([^"]+)"[\s\S]{0,600}?url:"(https?:\/\/[^"]+)"/g;
    let match: RegExpExecArray | null;
    while ((match = entryRegex.exec(html)) !== null) {
      const [, id, slug, rawTitle, rawUrl] = match;
      if (/recent\.design|godly\.website|cdn\.recent\.design/i.test(rawUrl)) continue;
      const cleanedUrl = cleanExternalUrl(rawUrl);
      if (!cleanedUrl || seen.has(cleanedUrl)) continue;
      seen.add(cleanedUrl);

      const snippet = html.slice(match.index, match.index + 320);
      const catMatch = snippet.match(/category:[^}]*name:"([^"]+)"/);

      candidates.push({
        title: decodeHtmlEntities(rawTitle.replace(/\\"/g, '"')),
        url: cleanedUrl,
        source: meta.id,
        sourceName: meta.name,
        detailUrl: `https://recent.design/go/${id}`,
        ...(catMatch?.[1] ? { category: catMatch[1] } : {}),
      });
    }

    const tokens = tokenizeQuery(query);
    const ranked =
      tokens.length > 0
        ? [...candidates].sort((a, b) => scoreItem(b, tokens) - scoreItem(a, tokens))
        : candidates;

    const items = ranked.slice(0, limit);
    return {
      items,
      status: {
        id: meta.id,
        name: meta.name,
        status: items.length > 0 ? "ok" : "empty",
        searchUrl,
        count: items.length,
        ...(items.length === 0 ? { note: "Nenhum item extraído do payload atual." } : {}),
      },
    };
  } catch (err: unknown) {
    return {
      items: [],
      status: {
        id: meta.id,
        name: meta.name,
        status: "error",
        searchUrl,
        count: 0,
        note: err instanceof Error ? err.message : String(err),
      },
    };
  }
}

interface WpPost {
  title?: { rendered?: string };
  link?: string;
}

async function extractMinimalGalleryOutboundUrl(detailUrl: string): Promise<string | null> {
  try {
    const res = await fetchWithTimeout(detailUrl, 7_000);
    if (!res.ok) return null;
    const html = await res.text();
    const refMatch = html.match(/href="(https?:\/\/[^"]*ref=minimal\.gallery[^"]*)"/i);
    if (refMatch?.[1]) {
      return cleanExternalUrl(refMatch[1]);
    }
    const btnMatch = html.match(/<a[^>]+class="button"[^>]+href="(https?:\/\/[^"]+)"/i);
    if (btnMatch?.[1] && !/minimal\.gallery|mobbin\.com/i.test(btnMatch[1])) {
      return cleanExternalUrl(btnMatch[1]);
    }
    return null;
  } catch {
    return null;
  }
}

async function searchMinimalGallery(query: string, limit: number): Promise<{
  items: ReferenceSearchItem[];
  status: ReferenceSourceStatus;
}> {
  const meta = REFERENCE_AGGREGATORS["minimal-gallery"];
  const searchUrl = meta.buildSearchUrl(query);

  try {
    const perPage = Math.min(Math.max(limit * 2, 4), 10);
    const searchEndpoint = query
      ? `https://minimal.gallery/wp-json/wp/v2/posts?per_page=${perPage}&search=${encodeURIComponent(query)}`
      : `https://minimal.gallery/wp-json/wp/v2/posts?per_page=${perPage}`;

    let res = await fetchWithTimeout(searchEndpoint);
    if (!res.ok) {
      const body = await res.text();
      return {
        items: [],
        status: {
          id: meta.id,
          name: meta.name,
          status: isAntiBotResponse(res.status, body) ? "blocked_by_antibot" : "error",
          searchUrl,
          count: 0,
          note: `HTTP ${res.status}`,
        },
      };
    }

    let posts = (await res.json()) as WpPost[];
    let usedFallback = false;
    if ((!Array.isArray(posts) || posts.length === 0) && query) {
      usedFallback = true;
      res = await fetchWithTimeout(`https://minimal.gallery/wp-json/wp/v2/posts?per_page=${perPage}`);
      if (res.ok) {
        posts = (await res.json()) as WpPost[];
      }
    }

    const targets = (Array.isArray(posts) ? posts : [])
      .filter((p) => p.link)
      .slice(0, Math.max(limit, 4));

    const resolved = await Promise.all(
      targets.map(async (post) => {
        const outbound = await extractMinimalGalleryOutboundUrl(post.link!);
        if (!outbound) return null;
        return {
          title: decodeHtmlEntities(post.title?.rendered ?? new URL(outbound).hostname),
          url: outbound,
          source: meta.id,
          sourceName: meta.name,
          detailUrl: post.link,
        } satisfies ReferenceSearchItem;
      })
    );

    const seen = new Set<string>();
    const items: ReferenceSearchItem[] = [];
    for (const item of resolved) {
      if (!item || seen.has(item.url)) continue;
      seen.add(item.url);
      items.push(item);
      if (items.length >= limit) break;
    }

    return {
      items,
      status: {
        id: meta.id,
        name: meta.name,
        status: items.length > 0 ? "ok" : "empty",
        searchUrl,
        count: items.length,
        ...(usedFallback ? { note: "Sem match exato na busca WP; exibindo recentes." } : {}),
      },
    };
  } catch (err: unknown) {
    return {
      items: [],
      status: {
        id: meta.id,
        name: meta.name,
        status: "error",
        searchUrl,
        count: 0,
        note: err instanceof Error ? err.message : String(err),
      },
    };
  }
}

async function extractHttpsterDetail(detailUrl: string): Promise<{ url: string; title: string } | null> {
  try {
    const res = await fetchWithTimeout(detailUrl, 7_000);
    if (!res.ok) return null;
    const html = await res.text();
    const refMatch = html.match(/href="(https?:\/\/[^"]*ref=httpster\.net[^"]*)"/i);
    if (!refMatch?.[1]) return null;
    const cleaned = cleanExternalUrl(refMatch[1]);
    if (!cleaned) return null;

    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const rawTitle = titleMatch?.[1]
      ? titleMatch[1].replace(/\s*[|\-–—]\s*Httpster.*$/i, "")
      : new URL(cleaned).hostname;

    return {
      url: cleaned,
      title: decodeHtmlEntities(rawTitle) || new URL(cleaned).hostname,
    };
  } catch {
    return null;
  }
}

async function searchHttpster(query: string, limit: number): Promise<{
  items: ReferenceSearchItem[];
  status: ReferenceSourceStatus;
}> {
  const meta = REFERENCE_AGGREGATORS.httpster;
  const searchUrl = meta.buildSearchUrl(query);

  try {
    const res = await fetchWithTimeout(searchUrl);
    const html = await res.text();
    if (!res.ok || isAntiBotResponse(res.status, html)) {
      return {
        items: [],
        status: {
          id: meta.id,
          name: meta.name,
          status: isAntiBotResponse(res.status, html) ? "blocked_by_antibot" : "error",
          searchUrl,
          count: 0,
          note: `HTTP ${res.status}`,
        },
      };
    }

    const slugMatches = [...html.matchAll(/href="(\/website\/[a-zA-Z0-9._-]+\/)"/g)].map((m) => m[1]);
    const uniquePaths = [...new Set(slugMatches)].slice(0, Math.min(Math.max(limit * 2, 4), 10));

    const resolved = await Promise.all(
      uniquePaths.map(async (relPath) => {
        const detailUrl = `${meta.baseUrl}${relPath}`;
        const detail = await extractHttpsterDetail(detailUrl);
        if (!detail) return null;
        return {
          title: detail.title,
          url: detail.url,
          source: meta.id,
          sourceName: meta.name,
          detailUrl,
        } satisfies ReferenceSearchItem;
      })
    );

    const seen = new Set<string>();
    const items: ReferenceSearchItem[] = [];
    for (const item of resolved) {
      if (!item || seen.has(item.url)) continue;
      seen.add(item.url);
      items.push(item);
      if (items.length >= limit) break;
    }

    return {
      items,
      status: {
        id: meta.id,
        name: meta.name,
        status: items.length > 0 ? "ok" : "empty",
        searchUrl,
        count: items.length,
      },
    };
  } catch (err: unknown) {
    return {
      items: [],
      status: {
        id: meta.id,
        name: meta.name,
        status: "error",
        searchUrl,
        count: 0,
        note: err instanceof Error ? err.message : String(err),
      },
    };
  }
}

async function probeProtectedAggregator(
  id: ReferenceAggregatorId,
  query: string
): Promise<{ status: ReferenceSourceStatus; manual: ManualAggregatorLink }> {
  const meta = REFERENCE_AGGREGATORS[id];
  const searchUrl = meta.buildSearchUrl(query);

  if (meta.requiresAuth) {
    return {
      status: {
        id: meta.id,
        name: meta.name,
        status: "auth_required",
        searchUrl,
        count: 0,
        note: "Requer login no Mobbin; acesse manualmente pelo link.",
      },
      manual: {
        id: meta.id,
        name: meta.name,
        bestFor: meta.bestFor,
        searchUrl,
        reason: "auth_required",
      },
    };
  }

  try {
    const res = await fetchWithTimeout(searchUrl, 7_000);
    const body = await res.text();
    if (!res.ok || isAntiBotResponse(res.status, body)) {
      return {
        status: {
          id: meta.id,
          name: meta.name,
          status: "blocked_by_antibot",
          searchUrl,
          count: 0,
          note: `Proteção anti-bot detectada (HTTP ${res.status}); use o link direto.`,
        },
        manual: {
          id: meta.id,
          name: meta.name,
          bestFor: meta.bestFor,
          searchUrl,
          reason: "antibot_protection",
        },
      };
    }

    return {
      status: {
        id: meta.id,
        name: meta.name,
        status: "empty",
        searchUrl,
        count: 0,
        note: "Sem parser dedicado; consulte diretamente pelo link.",
      },
      manual: {
        id: meta.id,
        name: meta.name,
        bestFor: meta.bestFor,
        searchUrl,
        reason: "antibot_protection",
      },
    };
  } catch (err: unknown) {
    return {
      status: {
        id: meta.id,
        name: meta.name,
        status: "error",
        searchUrl,
        count: 0,
        note: err instanceof Error ? err.message : String(err),
      },
      manual: {
        id: meta.id,
        name: meta.name,
        bestFor: meta.bestFor,
        searchUrl,
        reason: "antibot_protection",
      },
    };
  }
}

export async function searchReferenceAggregators(
  options: ReferenceSearchOptions = {}
): Promise<ReferenceSearchResult> {
  const query = (options.query ?? "").trim();
  const limit = Math.min(Math.max(options.limit ?? 6, 1), 15);
  const explicitSources = options.sources && options.sources.length > 0;
  const requestedSources: ReferenceAggregatorId[] = explicitSources
    ? [...new Set(options.sources)]
    : OPEN_AGGREGATOR_IDS;

  const perSourceLimit = Math.max(2, Math.ceil(limit / Math.max(1, requestedSources.filter((s) => REFERENCE_AGGREGATORS[s].liveSearchSupported).length)));

  const openPromises = requestedSources
    .filter((id) => REFERENCE_AGGREGATORS[id].liveSearchSupported)
    .map((id) => {
      switch (id) {
        case "godly":
          return searchGodly(query, perSourceLimit);
        case "minimal-gallery":
          return searchMinimalGallery(query, perSourceLimit);
        case "httpster":
          return searchHttpster(query, perSourceLimit);
        default:
          return Promise.resolve({
            items: [] as ReferenceSearchItem[],
            status: {
              id,
              name: REFERENCE_AGGREGATORS[id].name,
              status: "empty" as const,
              searchUrl: REFERENCE_AGGREGATORS[id].buildSearchUrl(query),
              count: 0,
            },
          });
      }
    });

  const protectedRequested = requestedSources.filter(
    (id) => !REFERENCE_AGGREGATORS[id].liveSearchSupported
  );
  const protectedPromises = protectedRequested.map((id) => probeProtectedAggregator(id, query));

  const [openResults, protectedResults] = await Promise.all([
    Promise.all(openPromises),
    Promise.all(protectedPromises),
  ]);

  const seenUrls = new Set<string>();
  const combinedItems: ReferenceSearchItem[] = [];

  // Intercala resultados entre os agregadores para maior diversidade visual
  const maxLen = Math.max(0, ...openResults.map((r) => r.items.length));
  for (let i = 0; i < maxLen && combinedItems.length < limit; i++) {
    for (const res of openResults) {
      const item = res.items[i];
      if (!item || seenUrls.has(item.url)) continue;
      seenUrls.add(item.url);
      combinedItems.push(item);
      if (combinedItems.length >= limit) break;
    }
  }

  const sourceStatuses: ReferenceSourceStatus[] = [
    ...openResults.map((r) => r.status),
    ...protectedResults.map((r) => r.status),
  ];

  const manualAggregators: ManualAggregatorLink[] = explicitSources
    ? protectedResults.map((r) => r.manual)
    : REFERENCE_AGGREGATOR_IDS.filter((id) => !REFERENCE_AGGREGATORS[id].liveSearchSupported).map(
        (id) => {
          const meta = REFERENCE_AGGREGATORS[id];
          return {
            id: meta.id,
            name: meta.name,
            bestFor: meta.bestFor,
            searchUrl: meta.buildSearchUrl(query),
            reason: meta.requiresAuth ? "auth_required" : "antibot_protection",
          };
        }
      );

  return {
    query,
    items: combinedItems,
    sourceStatuses,
    manualAggregators,
  };
}

export function formatReferenceSearchResult(result: ReferenceSearchResult): string {
  const lines: string[] = [
    `# Busca de Referências${result.query ? ` — "${result.query}"` : ""}`,
    "",
  ];

  if (result.items.length > 0) {
    lines.push(`## Referências encontradas (${result.items.length})`);
    lines.push(
      "Use `references(action: \"analyze\", url: \"...\")` em até 3 URLs abaixo para obter `REFERENCE.md` medido + screenshot real."
    );
    lines.push("");
    for (let i = 0; i < result.items.length; i++) {
      const item = result.items[i];
      const cat = item.category ? ` · *${item.category}*` : "";
      lines.push(`${i + 1}. **${item.title}** — ${item.url} (${item.sourceName}${cat})`);
    }
    lines.push("");
  } else {
    lines.push("## Nenhuma referência retornada automaticamente");
    lines.push(
      "Tente termos mais amplos em inglês (ex.: `minimal`, `editorial`, `dark`, `portfolio`, `saas`) ou consulte os agregadores manuais abaixo."
    );
    lines.push("");
  }

  lines.push("## Status das fontes consultadas");
  for (const s of result.sourceStatuses) {
    const note = s.note ? ` — ${s.note}` : "";
    lines.push(`- **${s.name}**: \`${s.status}\` (${s.count} resultado(s))${note}`);
  }

  if (result.manualAggregators.length > 0) {
    lines.push("");
    lines.push("## Agregadores para consulta manual");
    for (const m of result.manualAggregators) {
      const reason =
        m.reason === "auth_required" ? "requer login" : "proteção anti-bot no acesso direto";
      lines.push(`- **${m.name}** (${reason}) — ${m.searchUrl}  \n  *Melhor para:* ${m.bestFor}`);
    }
  }

  return lines.join("\n");
}
