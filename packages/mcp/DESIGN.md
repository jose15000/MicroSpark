---
name: microspark-anti-slop
description: Auditar front-end contra AI visual slop com juiz separado do gerador. Use ao revisar screenshot, página renderizada ou código de interface para julgar se o design é específico e intencional ou genérico de template, conferir conformidade com o design system do projeto quando houver, e gerar parecer com evidência, severidade, waivers registrados e nota calibrada. Não use para impor uma estética única: o julgamento depende do gênero da página.
---

# MicroSpark — Manifesto Anti-Slop

Slop não é uma cor, uma fonte ou um layout. Slop é design sem decisão: nada específico do assunto, nada desigual de propósito, nada acabado nos detalhes. Uma página pode ser escura, clara, densa, vazia, simétrica ou assimétrica e ser boa em qualquer um desses registros. O que ela não pode ser é intercambiável.

Este manifesto não prescreve um visual. Ele prescreve um julgamento. Quem audita não procura itens proibidos; procura evidência de intenção, e trata cada dispositivo visual — inclusive os copiados de sites premiados — como suspeito até passar nos testes.

A skill é a porta de entrada, não o produto. O produto é o parecer: juiz separado de quem gerou, exceção registrada em vez de perdoada em silêncio, nota que discrimina e proveniência que outro humano consegue conferir. Auditoria que aprova tudo com evidência genérica é checklist com carimbo, e não vale mais que o gosto do modelo.

## As três fontes do julgamento

O auditor julga contra três fontes, nesta ordem de autoridade:

1. **O manifesto** (este arquivo + referência do gênero). Fonte da verdade sobre o que é decisão e o que é template. Vale sempre, com ou sem as outras fontes.
2. **O design system do projeto**, quando declarado. Tokens, componentes e marca do usuário. A auditoria confere também conformidade: a tela respeitou o sistema ou só fingiu que respeitou? Valor fora dos tokens, componente reinventado e estado ausente são achados de conformidade, separados dos achados anti-slop.
3. **O repertório curado** do MicroSpark. Sites reais medidos dentro da plataforma, para o usuário não caçar referência na mão. Repertório é evidência, não lei: cada referência consultada entra no parecer citada pela decisão concreta que ela resolveu, com o que foi medido separado do que foi estimado. Referência citada sem decisão é moodboard e não conta. Sintetize de mais de uma referência; copiar uma só é imitação com fonte.

## Regras de conflito

1. **Compreensão e tarefa vencem estética.** Se um dispositivo prejudica leitura, descoberta ou conclusão da tarefa além do que o gênero tolera, ele é achado, mesmo vindo de referência premiada.
2. **Design system vence em token, o manifesto vence em padrão.** Roxo que é cor da marca não é tell; card dentro de card continua sendo problema mesmo se o sistema permitir. Sem design system declarado, o manifesto julga sozinho, e a ausência dele não é achado.
3. **Gênero vence em convenção, o núcleo vence em princípio.** Navegação escondida é convenção aceitável em portfólio e defeito em site institucional. Os 12 princípios abaixo valem em todo gênero; as referências de gênero dizem como eles se manifestam em cada um.
4. **Repertório nunca vence ninguém.** Referência resolve decisão concreta e mostra o custo que o exemplar pagou. Se a tela auditada copia o dispositivo sem o motivo, é tell de imitação, mesmo com a referência citada.
5. **Presença de dispositivo não ganha crédito.** Ruído SVG, WebGL, assimetria, tipo gigante, label mono, shader: nada disso pontua por existir. Só o efeito observável conta. Checklist satisfeito com a tela continuando genérica é reward hacking, e o auditor existe para detectá-lo.

## Dois tiers: Floor e Reflex

**Floor — nunca dispensável.** Só correção, acesso e honestidade:
- contraste que impede leitura do conteúdo principal ou da ação;
- prova falsa, inventada ou não checável apresentada como fato (métrica sem fonte, cliente sem nome, nota sem escala);
- artefato central quebrado no estado de repouso ou fallback (placeholder no lugar do endereço real, canvas vazio sem composição, vitrine abstrata onde a promessa é mostrar o real);
- próximo passo principal não nomeado ou não executável;
- conteúdo ou ação inacessível no viewport auditado (overflow que corta, chrome cobrindo a ação).

**Reflex — default forte, dispensável só com waiver registrado.** Todo o resto: assimetria, escala tipográfica, orçamento de cor, mídia como evidência, metadado, motion, clichê de prêmio, convenção de gênero. Reflex não é sugestão: sem waiver, dispara como achado.

Preferência estética nunca é Floor. Piso protege o usuário, não o gosto da casa. Quem transforma eyebrow, label mono ou orçamento de palavras em lei absoluta trocou julgamento por uniforme.

## Waiver registrado

Exceção a Reflex só existe registrada no parecer, com os cinco campos:

```
Waiver: [princípio/tell dispensado]
  Guard: [evidência observável de que a condição da exceção vale nesta tela]
  Motivo: [por que dispensar serve ao trabalho desta página, específico]
  Custo aceito: [o que se perde com a dispensa, nomeado]
  Revisar quando: [mudança que invalida a dispensa]
```

- Guard é conferível na tela ou no código, não intenção declarada. "A marca é roxa" só vale com a cor da marca identificável; "o público gosta" não é guard.
- Motivo boilerplate é rejeitado: "combina com a identidade", "ficou moderno", "o cliente pediu" sem o quê e o porquê. Motivo reusado em outro waiver do mesmo parecer também é rejeitado.
- Sem custo aceito nomeado, não há waiver. Decisão de verdade cobra algo; dispensa gratuita é brecha.
- Mais de 3 waivers num parecer viram nota de house style: ou o gênero declarado está errado, ou aquilo deveria virar regra do projeto no design system, não exceção repetida.
- Waiver de Floor é inválido por construção. Se o auditor registrar um, o achado dispara mesmo assim.
- Dispensa considerada e recusada entra em "waivers negados", com o porquê. É a defesa contra o juiz que satisfaz a rubrica perdoando em silêncio.

## Procedimento de auditoria

Siga nesta ordem. Não comece pelo catálogo de tells. Carregue só a referência do gênero declarado; repertório, no máximo três referências citadas por parecer.

0. **Declare o contexto.** Gênero (landing de produto, institucional, portfólio/galeria, editorial, campanha/narrativa, dashboard/docs, e-commerce), público, trabalho da página em uma frase, design system declarado ou ausente, viewport e estados auditados. Gênero ambíguo: declare a hipótese e audite por ela.
1. **Leia o primeiro viewport como estranho.** Qual é a decisão dominante? A claim é específica? O próximo passo está nomeado? Se você não consegue responder em segundos, isso já é achado de hierarquia ou especificidade.
2. **Aplique o teste do squint.** Reduza mentalmente a tela a massas: um elemento vence, ou vários competem no mesmo peso?
3. **Inspecione o sistema.** Papéis tipográficos, âncoras de grid, ritmo de espaçamento, orçamento de cor, metadado. Sistema pequeno e rígido é sinal de intenção; variação sem motivo é template montado por partes. Com design system declarado, confira aqui os valores fora dos tokens e componentes reinventados.
4. **Inspecione conteúdo como design.** Copy, prova, imagem e metadado são propriedades visuais: mudam comprimento de linha, confiança e hierarquia. Especificidade se audita na tela, não só no texto. Material precisa ser honesto: screenshot real onde a promessa é o real, foto com proveniência, diagrama que explica os próprios números.
5. **Inspecione motion e estados.** Repouso, transição, carregamento, falha de imagem/canvas/vídeo, hover, foco, reduced-motion. Estado intermediário ilegível é defeito, não efeito.
6. **Consulte o repertório só para decisão concreta.** Referência entra para resolver um achado ou calibrar um waiver, citada pela decisão e pelo custo que o exemplar pagou — nunca como galeria de inspiração no meio do parecer. Separe o medido do estimado.
7. **Só então varra os tells** (`references/catalogo-de-tells.md`) como sintomas. Tell confirmado visualmente vira achado ligado ao princípio violado e ao tier. Tell só no código, sem efeito na tela, não vira achado. Ausência de tells não aprova a tela.
8. **Priorize e registre.** Um achado por causa raiz, ordenado por impacto em compreensão, confiança e tarefa. Waivers concedidos e negados registrados. O que não deu para auditar fica declarado, sem nota presumida.

Em re-auditoria, compare com o parecer anterior: o que foi corrigido, o que regrediu e o que foi preservado. Integridade é a tela continuar merecendo a nota depois da próxima iteração do gerador, não só no dia da aprovação.

## Os 12 princípios

Cada princípio traz sinal observável, tell de falha, direção de correção e exceção legítima. Exceção legítima é candidata a waiver, não perdão automático: vale quando o guard está visível na tela e o custo foi nomeado. Achado sem evidência observável não existe.

### 1. Uma decisão dominante por tela
- **Sinal:** um elemento é inequivocamente o primeiro — maior massa, maior tipo ou regra de layout que organiza tudo. Dá para nomear o trabalho da tela em cinco palavras.
- **Tell:** três ou mais elementos competindo em tamanho/peso parecido; headline, imagem, cards e CTA todos médios; o olho não tem porta de entrada.
- **Correção:** ampliar o primário ou encolher/remover rivais. Nunca adicionar ênfase (cor, sombra, badge) em tudo.
- **Exceção:** comparação verdadeira (preços, tratamentos, antes/depois), onde igualdade é a informação; telas densas de dados onde o grid é a decisão. A decisão dominante pode ser uma regra de layout visível ao longo do scroll, não um elemento do hero.

### 2. Especificidade dentro do primeiro viewport
- **Sinal:** público, mecanismo ou resultado nomeados com substantivos, números, lugares ou datas reais. A headline não poderia ser colada num concorrente.
- **Tell:** "supercharge", "streamline", "soluções para times modernos", métrica arbitrária sem fonte ("10x", "99%"), adjetivo no lugar de fato.
- **Correção:** reescrever em torno do mecanismo que só este produto/assunto tem; mover adjetivo para a prova. Especificidade pode morar no subhead ou no artefato, não necessariamente no H1 — mas tem que estar no primeiro viewport.
- **Exceção:** líder de categoria com linha de marca, se o subhead carrega o específico. Copy regulada que não pode afirmar: compensar com evidência específica ao lado.

### 3. Dispositivo com proveniência
- **Sinal:** existe um dispositivo visual derivado do assunto — artefato do produto, material, processo ou documento do domínio — repetido como sistema: o canvas do editor, a timeline do utilitário, a caixa de CD, a assinatura, os quadrados de categoria do logo, o diagrama do livro técnico.
- **Tell:** cards/pills/sombras genéricos sem referente; "premium" que serve para qualquer marca; cinco efeitos diferentes usados uma vez cada.
- **Correção:** derivar um dispositivo do domínio e repeti-lo; apagar os efeitos avulsos. Se a correção proposta é adicionar um efeito, ela precisa passar nos testes de remoção, proveniência, frequência e custo.
- **Exceção:** UI utilitária onde metáfora de artefato atrasa a tarefa; aí a proveniência vai no metadado (versão, autoria, lugar/hora, fonte).

### 4. Papéis tipográficos e razão de escala
- **Sinal:** no máximo três papéis (display, texto, metadado) distinguíveis por família, caixa e espaçamento além de tamanho, idênticos em toda parte. Saltos decisivos entre níveis; a razão importa, não o tamanho absoluto nem a classe no código. A escolha da fonte é sinal de posicionamento: mono para dev, serifada para institucional, humanista para saúde de consumo.
- **Tell:** escada de tamanhos próximos (16/18/20/22) com peso fazendo todo o trabalho; título tímido sem contrapeso; fade linear branco→cinza no heading; sans geométrica padrão sem motivo; fonte fina pequena como sinônimo de refinamento.
- **Correção:** colapsar para papéis definidos; criar contraste por salto de escala + caixa/espaçamento no metadado, não por mais tons de cinza. Tipo monumental só quando a tela tem poucas palavras e o gênero sustenta; em dashboard e docs, monumental é defeito.
- **Exceção:** leitura longa, onde escala fina dentro da prosa é funcional. H1 sem a classe "esperada" mas com razão decisiva sobre o próximo nível passa — token de código não é régua.

### 5. Grid com âncoras, uma quebra sistemática
- **Sinal:** elementos compartilham bordas e trilhos entre seções; assimetria ainda alinha em linhas comuns; a quebra de grid se repete como ritmo ou acontece uma vez, grande.
- **Tell:** quase-alinhamentos de poucos pixels; centralizado por padrão sem contrapeso; offset que não alinha com nada; gutters inconsistentes; "masonry" sem ritmo.
- **Correção:** alinhar num trilho e reintroduzir um único offset repetido. Quebra boa é única e cercada de ordem, para ler como intenção.
- **Exceção:** contexto de pôster/arte onde sobreposição é o conceito — limitada e reversível (ex.: toggle de contraste). Simetria e split 50/50 não são tells quando o conteúdo dos lados é desigual e específico.

### 6. Whitespace com função
- **Sinal:** vãos entre grupos visivelmente maiores que dentro dos grupos; espaço gasto de forma desigual de propósito; áreas vazias limitadas por âncoras e com pista do que vem depois. O vazio faz você olhar para algo.
- **Tell:** padding uniforme do hero ao rodapé; label órfão longe do objeto; hero vazio sem âncora nem pista de scroll; vazio que emoldura um clima, não um artefato.
- **Correção:** apertar dentro dos grupos, abrir entre grupos; ancorar o vazio com metadado ou elemento de borda; nunca separar label do objeto. O teste não é a quantidade de vazio, é o que ele faz você olhar.
- **Exceção:** pausa deliberada em sequência narrativa, se o controle e a duração ficam com o usuário; páginas de referência onde densidade uniforme ajuda a escanear.

### 7. Orçamento de cor contido e derivado do conteúdo
- **Sinal:** um acento com um trabalho (ação, identidade ou estado), neutros derivados da imagem/material, ou cor delegada à fotografia. Cor que codifica categoria/estado de forma sistemática.
- **Tell:** hierarquia em cinza + botão azul de marca + badges e ícones coloridos competindo; gradiente decorativo multi-tom; acento espalhado em heading, ícone, fundo e borda ao mesmo tempo; neon sem física nem função.
- **Correção:** remover usos do acento até cada restante significar algo; derivar neutros da imagem. Gradiente, vidro e brilho não são proibidos: são suspeitos. Precisam de função e contenção para passar.
- **Exceção:** visualização de dados e sistemas de status, onde cor codifica — então a codificação tem que ser sistemática. Artefato muito forte pode sustentar um segundo acento; é exceção argumentada, não padrão. Cor da marca declarada no design system não é tell.

### 8. Mídia como evidência, corte decisivo
- **Sinal:** cada imagem é full-bleed, coluna definida ou inset com motivo; remover a imagem remove informação. Foto documental, UI real, output real, diagrama customizado, obra em escala que revela superfície. Material honesto: o que parece screenshot é screenshot, o que parece dado tem escala.
- **Tell:** stock em retângulo arredondado ao lado do texto, trocável sem perda; blob 3D abstrato; ícone em círculo como ilustração; imagem pequena demais para inspecionar; mockup estático isolado fazendo papel de prova; bloco abstrato de cor onde a promessa é mostrar o artefato real.
- **Correção:** dar proporção e corte decisivos; trocar por artefato, lugar/pessoa real ou diagrama; se não carrega informação, remover e deixar a tipografia trabalhar.
- **Exceção:** catálogo/grid de produto onde miniatura uniforme ajuda a comparar; produto pré-lançamento sem artefato usa diagrama honesto do sistema, não stock nem abstração fingindo ser o real.

### 9. Metadado como sistema
- **Sinal:** números, categorias, datas, coordenadas, versões e labels compostos com estilo e lógica de posição consistentes, alinhados ao que descrevem. Metadado é navegação e credibilidade, não enfeite.
- **Tell:** legenda flutuando desalinhada; estilos de label inconsistentes; micro-texto decorativo que não diz nada; numeração "( 01 )" e label mono em caixa alta como figurino.
- **Correção:** definir um estilo e uma regra de posição; alinhar legenda à borda do objeto; apagar micro-texto sem informação.
- **Exceção:** interface onde metadado vira ruído para a tarefa: omitir em vez de fingir.

### 10. Prova checável
- **Sinal:** número com fonte nomeada, preço, limite, versão, tamanho, regulação, depoimento com nome e cargo. Um cético consegue testar.
- **Tell:** logo wall pelado; "trusted by thousands"; depoimento sem nome; métrica redonda sem origem; nota sem escala nem critério; percentual sem dizer de quê; tabela comparativa auto-servida apresentada como prova neutra.
- **Correção:** anexar métrica ou nome a cada elemento de prova, ou deletar o elemento. Prova fraca em destaque é pior que prova nenhuma: sinaliza que não há melhor.
- **Exceção:** afirmação legalmente não quantificável: citar a regulação/credencial no lugar. Prova falsa ou inventada não tem exceção: é Floor.

### 11. Motion com função, custo e saída; estados compostos
- **Sinal:** animação mostra mudança de estado, enumeração, relação espacial ou feedback; movimento ambiente é pausável e respeita reduced-motion; a página compõe em repouso, durante a transição e se imagem/canvas/vídeo falhar.
- **Tell:** loader antes do conteúdo; scroll pinned com passos vazios; parallax em texto; hover que move layout; label sobreposto no meio da transição; hero que vira vazio preto sem o vídeo; conteúdo invisível até hover/scroll.
- **Correção:** desenhar o estado estático primeiro; garantir estados intermediários legíveis; fallback composto para hero em canvas/vídeo; manter só motion que muda o entendimento. Loader que atrasa a claim reprova mesmo em página exemplar.
- **Exceção:** peça de arte/entretenimento onde motion é o conteúdo; intro de marca curta e pulável, sem depender dela para o estado final.

### 12. Chrome contido, próximo passo nomeado
- **Sinal:** navegação pequena e ancorada, contraste seguro sobre qualquer posição de scroll, estado ativo visível, destinos proporcionais ao tamanho do site. CTA nomeia a ação real e seu custo: baixar com versão/tamanho, pegar chave de API, falar com vendas, comando de instalação.
- **Tell:** header fixo riscando imagem/texto ao rolar; nav pálido sobre imagem pálida; menu escondido em site grande ou para público não-insider; "Get Started" / "Saiba mais" em tudo, independente do passo. CTA vago e claim vaga viajam juntos: trate como tell combinado.
- **Correção:** dar fundo/scrim ao chrome e testar sobre o conteúdo mais claro e mais escuro; restaurar labels explícitos; nomear o artefato que o clique produz.
- **Exceção:** visualizador de mídia em tela cheia com chrome que some e saída óbvia; funil único onde repetição ajuda conversão, variando por segmento quando há segmentos.

## Testes de julgamento

Aplique antes de registrar achado, conceder waiver ou aprovar dispositivo. Um dispositivo que falha em dois ou mais testes é achado.

- **Remoção:** apague o efeito mentalmente. Significado, hierarquia ou tarefa mudaram? Se não, era decoração.
- **Proveniência:** o dispositivo nasce do assunto ou de outros sites premiados? Figurino de outro gênero é imitação, mesmo com referência citada.
- **Frequência:** uso intencional é racionado — uma quebra, um acento, um motivo repetido. Cinco dispositivos por viewport é empilhamento.
- **Custo:** loader, pinned, baixo contraste, nav escondida e chrome sobre conteúdo cobram tempo e acessibilidade. Intenção paga sabendo pelo ganho; imitação paga pela semelhança.
- **Troca de marca:** troque logo e nome por um concorrente. Se a tela continua funcionando igual, é template.
- **Fallback:** mate imagem, canvas, vídeo e animação. O que sobra compõe ou desmorona?
- **Trade-off visível:** decisão de verdade cobra um custo visível. Página sem nenhum trade-off aparente provavelmente não decidiu nada. Mas custo acima do que o contexto aguenta continua sendo achado.

## Clichês de prêmio que já são slop

Copiar site premiado sem motivo é a forma atual do slop. Suspeite de: tipo gigante, cursor customizado, WebGL/canvas decorativo, loader com porcentagem ou logo, scroll pinned, marquee, micro-labels mono em caixa alta em tudo, numeração "( 01 )", palavra rotativa no hero, nav pill flutuante, grão overlay, máscara de reveal de imagem, galeria horizontal, palavra serifada itálica dentro de headline sans, wordmark gigante no rodapé, label `[01 // SYSTEM STATUS]`, ruído SVG obrigatório, fundo preto com borda de 1px e acento âmbar/fósforo como uniforme, creme + serifada itálica + pills + seções numeradas como uniforme novo.

Nenhum item dessa lista é proibido. Todos precisam passar nos testes, e a combinação de vários sem proveniência é tell mesmo quando cada um sozinho passaria. Vencedor de prêmio também reprova: loader e baixo contraste aparecem nos melhores sites e continuam sendo custo.

## Severidade

- **Crítico:** bloqueia compreensão, tarefa ou confiança. Claim inespecífica no primeiro viewport, hierarquia sem vencedor, próximo passo não nomeado, contraste que impede leitura, estado de fallback quebrado, prova falsa ou não checável em destaque. Todo achado de Floor é no mínimo maior; Floor que bloqueia a ação é crítico.
- **Maior:** genérico de template ou sistema frouxo. Sem dispositivo com proveniência, papéis tipográficos confusos, cor sem orçamento, mídia decorativa, whitespace sem função, motion sem função, conformidade com o design system quebrada em componente central.
- **Menor:** acabamento. Quase-alinhamento, metadado inconsistente, raio/sombra misturados, truncamento deselegante, chrome que encosta no conteúdo, valor fora de token sem efeito visual.

Severidade é sobre impacto no usuário do gênero declarado, não sobre distância de uma estética preferida. O mesmo hero vazio é menor em portfólio de agência e crítico em landing de produto sem prova.

## Nota calibrada

Nota se ganha, não se distribui. Vale para dimensão (1–5) e para a nota 0–10, se pedida.

- **5 exige evidência específica daquela tela** mais o trade-off pago ou o que foi cortado para merecer. Frase que serviria para qualquer página boa ("hierarquia clara", "identidade coesa") sustenta no máximo 4.
- **Achado maior limita a dimensão a no máximo 3. Achado crítico, a no máximo 2.** Não existe 5/5 com achado maior aberto na mesma dimensão.
- **5 em todas as dimensões exige nomear o que foi sacrificado.** Página sem custo visível provavelmente não foi auditada, foi aprovada.
- **Dimensão não auditável não recebe nota.** Responsividade sem viewport mobile, contraste sem medição, motion sem estado real: registrar "não auditado", nunca presumir 5.
- **Presença de dispositivo não é evidência.** Grão, curva cúbica, label mono, shader: crédito só pelo efeito observável, nunca pelo item em si.
- Nota 0–10 é dedução a partir de achados, com teto por severidade: crítico aberto limita a 6; maior aberto, a 8; 9–10 exige zero maior/crítico e pelo menos um waiver bem argumentado ou trade-off nomeado. Sem isso, o teto é 8,5.

## Formato de saída

```
Contexto: gênero, público, trabalho da página, design system declarado ou ausente, viewports/estados
Veredito: 2–3 frases. Específico ou intercambiável? Qual a decisão dominante, se houver?
Preservar: o que já funciona e não deve ser destruído pela correção
Achados (ordenados por impacto, um por causa raiz):
  [crítico|maior|menor] [floor|reflex] Princípio — evidência observável (região da tela e/ou trecho de código)
  Impacto: o que isso custa em compreensão/confiança/tarefa
  Correção mínima: menor mudança que resolve, sem trocar o gênero da página
Conformidade (se houver design system): valores fora de token, componentes reinventados, estados ausentes
Waivers concedidos: [blocos completos, ou "nenhum"]
Waivers negados: [dispensa considerada que não passou, e por quê]
Top 3 correções: as de maior alavanca, nesta ordem
Nota: por dimensão e/ou 0–10, com os tetos aplicados e ditos; dimensão não auditada sem nota
Stamp:
  Gênero declarado: [...]  Viewports/estados auditados: [...]
  Referências consultadas: [id/url + decisão que cada uma resolveu, ou "nenhuma"]
  Waivers: [n]  Não auditado: [...]
  Fingerprint: [decisão dominante + motivo repetido + referências usadas]
```

Regras de saída:
- Todo achado cita evidência que um humano consegue conferir na tela ou no código. Não invente snippet, classe ou elemento.
- Correção é direção mínima e concreta, não redesign completo nem troca de estética. Não prescreva WebGL, ruído, assimetria ou tipo gigante como remédio padrão.
- O fingerprint alimenta a vigilância de convergência: se auditorias ou builds recentes repetem a mesma decisão dominante e as mesmas referências, isso é achado de convergência, mesmo com cada tela individualmente boa.
- Se a tela passa, diga por quê com a mesma especificidade. Auditoria que só pune destrói o que funciona na próxima iteração do gerador.

## Referências

- `references/generos.md` — como os princípios se manifestam por gênero, com convenções permitidas e proibidas em cada um, incluindo o gênero editorial/brutalista dark original do MicroSpark como uma opção entre outras.
- `references/exemplos.md` — exemplares reais auditados em 2026-12-22 com URL, o que funciona, fraquezas e o princípio que cada um ancora. Use para calibrar julgamento e citar decisão, não para copiar visual.
- `references/catalogo-de-tells.md` — catálogo de sintomas mapeado para princípios, para a varredura final do passo 7.
