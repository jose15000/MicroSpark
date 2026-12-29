---
id: processo-em-cenas
name: Processo em Cenas (Scroll Narrativo de Transformação)
genre: campanha/narrativa
auditSkill: campanha-narrativa
references: campanha-narrativa
summary: Sequência narrativa controlada pelo scroll que mostra a transformação física de um produto em 3 a 5 etapas reais, com conversão após o espetáculo, saída direta desde a 1ª dobra e fallback estático composto.
---

# Receita — Processo em Cenas (Scroll Narrativo de Transformação)

> **O que esta receita é:** estrutura com contrato, guardas, tells e brief de direção de asset para sites narrativos guiados por scroll (ex.: grão → moído → coado → xícara; cacau → torra → concha → barra; barro → torno → forno → peça).
>
> **O que esta receita NÃO é:** template visual, biblioteca de efeitos ou prompt pronto. A pele, a tipografia, a paleta e os assets nascem do assunto — o Oak garante que o espetáculo não virou slop nem prendeu o usuário.

---

## 1. Quando usar / Quando NÃO usar

### Use quando:
- O produto tem um **processo físico ou transformação visível em 3 a 5 etapas** que justifica mostrar a matéria mudando de estado.
- Existe um **objeto central real do domínio** (matéria-prima, ferramenta, produto acabado) capaz de protagonizar as cenas com proveniência.
- O visitante tolera explorar uma história curta antes de decidir (cafeteria autoral, chocolate *bean-to-bar*, cerâmica, azeite, torrefação, hardware de precisão, destilaria, panificação artesanal).

### NÃO use quando:
- É **SaaS sem objeto físico/artefato transformável** (forçar um objeto 3D genérico vira slop imediato).
- A página precisa **converter no primeiro viewport** (tráfego pago de resposta direta, utility, busca urgente).
- O público está em **tarefa operacional/recorrente** e não rola (dashboard, docs, checkout, suporte).
- Não há asset real ou direção consistente disponível — sem o objeto central bem resolvido, não há site.

---

## 2. Contrato Estrutural Obrigatório

Toda geração que seguir esta receita precisa cumprir os 5 itens abaixo sem exceção silenciosa:

1. **Asset central com proveniência**
   - Um objeto real do domínio ocupa o papel de protagonista em escala generosa.
   - Trocar o logo e o nome do produto **precisa quebrar a página** (se qualquer outra marca couber no mesmo visual, o asset está genérico).
2. **Scroll como linha do tempo do processo (3 a 5 cenas)**
   - Cada cena representa **uma etapa física real** da transformação (ex.: colheita → torra → moagem → barra), nunca efeito gratuito ou parallax decorativo.
   - O progresso do scroll controla a progressão entre estados (GSAP ScrollTrigger, scroll-driven CSS animations ou `position: sticky` + progresso controlado).
3. **Texto mínimo por cena**
   - **Uma frase curta por etapa** (teto prático de ~8–12 palavras) + rótulo discreto da etapa se ajudar a orientação.
   - Proibido parágrafo explicativo competindo com o objeto central dentro da cena narrativa.
4. **Conversão depois do espetáculo + saída direta desde a 1ª dobra**
   - Cardápio, catálogo, preço e CTA vêm em **grade comum e legível após a sequência narrativa**.
   - **Obrigatório:** link/âncora de saída direta visível na 1ª dobra (ex.: `"Ver cardápio"`, `"Ir aos preços"`, `"Pular para o catálogo"`) levando direto à seção de conversão sem obrigar o usuário a completar todo o scroll.
5. **Fallback estático composto**
   - Com `prefers-reduced-motion: reduce`, sem JavaScript ou se vídeo/canvas falhar, **cada cena precisa compor parada, inteira e legível** (imagem estática ou `poster` real + frase da etapa + hierarquia preservada).
   - É proibido deixar tela preta, quadro vazio, texto invisível (`opacity: 0` esperando scroll) ou cena travada no meio da transição.

---

## 3. Custos Declarados e Tetos

A receita cobra transparência sobre o que o gênero custa:

| Dimensão | Teto / Regra | Observação |
| --- | --- | --- |
| **1ª claim útil** | Visível na 1ª dobra (0 ms de loader bloqueante) | Proibido preloader, splash ou contagem de porcentagem antes do título e da saída direta. |
| **Scroll por cena** | ~80–120 vh | Acima de ~150 vh por cena exige waiver com motivo e custo nomeado. |
| **Scroll total da sequência** | ~300–550 vh (3–5 cenas) | Acima disso, o usuário sente fadiga antes de chegar ao preço/cardápio. |
| **Orçamento de mídia** | Cena 1 com `preload`; cenas 2–N em lazy | Poster/imagem inicial ≤ 150 KB (WebP/AVIF); vídeo curto ≤ 1,5–2 MB por transição. |
| **Mobile (`375x844`)** | Sem pin pesado sequestrando scroll nativo | Degradar para cenas empilhadas em fluxo vertical ou transição leve, sem overflow horizontal. |
| **Reduced-motion** | Zero animação obrigatória | `prefers-reduced-motion: reduce` exibe imediatamente os estados finais/parados compostos. |

---

## 4. Tells de Falha Específicos

Se qualquer tell abaixo aparecer, a execução falhou no contrato da receita:

- **Cena sem etapa real:** animação de giro, zoom ou blur que não corresponde a nenhuma mudança física do produto.
- **Asset genérico/trocável:** imagem stock em retângulo arredondado, blob 3D abstrato ou ícone fazendo papel de protagonista.
- **Texto competindo com a imagem:** bloco de 3–5 linhas, lista de bullets ou badge pill em cima do objeto durante a cena.
- **Conversão refém do espetáculo:** usuário precisa rolar 400–800 vh para descobrir preço, cardápio ou botão de compra (sem saída direta na 1ª dobra).
- **Quebra de luz/câmera entre cenas:** mudança brusca de temperatura de cor, direção da sombra, fundo ou distância focal que denuncia colagem de imagens desconexas.
- **Colapso no estado parado:** sem JS, sem vídeo ou em `reduced-motion`, a dobra fica vazia, com texto escondido (`opacity: 0`) ou sem `poster`.
- **Pin quebrado no mobile:** seção presa fora da tela, altura cortada, scroll travando ou texto sobreposto ao objeto em `375x844`.

---

## 5. Brief de Direção de Asset (Executar ANTES do HTML)

O gargalo de um site narrativo por scroll não é o código — é a direção de arte e a coerência dos assets. Antes de gerar HTML/CSS/JS, defina e valide este brief:

### 5.1 Regras de Câmera, Luz e Enquadramento
- **Objeto isolado:** fundo limpo, transparente ou superfície contínua do domínio (ex.: mesa de madeira, ardósia, papel cru) sem poluição que brigue com o recorte.
- **Mesma câmera em todas as etapas:** trave ângulo, altura da câmera, distância focal e escala relativa do objeto entre a cena 1 e a última cena.
- **Mesma luz em todas as etapas:** defina uma única direção de luz principal e temperatura de cor. A sombra projetada precisa obedecer ao mesmo lado em todas as cenas.
- **Proporção segura:** deixe margem generosa ao redor do objeto (mín. 15–20%) para acomodar tanto desktop `1440x900` quanto recorte vertical `375x844` sem decepar partes essenciais.

### 5.2 Regra de Formato: Imagem vs. Vídeo
| Tipo de etapa | Formato recomendado | Regras técnicas |
| --- | --- | --- |
| **Estado** (grão inteiro, cacau cru, barra final, peça assada) | **Imagem estática** (`WebP` / `AVIF`) | Fundo limpo ou transparente; largura adequada ao viewport; `loading="lazy"` fora da 1ª dobra. |
| **Transição contínua** (coar, encher, derreter, torrar, girar no torno) | **Vídeo curto sem áudio** (`MP4`/`WebM`) | `muted`, `playsinline`, `poster` obrigatório (frame 0 nítido); `preload="metadata"` ou `"none"` fora da cena 1. |
| **Fallback universal** | Frame estático composto (imagem / `poster`) | Mesmo enquadramento do estado da cena; funciona com JS off, rede lenta e `reduced-motion`. |

### 5.3 Orçamento de Peso
- **Cena 1 (acima da dobra):** imagem/poster ≤ 150 KB em WebP/AVIF; prioridade alta (`fetchpriority="high"`).
- **Cenas 2–N (imagens de estado):** ≤ 200 KB cada; `loading="lazy"` e `decoding="async"`.
- **Vídeos curtos de transição:** duração de 2–5 s, sem trilha de áudio, meta ≤ 1,5–2 MB cada, `poster` ≤ 150 KB.

### 5.4 Critérios de Reprovação de Asset (antes de codar)
Reprove e gere/ajuste o asset antes de escrever uma linha de layout se:
- [ ] A direção de luz ou temperatura de cor muda entre etapas consecutivas.
- [ ] O ângulo ou escala do objeto salta de forma que a transição denuncia colagem.
- [ ] A sombra está cortada abruptamente nas bordas do arquivo.
- [ ] O fundo tem artefatos de recorte, halo claro ou textura inconsistente entre cenas.
- [ ] O arquivo parece stock genérico e não mostra a matéria real do domínio.
- [ ] Vídeo de transição não tem `poster` nítido correspondente ao primeiro frame.
- [ ] Não há espaço de respiro no arquivo para posicionar a frase curta sem cobrir o objeto.

---

## 6. Nota de Honestidade da Receita

O mesmo código de scroll com asset ruim produz um site fraco; com asset coerente e direção de luz travada, produz uma peça memorável. Esta receita **não promete "site igual ao vídeo"** — ela entrega o contrato, o brief de asset e a auditoria que impedem o resultado de virar espetáculo vazio.
