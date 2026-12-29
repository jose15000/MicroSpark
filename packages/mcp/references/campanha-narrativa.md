# Repertório Medido — Gênero Campanha / Narrativa por Scroll

> Referências reais medidas pelo próprio Oak (`BrowserSession` / `narrativeSignals`) em **2026-12-29**, viewport desktop `1440x813`, para calibrar a receita [`processo-em-cenas`](../recipes/processo-em-cenas.md).
>
> **Regra de honestidade:** valores capturados diretamente do DOM/Performance API ficam marcados como **Medido**; interpretações estruturais ficam marcadas como **Estimado**; campos fora da captura inicial ficam marcados como **Não medido**. Nunca cite exemplar sem nomear a **decisão que resolve** e o **custo que pagou**.

---

## Nota sobre o teto da receita vs. campanhas longas de hardware

As três referências de grande porte abaixo são **campanhas completas de produto** (13 a 21 seções, 35–40× a altura do viewport), não micro-sites curtos de 3–5 cenas. Por isso a receita `processo-em-cenas` estabelece um teto deliberadamente mais enxuto (`300–550 vh`, ~3–5,5× viewport) para produtos artesanais e cardápios onde o usuário quer comprar sem percorrer 30.000 px.

---

## Exemplar 1 — Apple AirPods Pro 3
- **URL:** `https://www.apple.com/airpods-pro/`
- **Data da medição:** 2026-12-29 (`1440x813`)

| Campo | Status | Valor |
| --- | --- | --- |
| Altura total (`documentHeight`) | **Medido** | `28.695 px` |
| Profundidade (`scrollDepthRatio`) | **Medido** | `35.3×` viewport |
| Seções (`sectionCount`) | **Medido** | `18` (~1.594 px / ~196 vh médios por seção) |
| Elementos sticky/pinned ≥50% dobra | **Medido** | `1` |
| Vídeos na página / sem `poster` | **Medido** | `16` vídeos / `16` sem atributo `poster` |
| Transferência inicial de mídia | **Medido** | `529 KB` |
| `h1` acima da dobra / overlay bloqueante | **Medido** | `true` / `null` (0 ms de loader bloqueante) |
| Overflow horizontal desktop | **Medido** | `false` (`0 px`) |
| Saída direta para compra na dobra | **Estimado** | A captura de `directSkipLinks` encontrou apenas âncora de nota (`#footnote-3`); navegação de compra fica na barra superior local da Apple (não classificada como âncora `#` de skip) |
| Fallback `reduced-motion` / mobile `375x844` | **Não medido** | Fora desta passagem inicial |

- **Decisão que resolve:** mostra a 1ª claim (`h1AboveFold: true`) imediatamente sem loader bloqueante e carrega mídia com parcimônia inicial (`529 KB` antes de rolar) mesmo tendo 16 vídeos na página.
- **Custo que pagou:** `35.3×` de profundidade de scroll e 16 elementos `<video>` sem atributo `poster` explícito no DOM inicial (maior risco de frame vazio se o vídeo falhar ou atrasar).

---

## Exemplar 2 — Apple MacBook Air (13" e 15")
- **URL:** `https://www.apple.com/macbook-air/`
- **Data da medição:** 2026-12-29 (`1440x813`)

| Campo | Status | Valor |
| --- | --- | --- |
| Altura total (`documentHeight`) | **Medido** | `32.469 px` |
| Profundidade (`scrollDepthRatio`) | **Medido** | `39.94×` viewport |
| Seções (`sectionCount`) | **Medido** | `13` (~2.498 px / ~307 vh médios por seção) |
| Elementos sticky/pinned ≥50% dobra | **Medido** | `0` detectados no topo inicial |
| Vídeos na página / sem `poster` | **Medido** | `8` vídeos / `8` sem atributo `poster` |
| Transferência inicial de mídia | **Medido** | `1.856 KB` |
| `h1` acima da dobra / overlay bloqueante | **Medido** | `true` / `null` |
| Overflow horizontal desktop | **Medido** | `false` (`0 px`) |
| Saída direta para compra na dobra | **Estimado** | `directSkipLinks` registrou apenas nota de rodapé (`#footnote-upgrade-2026`) |
| Fallback `reduced-motion` / mobile `375x844` | **Não medido** | Fora desta passagem inicial |

- **Decisão que resolve:** ritmo mais longo por seção (~307 vh médios) permitindo demonstrar produto em grande escala sem empilhar excesso de texto no primeiro viewport.
- **Custo que pagou:** carga inicial de mídia mais pesada (`1.856 KB`, ~3,5× acima do AirPods Pro na primeira dobra) e `8` vídeos sem `poster` explícito.

---

## Exemplar 3 — Apple iPad Pro
- **URL:** `https://www.apple.com/ipad-pro/`
- **Data da medição:** 2026-12-29 (`1440x813`)

| Campo | Status | Valor |
| --- | --- | --- |
| Altura total (`documentHeight`) | **Medido** | `30.812 px` |
| Profundidade (`scrollDepthRatio`) | **Medido** | `37.9×` viewport |
| Seções (`sectionCount`) | **Medido** | `21` (~1.467 px / ~180 vh médios por seção) |
| Elementos sticky/pinned ≥50% dobra | **Medido** | `0` detectados no topo inicial |
| Vídeos na página / sem `poster` | **Medido** | `17` vídeos / `17` sem atributo `poster` |
| Transferência inicial de mídia | **Medido** | `1.776 KB` |
| `h1` acima da dobra / overlay bloqueante | **Medido** | `true` / `null` |
| Overflow horizontal desktop | **Medido** | `false` (`0 px`) |
| Saída direta para compra na dobra | **Estimado** | `directSkipLinks` capturou apenas notas (`#footnote-upgrade-2026`, `#footnote-1`, `#footnote-4`) |
| Fallback `reduced-motion` / mobile `375x844` | **Não medido** | Fora desta passagem inicial |

- **Decisão que resolve:** fragmentação em 21 seções curtas (~180 vh médios), evitando monotonia de bloco único longo e mantendo `h1` legível sem loader bloqueante.
- **Custo que pagou:** 17 vídeos sem `poster` explícito e transferência inicial de `1.776 KB`, inviáveis sem CDN e compressão agressiva para um site pequeno/artesanal.

---

## Aprendizado aplicado à receita `processo-em-cenas`

1. **Não copiar a duração de campanhas de hardware:** 35–40× viewport é custo que só marcas com catálogo já conhecido aguentam; para produto artesanal em processo (`processo-em-cenas`), o teto saudável permanece em **3–5,5× viewport** (~80–120 vh por cena).
2. **Cobrar `poster` sem exceção:** mesmo nas referências da Apple, `videosWithoutPoster` deu 100% (16/16, 8/8, 17/17) — bom exemplo de por que referência não vence princípio de fallback.
3. **Sinalização para o coletor `narrativeSignals`:** notas de rodapé (`#footnote-*`) poluem a detecção de âncoras de saída direta; filtrar âncoras de nota em iteração futura deixa `directSkipLinks` ainda mais preciso para o juiz.
