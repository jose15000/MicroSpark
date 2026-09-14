# MicroSpark Design References & Aesthetic Benchmarks

Este documento reúne análises visuais de referências de design do mundo real para guiar a direção de arte e o desenvolvimento das interfaces do MicroSpark, prevenindo vícios e clichês de IA (AI Visual Slop).

---

## Haoqi Design (Portfolio)
- **URL**: https://haoqi.design/
- **Data da Análise**: 2026-09-14

### 1. Arquétipo Visual & Atmosfera
- **Estilo Dominante**: *Playful Spatial Neomorphism / Physical Caustic 3D & Technical Grid*.
- **Sensação & Vibe**: Etéreo, ensolarado e tátil. Transmite maestria técnica em WebGL/shaders sem parecer frio ou robótico. A iluminação de cáusticas solares cria uma sensação de luz natural passando por água ou vidro sobre uma superfície física.
- **Como evita clichês de IA**:
  - Rejeita o escuro genérico `#09090b` e o gradiente roxo/índigo.
  - Elimina qualquer enquadramento em cartões ou containers fechados (*zero boxitis*).
  - Em vez de badges em pílula ou estatísticas falsas, a autoridade técnica é demonstrada através de física de luz real (refração, dispersão cromática e cáusticas volumétricas).

### 2. Paleta de Cores & Superfícies
- **Fundo / Background**: Azul-céu suave e arejado (`#c3daf0` / tom periwinkle translúcido) iluminado por faixas diagonais de luz dourada/creme quente (`#fff7e6`).
- **Superfícies & Materiais**: Vidro orgânico inflado com dispersão cáustica interna, refração de índice realista (IOR de vidro/água) e brilhos especulares prismáticos.
- **Bordas & Linhas Divisórias**: Grid técnico ultra-sutil marcado por coordenadas pontilhadas e pequenas cruzes arquitetônicas (`+`) de alinhamento em cinza-azulado com baixa opacidade.
- **Cores de Destaque / Accent**: Azul cobalto elétrico saturado (`#3b82f6` / `#2563eb`) aplicado no cursor customizado em 3D e nos pontos de interação.

### 3. Tipografia & Hierarquia
- **Escala & Natureza**: Monumental e centralizada como objeto espacial, não como texto plano HTML.
- **Estilo**: Lettering cursivo 3D contínuo tipo tubo de vidro (*fluid glass calligraphy*), onde a própria palavra *"hello"* atua como o herói visual e ponto focal da página.
- **Micro-tipografia & Ícones**: Ícone de globo wireframe isométrico minimalista no canto inferior direito para navegação contextual.

### 4. Disposição dos Elementos na Imagem (Spatial Composition)
- **Estrutura do Hero**: Stage imersivo full-bleed sem barras de navegação tradicionais poluindo o topo.
- **Grid de Alinhamento**: Sistema de coordenadas cartesiano suave com marcações em cruz (`+`) que conferem precisão técnica de software industrial sem peso visual.
- **Uso do Espaço Negativo**: Cerca de 70% da tela é puro respiro e luz, permitindo que a peça central respire com enorme confiança espacial.
- **Indicadores de Interação**: Slider/scrollbar minimalista vertical fino na extremidade direita e cursor tridimensional personalizado.

### 5. Diretrizes de Aplicação para o MicroSpark
- **O que adotar imediatamente**:
  1. *Iluminação Física*: Incorporar sombras e cáusticas orgânicas suaves ou shaders WebGL para quebrar a frieza de layouts vetoriais planos.
  2. *Grid Técnico com Cruzes (`+`)*: Usar marcadores de precisão discretos em junções de colunas para evocar estética de estúdio técnico (estilo Zed/Linear/Swiss).
  3. *Espaço Negativo Generoso*: Dar permissão para seções principais terem 60%+ de área de respiro livre, centralizando a atenção em artefatos interativos de alto impacto.
- **O que evitar**:
  - Tentar imitar 3D pesado sem performance adequada em dispositivos modestos (sempre ter fallback estático de alta fidelidade).
  - Poluir o fundo com círculos de blur estáticos; a qualidade do efeito vem da coerência da fonte de luz física.
