---
name: design-system-grill
description: Cria design system de projeto novo por interrogatório grill-me de no máximo 10 perguntas, gerando DESIGN.md com ledger de decisões auditável mais tokens no formato do projeto. Use quando pedirem design system, identidade visual, tema ou tokens para projeto sem sistema, ou quando um brief vier só com adjetivo tipo premium, clean ou moderno.
---

# Design system via grill

Tese: design system gerado de prompt vago é slop com tokens. Nenhuma
decisão entra sem resposta, alternativa rejeitada, custo nomeado e guard
que um auditor consiga cobrar numa tela ou no código. O produto não é um
tema; é um registro de decisões auditável.

Entrada: projeto novo, sem sistema. Se já existe repo, marca ou tela, leia
antes e só pergunte o que o material não resolve. Material mínimo para
começar: o que o produto faz em uma frase, para quem, e uma referência
admirada e uma rejeitada, com o porquê. Brief só de adjetivo não abre o
grill: devolva com contraexemplo e peça a frase de novo.

Se o usuário ainda não trouxer uma referência admirada e uma rejeitada,
chame `references(action: "search", query: ...)` usando o gênero/assunto da
frase do produto para trazer de 3 a 5 sites reais dos agregadores
embutidos (Godly, Minimal Gallery, Httpster; mais links diretos para
Awwwards, SiteInspire, Land-book, Lapa Ninja, Landing.love e Mobbin) e
peça ao usuário para escolher 1 admirada e 1 rejeitada com o porquê.

## Regras do interrogatório

1. Uma pergunta por vez, sempre com recomendação e custo da recomendação.
   Nunca formulário, nunca as dez perguntas de uma vez. A recomendação é
   condicional ao que já foi decidido, não gosto da casa.
2. Adjetivo não é decisão. "Premium", "clean", "moderno", "minimalista",
   "elegante" são devolvidos com contraexemplo concreto e escolha forçada
   entre extremos nomeados. Adjetivo acompanhado de decisão passa:
   "minimalista: sem card, só tipografia e fio de 1px". Teto de 2 bounces
   por pergunta; no terceiro, ofereça opções fechadas derivadas do ledger.
3. Contradição é achado. Nomeie as duas decisões, o custo de cada lado e
   force: manter a anterior, trocar, ou registrar a divergência como custo
   aceito. Contradição nunca passa em silêncio e nunca é resolvida pelo
   agente sozinho. Pares que sempre disparam confronto: trabalho principal
   vs. material principal divergentes; gênero claro institucional vs.
   motion ambiente permanente; denso vs. arejado; ousado vs. sem risco;
   minimalista vs. completo; para todo mundo.
4. Referência é evidência, não moodboard. No máximo três, citadas pela
   decisão que resolvem, medido separado de estimado. Referência não vence
   ninguém.
5. Nada de token antes da fundação. Cor, fonte e raio só na segunda
   passagem. Token cedo ancora o resto e vira tema.
6. Resposta longa e bem escrita não passa por ser bem escrita. Procure
   decisão nomeada e custo aceito, não fluência.
7. Se a pessoa cansar, feche com o que tem e marque as decisões não
   tomadas. Nunca preencha buraco com default silencioso.

## As 10 perguntas

Fundação, teto de 5:

1. Trabalho da página e público. O que ela precisa fazer, para quem, com
   que frequência e pressa. Operador diário e visitante pedem sistemas
   opostos.
2. Gênero e convenção recusada. Em que gênero opera e qual convenção dele
   recusa. É a pergunta que mais discrimina.
3. Proveniência. De onde vem a identidade: artefato do assunto, material,
   processo, lugar, marca. Sistema sem proveniência copia a média.
4. Decisão dominante. Se só uma coisa for memorável, o que é. O resto vira
   suporte contido.
5. Anti-objetivo. O que nunca pode parecer, em clichês concretos nomeados.

### Ponte visual: Fundação → Sistema

Com as perguntas 1–5 fechadas (e antes de perguntar tokens), ancore o
sistema em evidência visual real:

1. Chame `references(action: "search", query: ...)` com termos concretos
   derivados da Fundação (gênero, densidade, tom claro/escuro, domínio —
   nunca adjetivos vagos).
2. Selecione **no máximo 3** sites reais (contando a admirada da entrada,
   quando aplicável) e chame `references(action: "analyze", url: ...)` em
   cada um para receber o `REFERENCE.md` medido **mais os screenshots
   reais** no contexto.
3. Use essas imagens e medidas reais como evidência nas perguntas 6–10:
   cite qual decisão concreta cada referência resolve, separe o que foi
   medido do que foi estimado e nomeie o custo que o exemplar pagou.
   Referência nunca vence o usuário nem a Fundação.

Sistema, teto de 5. Só abra o ramo que a fundação exigir:

6. Papéis tipográficos. Display, texto e metadado com que caráter e razão
   de escala. Fonte se escolhe pelo papel.
7. Orçamento de cor. Qual acento, com qual único trabalho, e de onde
   derivam fundo, texto e estado. Acento sem orçamento vira decoração.
8. Densidade e grid. Como o espaço é gasto, âncoras, largura máxima e onde
   a quebra de grid é permitida. Uma quebra sistemática.
9. Superfície. Raio, borda, sombra e elevação como sistema pequeno: quantos
   níveis e o que cada um significa. Sombra sem significado não existe.
10. Motion e proibição. O que se move, por quê, custo e saída
    (reduced-motion, fallback, repouso composto). E o que o sistema proíbe
    mesmo que fique bonito: é a régua.

## Ledger

Cada resposta aceita vira uma entrada. Sem alternativa rejeitada não houve
decisão; sem guard auditável é opinião registrada.

```text
decisão:        frase verificável
alternativa:    o que foi rejeitado
custo aceito:   o que a escolha torna mais difícil, feio ou caro
guard:          como conferir numa tela ou no código
revisar quando: fato que, se mudar, reabre a decisão
contradições:   confrontos e como foram resolvidos, se houve
```

## Saída

1. `DESIGN.md` com o ledger completo, anti-objetivos, exceções como
   waivers permanentes com motivo e custo, referências analisadas (máx. 3,
   com URL, decisão concreta que cada uma resolveu, valores medidos
   separados de estimados e custo pago pelo exemplar — nunca como
   moodboard), e a lista explícita de decisões não tomadas com suposição
   declarada.
2. Tokens no formato do projeto (CSS variables, Tailwind, JSON), só valores
   com entrada correspondente no ledger. Nenhum valor órfão.
3. Stamp de proveniência: data, perguntas respondidas, bounces,
   contradições confrontadas e resolução de cada uma.

## Prova de fechamento

Sem perguntas novas, o sistema precisa conseguir julgar três telas, reais
ou descritas:

- Conforme: segue o sistema, passa sem waiver.
- Violação de token: guard aponta a entrada do ledger que ela quebra.
- Conforme mas genérica: respeita os tokens e mesmo assim é slop de
  template. O design system aprova, o manifesto anti-slop reprova. Se o
  sistema não reprova nada, não é sistema, é tema: volte à fundação.

## Relação com a auditoria anti-slop

O grill produz a régua; a auditoria cobra com ela. Conflito: design system
vence em token e marca, manifesto vence em padrão genérico, referência não
vence ninguém. Waiver repetido três vezes na auditoria reabre a decisão no
grill em vez de acumular exceção informal.

## Anti-padrões da própria skill

- Interrogatório infinito sem teto: atrito mata e a pessoa fica sem sistema.
- Estética da casa disfarçada de recomendação: se toda recomendação empurra
  pro mesmo visual, virou manifesto com perguntas.
- Aceitar adjetivo para ser agradável.
- Gerar token para mostrar progresso antes da fundação fechar.
- Preencher decisão não tomada com default silencioso.
- Divergência da recomendação é sinal de saúde: grill que só aceita a
  própria recomendação é formulário com teatro.
