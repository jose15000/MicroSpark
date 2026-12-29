---
name: audit-campanha-narrativa
description: Regras específicas de auditoria para sites do gênero campanha/narrativa guiados por scroll (incluindo a receita processo-em-cenas). Cobra estado parado/fallback, saída direta para conversão, custo de scroll, peso de mídia e coerência entre cenas.
---

# Auditoria de Gênero — Campanha / Narrativa por Scroll

Complementa o **Manifesto Anti-Slop** (`DESIGN.md`) quando a página auditada é uma narrativa controlada pelo scroll (ex.: receita `processo-em-cenas`).

> **Regra de posicionamento do Oak:** site narrativo bonito que prende o usuário no espetáculo, atrasa a primeira informação útil ou desmorona no estado parado **reprova**.

Use `DOM_TELEMETRY.narrativeSignals` (quando presente), `MULTI_VIEWPORT_TELEMETRY`, `ANIMATION_TELEMETRY` e os screenshots reais como evidência objetiva. Não invente métricas ausentes.

---

## 1. Verificações de Floor (NÃO dispensáveis — reprovam sem waiver)

Qualquer violação abaixo dispara **achado Crítico/Maior de Floor** e impede `APROVADO`:

1. **Artefato central quebrado ou vazio no estado parado / fallback**
   - Hero ou cena narrativa aparece vazia, preta, com texto invisível (`opacity: 0` aguardando scroll) ou com mídia quebrada.
   - Em `prefers-reduced-motion: reduce`, sem vídeo ou sem canvas, a página precisa permanecer composta e legível.
2. **Conversão refém do espetáculo (sem saída direta)**
   - A página esconde cardápio, catálogo, preço ou CTA principal no fim de uma sequência longa de scroll **sem** oferecer link/âncora visível na 1ª dobra ou no header (`narrativeSignals.directSkipLinks` vazio ou apontando para lugar inexistente).
   - O usuário tem direito de pular o espetáculo e ir direto à conversão.
3. **Loader ou splash bloqueando a 1ª dobra**
   - Preloader, cortina ou contagem de carregamento atrasando a primeira claim útil ou cobrindo a dobra inicial (`DOM_TELEMETRY.blockingOverlay`).

---

## 2. Verificações de Reflex (exigem waiver registrado com guard e custo)

Sem waiver válido (Guard + Motivo + Custo aceito + Revisar quando), cada item abaixo vira achado:

1. **Orçamento de scroll e densidade de cenas**
   - Referência da receita `processo-em-cenas`: ~80–120 vh por cena (~300–550 vh totais para 3–5 cenas).
   - Red flag quando `narrativeSignals.scrollDepthRatio` é desproporcional ao número de etapas (ex.: > 150 vh médios por cena ou > 7x viewport sem conversão próxima) ou há passos de scroll vazios onde nada muda.
2. **Cena sem transformação real do processo**
   - Se uma etapa existe apenas para exibir efeito (giro gratuito, zoom, parallax de texto) sem representar uma mudança real do produto/assunto, sinalize como **efeito pelo efeito** (Princípio 11 — Motion com função).
3. **Inconsistência de câmera, luz ou fundo entre cenas**
   - Cenas consecutivas com direção de luz, temperatura de cor, fundo ou escala discrepantes denunciam colagem de assets e quebram a continuidade narrativa (Princípio 3 — Proveniência e Princípio 8 — Mídia como evidência).
4. **Higiene de vídeo e peso de mídia**
   - `narrativeSignals.videosWithoutPoster > 0` indica vídeo sem fallback visual imediato.
   - `narrativeSignals.mediaTransferKB` muito alto na carga inicial indica ausência de `lazy`/otimização ou `preload` excessivo fora da cena 1.
5. **Comportamento Mobile (`375x844`)**
   - Pin pesado que trava scroll nativo, overflow horizontal (`responsiveChecks.hasHorizontalOverflow`), texto cobrindo o objeto central ou recorte que decepa o protagonista.
6. **Texto competindo com o objeto**
   - Cenas narrativas devem manter texto mínimo (1 frase curta por etapa, ~8–12 palavras). Blocos longos, bullets ou badges em excesso dentro da cena disputam atenção com a imagem.

---

## 3. Trava de Veredito Específica do Gênero

- Se **qualquer verificação de Floor** falhar (estado parado quebrado, ausência de saída direta na 1ª dobra ou loader bloqueando a dobra):
  - Status **NÃO pode ser `APROVADO`** nem `APROVADO COM AJUSTES PONTUAIS` — retorne **`PRECISA DE REFINAMENTO`**.
  - Deixe explícito no resumo que estética boa não compensa prender o usuário ou quebrar no fallback.
- Se não houver falha de Floor, mas houver **Reflex aberto sem waiver** (ex.: vídeos sem `poster`, scroll excessivo, cena decorativa, inconsistência de luz entre cenas):
  - Limite a nota de *Layout, Composição & Ritmo* ou *Autenticidade & Coerência* a no máximo `3/5` e registre o custo observado com evidência do `DOM_TELEMETRY`.
