# Changelog

Todas as mudanças relevantes em **Foxwing Alliance** são registradas aqui seguindo [SemVer](https://semver.org/).

## [0.32.0-alpha] - 2027-01-01
### Adicionado e Polido
- **Rótulos de chefes mais baixos e legíveis (`src/render/fxLayer.ts`, `src/render/entityLayer.ts`):** `BOSS_LABEL_Y_OFFSET` afastado abaixo das silhuetas e arcos de HP ampliados (Caranguejo `148`, Soberano `186`, Leviatã/Colosso `196`, Dirigível `208`, etc.), fonte ampliada (`13.5px`, contorno `3.4`) e arco de HP do Caranguejo ajustado para `118`/`152` fora das patas.
- **Mais anéis conquistáveis em zonas avançadas (`src/core/poiSystem.ts`, `src/render/structureLayer.ts`, `src/core/simulation.ts`, `src/gm/gmPanel.ts`):**
  - Contagem base expandida para `[4, 10, 16, 24, 32]` (88 POIs no Mundo I) com bônus adicional em mundos avançados (`+2` por nível nos Anéis 2–5, até `+6`), distribuição em faixas radiais e separação mínima de `1800px`.
  - Pool de estruturas de posto avançado ampliado (`8 -> 12`), aliados teletransportados junto ao jogador ao saltar para Bases Avançadas e atalho GM `Liberar 3 POIs` liberando 1 setor nos Anéis 1, 2 e 3.
- **Painel de Teleporte dedicado (`src/ui/teleportModal.ts`, `src/ui/teleportStyles.css`, `src/ui/baseHubModal.ts`, `src/ui/worldModal.ts`, `src/main.ts`):**
  - Novo modal acessível direto pelo HUD, Base Segura e Postos Aliados com filtros por Anel (1–5), coordenadas, distância, serviços, bloqueio durante missão de mineração e dica do anel não conquistado mais próximo quando vazio.
- **Grid alinhado na HUD superior esquerda e i18n limpo (`src/ui/hud.ts`, `src/ui/hudBannerHelper.ts`, `src/ui/teleportStyles.css`, `src/ui/worldStyles.css`, `src/i18n/dock-*.json`, `src/i18n/world-*.json`):**
  - Largura única (`248px` desktop, adaptativo mobile) com grade 2x2 alinhada (`Base/Mochila` | `Dossiê`, `Teleporte` | `Base (3s) / Na Base`) e faixa de equipamentos (`Kit Solda` | `Munição`) nas mesmas colunas; banner/toast mobile reposicionado para `168px` e emojis legados removidos das chaves de dock e mundo.

## [0.31.0-alpha] - 2027-01-01
### Polido e Corrigido
- **Nuvens ancoradas ao mundo com brisa independente (`src/render/cloudLayer.ts`):** removida a paralaxe `0.78x` que arrastava as nuvens na direção de curva do piloto; agora elas derivam em direção constante independente do rumo da aeronave, com sombra travada em `(+68, +80)` e opacidade suavizada.
- **Limpeza visual do cenário (`src/render/terrainAssets.ts`, `src/render/ambientGroundLayer.ts`, `src/render/terrainPropBaker.ts`):** removidas barcaças/navios das águas e rochas/pedregulhos espalhados que poluíam a leitura em combate.
- **Sombras realistas sob nuvens (`src/render/cloudLayer.ts`, `src/render/pixiRenderer.ts`, `src/render/entityLayer.ts`, `src/render/encounterLayer.ts`, `src/render/newBossLayer.ts`, `src/render/hiveBossLayer.ts`, `src/render/airshipBossLayer.ts`, `src/render/miningLayer.ts`):** `clouds.shadowContainer` agora fica abaixo das entidades terrestres e `getSunlitShadowFactor` reduz suavemente a sombra das aeronaves/chefes dentro de nuvens e sombras de nuvens.
- **Escala de chefes e mega chefes (+35%) e zoom mais aberto (-15%):**
  - Todos os 11 chefes e mega chefes tiveram `radius`, `drawSize`, hitboxes, segmentos da centopeia, armas/mísseis, sombras e arcos de HP ampliados em `1.35x` (`src/data/enemies.ts`, `src/core/enemyHelpers.ts`, `src/core/bossAirshipSystem.ts`, `src/render/fxLayer.ts`, `src/render/enemyVisuals.ts`, `src/render/bossAnimFx.ts`, `src/render/starfishVisuals.ts`, camadas de renderização).
  - Zoom padrão afastado em ~15%: desktop `0.60 -> 0.51`, mobile `0.48 -> 0.41` (`src/render/pixiRenderer.ts`, `src/data/balance.ts`, `src/render/terrainLayer.ts`).
- **Inimigos terrestres estritamente em terra firme (`src/core/landPlacement.ts`, `src/core/bossColossusSystem.ts`, `src/core/poiSystem.ts`, `src/core/simulation.ts`, `src/core/enemySystems.ts`):**
  - Criados `isDryLand`, `findDryLandSpawn` e `snapPointToDryLand` garantindo que `aa_turret` e `colossus` nunca nasçam nem entrem na água (substituindo por unidade aérea quando não houver terra firme próxima e guiando o Colosso para desviar de litorais).

## [0.30.1-alpha] - 2027-01-01
### Polido e Corrigido
- **Remoção total das linhas de grade nos chunks (`src/render/terrainLayer.ts`):** Pass 2 agora preenche também o halo de 1px (`-1..n`) antes do upscale bilinear (evitando mistura com borda transparente escura), usa coordenadas contínuas de mundo nas ondas do oceano e `clamp-to-edge` na textura.
- **Transição suave entre biomas (`src/core/worldGen.ts`):** cross-fade de umidade entre `bronze`, `emerald` e `cobalt`, eliminando cortes secos.
- **Orientação e escala dos props (`src/render/terrainPropBaker.ts`):** pinheiros, mesas, casas, ruínas e estruturas agora permanecem eretos com inclinação sutil (`±0.16 rad`), grade mais calma (`3x3`) e silhuetas maiores (`40–60px`).

## [0.30.0-alpha] - 2027-01-01
### Adicionado e Melhorado
- **Reforma visual completa do cenário e mapa aberto (`public/assets/terrain/`, `src/core/worldGen.ts`, `src/render/terrainAssets.ts`, `src/render/terrainPropBaker.ts`, `src/render/terrainLayer.ts`):**
  - 3 folhas de arte pintadas processadas e empacotadas em `public/assets/terrain/`: `surface_sheet.png` (4 texturas seamless de superfície), `props_sheet.png` (12 props dieselpunk recortados sem margem magenta) e `clouds_sheet.png` (4 cúmulos iluminados).
  - Relevo arquitetural por bioma em `worldGen.ts` (platôs em degraus no Bronze, cristas vulcânicas nas Cinzas, fiordes recortados no Cobalto e picos destacados).
  - Bake dos chunks `256x256` em cache LRU com iluminação direcional real (hillshade noroeste), recifes turquesa, espuma costeira orgânica, granulação pintada por superfície e carimbo determinístico de florestas, fazendas, moinhos, mesas, refinarias, fábricas, ruínas, faróis, fundições e crateras de magma (custo quase zero por frame).
- **Vida ambiente no solo e oceano (`src/render/ambientGroundLayer.ts`):**
  - 8 barcaças dieselpunk de carga navegando em águas profundas com esteiras em V e fumaça leve, reflexos de sol no mar, feixes giratórios de faróis costeiros, fumaça lenta de fábricas/fundições e pulso de magma em crateras vulcânicas.
- **Nuvens pintadas em dois planos e separação Chão vs Ar (`src/render/cloudLayer.ts`, `src/render/pixiRenderer.ts`, `src/render/wingTrailHelper.ts`, `src/render/enemyVisuals.ts`, `src/render/entityLayer.ts`, `src/render/encounterLayer.ts`, `src/render/newBossLayer.ts`, `src/render/hiveBossLayer.ts`, `src/render/airshipBossLayer.ts`, `src/render/miningLayer.ts`, `src/ui/minimap.ts`):**
  - Nuvens pintadas com paralaxe `0.78x` passando sobre solo/AA e abaixo das aeronaves, acompanhadas de sombras das nuvens no terreno (`0.92x`).
  - Véu atmosférico de altitude (`altitudeHazeG`) separando plano terrestre e plano aéreo conforme hora do dia e clima.
  - Sombras aéreas deslocadas para longe (`+82..+116, +96..+134`) e menores, tom frio recuado nas torres AA e Colosso, rastros de condensação nas pontas das asas em curvas/turbo, ondas de espuma animadas nas plataformas marítimas, colimador/ícone de bomba em alvos terrestres, linha tracejada vertical de queda nas bombas, anel de ruptura de nuvens no flak ascendente e marcadores quadrados de bunker no minimapa.

## [0.29.1-alpha] - 2027-01-01
### Corrigido
- **Traços radiais indesejados nos arcos de HP no PixiJS v8 (`src/render/arcBars.ts`, `src/render/veilLayer.ts`, `src/render/encounterLayer.ts`, `src/render/skillVisuals.ts`, `src/render/structureLayer.ts`):**
  - Exportado helper compartilhado `drawAllyArcHp` com `moveTo` antes de cada `arc(...)` e extremidades arredondadas (`cap: 'round'`), eliminando as linhas pretas que irradiavam do centro `(0,0)` até os arcos dos pilotos aliados no Véu e nos encontros de mundo aberto.
  - Adicionado `moveTo` e `cap: 'round'` preventivamente nos arcos do escudo frontal (`bulwarkTimer`) e do portal de retorno (`recall`).

## [0.29.0-alpha] - 2027-01-01
### Melhorado e Corrigido
- **Leitura imediata de projéteis aliados vs inimigos (`src/core/simTypes.ts`, `src/core/simulation.ts`, `src/core/pilotAiCombat.ts`, `src/core/encounterSystem.ts`, `src/core/veilCombat.ts`, `src/render/projectileVisuals.ts`, `src/render/entityLayer.ts`):**
  - Adicionado flag `allyShot` em `PooledProjectile` (resetado no pool) corrigindo também os aliados do **Boss Global**, que antes disparavam orbes vermelhos.
  - Novo renderizador de 3 camadas: **Aliados NPC** em menta-ciano translúcido suave; **Inimigos** em vermelho-carmesim com borda escura de alto contraste e núcleo claro (incluindo armas laterais de ases Nv. 3+); **Jogador** em dourado/âmbar e ciano elétrico.
- **Climas mais calmos, limpos e transições naturais (`src/data/weather.ts`, `src/core/weatherSystem.ts`, `src/render/weatherLayer.ts`):**
  - Ciclo dia/noite desacelerado (`60s → 85s`), durações de clima maiores (`clear`: 125–170s, `rain`: 95–130s), predominância forte de **Sol e Chuva** sem tempestades consecutivas e neblina/chuva mais sutis para não atrapalhar a visibilidade.
  - Transição atmosférica suave (~5s com fade dos raios de sol via `clearIntensity`); barris radioativos, raios e feixes solares **não somem mais abruptamente** na troca de clima — eles terminam e desaparecem com fade-out natural ou ao sair da tela.
- **HUD e modais do Véu sem sobreposição (`src/ui/hud.ts`, `src/ui/veilHud.ts`, `src/ui/veilModal.ts`, `src/ui/veilStyles.css`):**
  - Elementos do mundo aberto (`Mochila`, `Base (3s)`, `Dossiê`, kits, zona e clima) são ocultados durante Campeonatos e Boss Global.
  - `.fw-veil-hud` reposicionado no mobile retrato para o topo central livre (abaixo do card do piloto/minimapa) e ajustado em paisagem — **zero sobreposição** com os botões de controle inferiores. Modais do Véu elevados para `z-index: 40` e símbolos/emojis substituídos por texto limpo (`#1`, `[Último Golpe!]`).
- **Prévia visual dos módulos na Oficina (`src/ui/moduleThumb.ts`, `src/ui/baseHubModal.ts`, `src/ui/hangarModal.ts`, `src/ui/dockStyles.css`, `src/main.ts`):**
  - Criado helper compartilhado exibindo a miniatura real (sprite do atlas, hélice de latão, mina naval ou ícone Ultimate) em todos os 8 slots da lista de upgrades da **Oficina**.
- **Nome dos pilotos aliados e inimigos junto às barras de HP (`src/render/pilotLabelHelper.ts`, `src/render/encounterLayer.ts`, `src/render/veilLayer.ts`):**
  - Nomes exibidos abaixo do arco de HP com cache de texto PixiJS (sem re-rasterizar por frame), mais arcos de HP verde-menta distintos para aliados no Véu.

## [0.28.1-alpha] - 2026-12-30
### Simplificado e Unificado
- **Remoção total da aba/interface separada de Metas (`src/ui/metaMissionsModal.ts` removido):**
  - Agora **não existe mais aba ou painel separado de `Metas de Caça`**. O **Arquivo da Aliança** abre direto no livro aberto com cabeçalho limpo (`Arquivo da Aliança`, `Resgatar Tudo` e `Fechar`).
  - **Desbloqueio conjunto (`src/core/dossierSystem.ts`, `src/core/simulation.ts`, `src/gm/gmPanel.ts`):** descobrir ou abater uma ameaça libera **simultaneamente** a ficha do Dossiê e sua **Meta de Caça progressiva** (`10 → 100 → 1.000...`). Entradas ainda não descobertas exibem **`Meta de Caça · Bloqueada`** e não geram `!` no HUD.
  - **Recompensa dupla na mesma página (`src/ui/dossierPages.ts`, `src/ui/dossierModal.ts`, `src/ui/dossierBookPages.css`, `src/ui/dossierStyles.css`, `src/ui/dossierPlateStyles.css`):** cada ficha traz a **`Recompensa de Descoberta`** (`Resgatar`) e, logo abaixo para inimigos elegíveis, o bloco completo de **`Meta de Caça`** com barra de progresso, recompensas em Rebites/XP/itens e botão **`Resgatar Meta`**, além do contador compacto `#01 · abates/alvo` direto no índice do arquivo.

## [0.28.0-alpha] - 2026-12-30
### Adicionado e Redesenhado
- **Arquivo da Aliança — Livro Aberto Ultra-Secreto (`src/ui/dossierVisuals.ts`, `src/ui/dossierPages.ts`, `src/ui/dossierModal.ts`, `src/ui/dossierStyles.css`, `src/ui/dossierPlateStyles.css`, `src/ui/dossierBookPages.css`, `src/i18n/dossier-*.json`):**
  - Substituída a grade escura simples por um **livro dieselpunk aberto** em capa de couro rebitado com **páginas de pergaminho envelhecido**, lombada central metálica com 3 argolas de latão e carimbos angulados (`ULTRA SECRETO`, `CATALOGADO`, `ARQUIVADO`).
  - **Destaque total para cada objeto/ameaça:** placa de reconhecimento ampliada (`214×214` desktop / `162×162` mobile) com retículo aeronáutico SVG, pinos de latão, **5 molduras de prestígio** (brilho/filigrana SVG nas Classes III–V) e carimbo vermelho central sobre a silhueta quando desconhecido.
  - Navegação fluida com **índice compacto do arquivo**, botões **`Anterior` / `Próxima`** e atalhos de teclado (`ArrowLeft` / `ArrowRight` / `Escape`).
- **Unificação de `Dossiê` + `Metas de Caça` em 1 único modal e 1 único botão no HUD (`src/ui/metaMissionsModal.ts`, `src/ui/metaStyles.css`, `src/ui/hud.ts`, `src/ui/hudBannerHelper.ts`, `src/main.ts`, `src/i18n/meta-*.json`):**
  - Removido o botão duplicado **`Metas`** do HUD superior esquerdo; o botão único **`Dossiê`** exibe `!` pulsante quando há recompensa pronta **em qualquer uma das abas**.
  - Abas-marcador em latão no topo do livro alternam entre **`Dossiê`** e **`Metas de Caça`**, com `!` individual por aba, miniaturas de inimigos em cada contrato (com salto rápido `Ver Ficha`) e barra inline de **`Meta de Caça`** direto na página do inimigo no Dossiê.
  - Ícone de engrenagem no HUD trocado por SVG minimalista para manter **zero emojis** estrito em todos os arquivos editados.

## [0.27.0-alpha] - 2026-12-30
### Adicionado e Melhorado
- **IA de Pilotos Avançada — Anti-Agrupamento (Boids), Personalidades Ocultas e 5 Níveis (`src/data/pilotAiProfiles.ts`, `src/core/pilotAiBrain.ts`, `src/core/pilotAiCombat.ts`):**
  - **Fim dos aviões acavalados (Boids Separation):** todo piloto ativo mantém bolha de separação (`138px`, empurrão quadrático + reforço de pânico abaixo de `84px` + desvios tangenciais determinísticos) e ocupa **setores angulares únicos por ângulo áureo**, raios e direções CW/CCW próprios — especialmente visível com 15 pilotos enfrentando o **Boss Global**.
  - **6 personalidades ocultas fiéis à lore dos 16 pilotos:** `kamikaze` (Kira, Ragnar, Tauron — mergulhos agressivos e fúria com HP baixo), `aggressor` (Fenrik, Valkor, Zephira), `flanker` (Lyra, Sable, Pip — inversões e zigue-zague), `sniper` (Aquila, Nivalis — perímetro longo e tiros preditivos), `defensive` (Boreas, Aurelia, Valerius — desvio forte e proteção) e `tactician` (Vespera, Orin — troca de setor se cercado). Rebeldes recebem estilos distribuídos deterministicamente.
  - **5 níveis de habilidade de IA (`1–5`):** escalam antecipação de mira (`leadFactor 0.20 → 0.98`), percepção de desvio de projéteis (`110 → 285px`), **Dash tático evasivo/ofensivo** (Nv. 3+), velocidade, giro, rajadas, HP e **uso de armas laterais infinitas** (Tesla, Lança-Chamas, Micro-Mísseis e Canhões de Asa a partir do Nv. 3).
  - **Aliados inteligentes e zero fogo amigo no Véu:** asas aliadas quebram formação para flanquear ameaças próximas e depois retornam sem sobrepor; trava `p.targetId < 200` em `src/core/combatSystems.ts` impede que tiros de pilotos NPC do Boss Global machuquem o jogador ou dupliquem colisão.
  - Halo interno dourado/âmbar em pilotos **Ás/Lenda (Nv. 4–5)** e anel ciano durante Dash em `src/render/encounterLayer.ts` e `src/render/veilLayer.ts`, além de bônus `+1 Nível de IA` ao recrutar aliados `Confiável`/`Laço de Asa`.
  - Botão QA `+ Esquadrão Ás (Nv.5)` adicionado em `src/gm/gmPanel.ts` (removido no build de produção).

## [0.26.0-alpha] - 2026-12-30
### Adicionado e Ajustado
- **Canhão Tesla movido para Armas Laterais (`src/data/modules.ts`, `src/core/combatSystems.ts`, `src/render/spriteBaker.ts`, `src/core/encounterTypes.ts`, `src/core/encounterSystem.ts`, `src/ui/menuStyles.css`):**
  - `Canhão Tesla` (`tesla`) transferido do slot **Frontal** para o slot **Lateral** com **munição infinita** e disparo duplo de raios em cadeia a partir das asas.
  - Adicionada migração automática de saves (`migrateAircraftBuild`) preservando nível/raridade/durabilidade de `front:tesla` ao mover para `side:tesla`.
  - Grade de módulos no Hangar agora possui rolagem limitada (`max-height: 248px`) para comportar 5 armas laterais sem estourar o modal.
- **Trava de Nível no Véu (`src/core/veilTypes.ts`, `src/core/veilSystem.ts`):**
  - Jogadores com **nível <= 5** agora têm **0%** de chance natural de receber convites de Campeonato ou Boss Global no Véu (`VEIL_MIN_PILOT_LEVEL = 6`; botões manuais do Painel GM seguem ativos para QA).
- **Dossiê de Ameaças Automático — Zero Emojis (`src/data/dossierData.ts`, `src/core/dossierSystem.ts`, `src/ui/dossierModal.ts`, `src/ui/dossierStyles.css`, `src/i18n/dossier-*.json`, `tools/extract_dossier.py`, `public/assets/dossier/*.png`):**
  - Novo arquivo tático automático alimentado diretamente por `ENEMY_ARCHETYPES` (inimigos normais, chefes, mega chefes e munições destrutíveis), `Batedor Rebelde`, pilotos **rivais** de `HEROES` e todos os perigos ambientais/táticos (barris/cristais/minas radioativas, raios, feixes solares, Tempestade Ácida do Véu, morteiros, nuvens tóxicas e resina de mel), com fallback automático para futuros inimigos/climas.
  - Artes exclusivas geradas e extraídas em `public/assets/dossier/` (`dossier_emblem.png` + 6 placas de perigos ambientais/combate).
  - Cartões começam **desconhecidos** (silhueta escura + `???`); o primeiro encontro por proximidade (mundo aberto ou Véu) desbloqueia descrição, **Dica de Sobrevivência** e recompensa resgatável com emblema `!` pulsante no botão **Dossiê**.
  - **5 classes de molduras de prestígio** (Classe I Bronze-Esmeralda até Classe V Mítico Carmesim-Ouro com ornamentos SVG e brilho animado nas Classes IV e V).
  - Removido também o emoji de cadeado residual em `src/ui/hudBannerHelper.ts` (zero emojis em todo o sistema do Dossiê).
  - Botão QA `Dossiê: +7 Amostra` adicionado em `src/gm/gmPanel.ts` (removido no build de produção).

## [0.25.1-alpha] - 2026-12-30
### Melhorado e Corrigido
- **Alcance, Física e Mira do Lança-Chamas (`src/core/combatSystems.ts`, `src/core/ultimateSystems.ts`, `src/render/entityLayer.ts`):**
  - Confirmado que o **Lança-Chamas** já ocupa o slot de **Armas Laterais** (`MODULES.side`) com **munição infinita** (apenas a arma frontal consome munição).
  - Corrigida a causa do alcance curto: os jatos agora **herdam a velocidade da aeronave** (`max(660, player.speed + 680 * spdM)`), ganharam arrasto suave (`0.5^dt`), duração maior (`0.46s → 0.82s`), expansão de cone mais larga (`radius += 30/s`), alcance de disparo ampliado (`340px → 540px`), verificação de cone frontal/proximidade e leve rastreamento angular (`±0.52 rad`) dos bocais — sem alterar o lança-chamas da Estrela-do-Mar nem rastros de motor.
  - Ultimate **Inferno Dracônico (`dragon_inferno`)** alinhada à mesma herança de velocidade (`max(680, p.speed + 660)`, `maxLife: 0.85s`).
  - Gradiente visual de chama atualizado (núcleo branco-quente → âmbar → laranja → brasa avermelhada na ponta).
- **Clareza no Hangar (`src/i18n/pt-BR.json`, `src/i18n/en-US.json`):**
  - Dicas das abas **Frontal**, **Lateral** e **Traseira** agora indicam explicitamente qual slot consome munição e quais são infinitos, e a tag do Lança-Chamas foi atualizada para **Cone de Fogo** / **Flame Cone**.

## [0.25.0-alpha] - 2026-12-29
### Adicionado
- **Dimensão "O Véu" — Buraco de Minhoca, Campeonato & Boss Global (`tools/extract_veil.py`, `public/assets/veil/*.png`, `src/core/veilTypes.ts`, `src/core/veilCombat.ts`, `src/core/veilSystem.ts`, `src/render/veilLayer.ts`, `src/ui/veilHud.ts`, `src/ui/veilModal.ts`, `src/ui/veilStyles.css`):**
  - Extraídos os sprites transparentes `veil_arena_center.png` (Santuário Invertido) e `veil_wormhole.png` (Buraco de Minhoca com abismo central preservado).
  - **Convite aleatório ao retornar à Base Central:** chance de `25%` (`cooldown: 45s`) de um aliado do mesmo clã abrir um balão de diálogo anunciando **Campeonato no Véu** (**Clã vs Clã** ou **Fogo Livre**) ou **Boss Global no Véu** (com coordenadas).
  - **Cinemática de entrada e transição de câmera:** o buraco de minhoca abre à frente da Base, os **4 pilotos do clã em formação** mergulham no vórtice, tela de dobra dimensional (`warping`) e abertura de câmera no Santuário Invertido (com radar dedicado no minimapa).
  - **Campeonato no Véu (`10× HP`, zero gasto de munição/Kits/durabilidade, Tempestade Ácida):**
    - **Clã vs Clã (2 Fases):** 4 clãs × 4 pilotos em formação nos cantos; Fase 1 até restarem 2 clãs (espectador de aliado se cair antes do avanço), depois **Fase 2 (Grande Final)** reiniciando posições, HP cheio e tempestade até 1 clã campeão.
    - **Fogo Livre:** 16 pilotos (todos contra todos) até restar 1 campeão.
    - **Tempestade Ácida (Battle Royale):** após `14s`, o anel corrosivo verde fecha até `240px` (acelera se ficarem sem abates por `> 9s`), forçando combate central.
  - **Boss Global no Véu (`3:00`):** todos os 16 pilotos aliados e rivais cooperam contra um chefe/mega chefe aleatório da pool com **`300× HP`** e dano reduzido (`0.22×`), com **ranking ao vivo de dano por clã e por piloto** e 3 faixas de prêmio (Clã #1 Dano, Piloto #1 Dano e bônus de Último Golpe se morrer antes do fim).
  - Botões QA no Painel GM (`Véu: Clã×Clã`, `Véu: Fogo Livre`, `Véu: Boss Global`, `Véu: Finalizar`), 100% removidos no build de produção.

## [0.24.0-alpha] - 2026-12-29
### Adicionado
- **Novo Mega Chefe — Dirigível-Cofre de Ferro (`vault_airship`, `airship_missile`):**
  - Extraídos 5 sprites PNG transparentes em `public/assets/bosses/` via `tools/extract_airship.py` (`airship_p1.png`, `airship_p2.png`, `airship_turret_center.png`, `airship_turret_corner.png`, `airship_missile.png`) com pivôs e encaixes medidos pixel a pixel.
  - **Zonas altas (Anéis 3–5):** aparece naturalmente em `18%` dos rolls de chefe dos Anéis 3–5 (respeitando limite de 1 chefe/mega chefe por tela), acompanhado de **5–6 escoltas rebeldes** (`airship_rebel`) e **65% de chance** de **1–2 pilotos do clã rival** (`airship_rival`) atacando o dirigível em combate de 3 lados!
  - **Campo Magnético, Fusão e Estilhaços (`src/core/bossAirshipSystem.ts`):** carrega campo (`360px`) que puxa **todos os aviões** (jogador e NPCs) para colisão; funde aeronaves absorvidas recuperando `+3,5%` HP máx. (teto de `12%` por ciclo) e, em seguida, dispara 2 ondas escalonadas e densas de **`shrapnel`** desviáveis.
  - **Fase 1 (`> 50%` HP):** casco blindado (`airship_p1.png`), voo lento, torreta central girando 360° e disparando **mísseis teleguiados lentos e destrutíveis** (`airship_missile`) com barra de HP própria e explosão em área (`135px`) que atinge qualquer alvo próximo ao impactar ou ser abatido.
  - **Fase 2 (`≤ 50%` HP):** perde a blindagem superior (`airship_p2.png`), fica mais enxuto (`radius: 74`) e rápido (`78 px/s`), exibe a **carga valiosa exposta** e troca a torreta central por **4 canhões nos cantos** travados em arcos externos (`±78°` da normal externa, nunca mirando para dentro) disparando projéteis em **curva** (`curved`).
  - **Recompensa justa de cofre (`grantAirshipVaultLoot`)** em Rebites, minérios (`bronze`, `prata`, `ouro`, chance de `diamante`), metal reforçado, kit de solda, fibra de carbono e núcleos de cristal.
  - **Integração automática nas Metas:** `vault_airship` entra automaticamente como `Mega Chefe` em **Metas de Caça** (`15` cards totais), enquanto `airship_missile` (`isMunition: true`) fica fora da lista.
  - Botão QA **`+ Dirigível-Cofre`** adicionado em `src/gm/gmPanel.ts` (removido no build de produção).

## [0.23.0-alpha] - 2026-12-29
### Adicionado e Corrigido
- **Câmera ~50% Mais Afastada (`src/render/pixiRenderer.ts`, `src/render/cloudLayer.ts`, `src/render/terrainLayer.ts`, `src/render/structureLayer.ts`, `src/data/balance.ts`):**
  - Zoom base ajustado de `0.92` / `0.72` para **`0.60` desktop / `0.48` mobile**, ampliando em ~1,5× linear (~2,25× área) a visão do campo de batalha.
  - Expandido `cloudLayer` (`3400×2200`, 24 nuvens), orçamento de bake de chunks (`2 → 5`/frame), cache LRU (`maxCachedChunks: 96 → 240`) e distância de culling das estruturas (`Base: 3000`, `Entrepostos: 2700`) para evitar bordas vazias ou pop-in.
- **Briefing Inicial com Piloto Aliado do Mesmo Clã (`src/ui/introBriefingModal.ts`, `src/ui/metaStyles.css`, `src/main.ts`, `src/storage/saveDb.ts`):**
  - Na primeira entrada em qualquer **nova campanha** (`introSeen: false`), o jogo inicia **pausado** exibindo o retrato de um piloto aliado do mesmo clã + balão de diálogo com 4 dicas essenciais (controles/tiro automático, Base/Hangar/Loja e `Base (3s)`, munição frontal/Kit de Solda `F`/Árvore de Piloto, mundo aberto/Estações de Mineração/Metas) e botões **Anterior / Próximo / Decolar! / Pular**.
- **Sistema Procedural de Metas de Caça (`src/data/metaMissions.ts`, `src/ui/metaMissionsModal.ts`, `src/ui/hud.ts`, `src/ui/hudBannerHelper.ts`, `src/core/simulation.ts`):**
  - Todo inimigo atual e futuro em `ENEMY_ARCHETYPES` entra automaticamente na lista de **Metas**, com marcos infinitos em potências de 10 (**`10 → 100 → 1.000 → 10.000 → 100.000 → ...`**).
  - Rastreamento exato por `kind` nos abates (`combatSystems.ts`, `enemyHelpers.ts`, `bossColossusSystem.ts`, `skillHelpers.ts`), persistência em `saveDb.ts` (`enemyKills`, `metaClaimed`), botão **Metas** com emblema `!` pulsante e toast ao atingir marco, abas por categoria (`Todos | Normais | Chefes | Mega Chefes`), **Resgatar** e **Resgatar Tudo** concedendo Rebites, XP e materiais escalados por tier.
  - Adicionado botão QA `+10 Abates (Meta)` em `src/gm/gmPanel.ts` (removido no build de produção).
- **Botão Voltar no Hangar da Base Central (`src/ui/hangarModal.ts`, `src/main.ts`):**
  - Ao abrir o Hangar a partir da Base Central ou Entreposto, o cabeçalho agora exibe o botão **`← Voltar`** ao lado de **Fechar**, retornando diretamente ao menu mestre da Base sem precisar fechar e reabrir.

## [0.22.1-alpha] - 2026-12-28
### Balanceado e Melhorado
- **Foco de Combate: Limite de 1 Chefe ou Mega Chefe por vez (`src/data/enemies.ts`, `src/core/enemyHelpers.ts`, `src/core/poiSystem.ts`, `src/core/miningSystem.ts`, `src/core/simulation.ts`):**
  - Definida hierarquia explícita de inimigos (`normal`, `boss`, `mega_boss`). Inimigos normais (drones kamikaze, rebeldes, torres AA, abelhas operárias, drones batedores) seguem livres, mas o jogo agora impede múltiplos chefes/mega chefes simultâneos na tela.
  - POIs de anéis altos (`hive_lair` 4–5) agora invocam apenas **1 chefe** + escolta normal (sem duplas `hive_carrier + leviathan` ou `starfish + colossus`).
  - Descoberta natural da Estação de Mineração e ativação de novos POIs aguardam o fim do combate atual; iniciar Varredura/Saque limpa inimigos externos; spawns manuais/GM de chefe substituem o chefe anterior.
- **HUD de Chefe/Mega Chefe Fixo no Modelo (`src/ui/hudBannerHelper.ts`, `src/render/fxLayer.ts`):**
  - Removido o banner de nome/HP de chefes e do Soberano Supremo do topo/centro da tela.
  - Nome e HP agora ficam ancorados diretamente **abaixo do modelo** (junto ao arco/blocos de vida já existentes), mantendo o campo de visão limpo no bullet-hell.

## [0.22.0-alpha] - 2026-12-28
### Melhorado e Adicionado
- **Reforma Completa de Áudio de Estúdio (`tools/generate_sfx.py`, `public/assets/audio/sfx/*.mp3`, `src/data/audioManifest.ts`, `src/render/audioEngine.ts`, `src/render/audioAmbient.ts`, `src/render/audioBgm.ts`):**
  - Substituídos os bipes genéricos de 1 oscilador por **31 efeitos sonoros MP3 multicamadas estilo dieselpunk** (`233,3 KB` no total): armas (metralhadora, gatling, canhão, tesla, míssil, lança-chamas, mina), explosões encorpadas (ar/chão/kamikaze), impactos metálicos e escudo, bombardeio, antiaérea/flyby doppler, rugido de chefe, feixe, gancho/corrente, ácido, escudo da colmeia, trovão, raio solar, **maçarico do Kit de Solda (`weld`)**, **bigorna da Forja/Oficina (`forge`)** e clique mecânico (`ui_click`).
  - **Mixagem de estúdio no Web Audio:** compressor dinâmico no master, reverb estéreo procedural de céu aberto (`ConvolverNode`), variação automática de pitch (anti-fadiga robótica), panning estéreo e throttling inteligente para bullet-hell.
  - **Motor reativo e clima vivo (`audioAmbient.ts`):** o som contínuo do motor muda conforme o propulsor equipado (**Hélice**, **Turbina**, **Foguetes** ou **Pulso**) e acelera com velocidade/turbo/dash; som contínuo de vento, chuva/tempestade e zumbido radioativo.
  - **Player de Música (BGM) pronto (`audioBgm.ts`):** suporte a crossfade suave (`menu`, `flight`, `boss`) lendo de `BGM_FILES` (vazio por padrão = zero erros 404 até o envio dos arquivos `.mp3`).
  - **Configurações (`settingsModal.ts`, `saveDb.ts`):** adicionados 3 controles independentes persistidos (**Efeitos Sonoros (SFX)**, **Motor & Clima** e **Música (BGM)**) e botão **Testar Som**.
  - **Sons táteis de UI:** bigorna ao forjar munição, reparar tudo, subir nível ou promover raridade; som metálico ao comprar na Loja e equipar no Hangar.

## [0.21.0-alpha] - 2026-12-27
### Adicionado
- **Estação Gigante de Mineração (`public/assets/mining/*.png`, `tools/extract_mining.py`, `src/data/miningStation.ts`, `src/core/miningTypes.ts`, `src/core/miningCombat.ts`, `src/core/miningSystem.ts`, `src/render/miningLayer.ts`, `src/ui/miningModal.ts`, `src/ui/miningStyles.css`):**
  - Extraídos 6 sprites PNG transparentes das 3 pranchas enviadas: `station_platform.png`, `mothership.png`, `crane_boom.png` (pivô central medido `0.313, 0.497`), `drill_core.png`, `wrecking_ball.png` e `scout_drone.png`.
  - **4 tiers por raridade e anel do mapa:** **Bronze** (Anéis 1–5), **Prata** (Anéis 2–5), **Ouro** (Anéis 3–5) e **Diamante** (Anéis 4–5, raríssima), com recompensas, resistências e defesas escaladas.
  - **Estação Aliada — Missão de Transporte:** carga aleatória de minérios até a Base Central paga em Rebites (`+5` relação com o clã), com **indicador discreto de rota** ao redor da nave/minimapa e emboscadas combinando monstros naturais (ignoráveis), **batedores rebeldes** (naves modulares mais fracas que perseguem) e **pilotos rivais saqueadores** caso o relacionamento seja `≤ -25`.
  - **Estação Rival — Varredura ou Saque Total (100%):**
    - **Varredura de Segurança:** limpar 100% dos invasores ao redor em troca de Rebites (`+5` relação).
    - **Atacar e Saquear:** penalidade de relação (`-12` no clã), decolagem real dos **caças estacionados na pista**, **torres antiaéreas** nos cantos da plataforma, **Drones Batedores**, **Guindaste de Extração** girando uma **bola de metal com espinhos e corrente** (com carga acelerada telegráfica) e **Nave-Mãe Comandante** (salva dupla, feixe orbital giratório e lançamento de drones). Saque entrega Rebites, minério do tier e materiais raros.
  - **Regras de Missão:** falha imediata se o jogador morrer; **Retornar à Base (3s)** bloqueado no HUD e na Mochila durante missões; perímetro de `1350px` em Varredura/Saque com **aviso de confirmação** (`Voltar à Estação` / `Abandonar Missão`) ao se afastar.
  - **QA (`src/gm/gmPanel.ts` — removido no build de produção):** adicionados botões `Estação Aliada` e `Estação Rival` ciclando entre Bronze, Prata, Ouro e Diamante.

## [0.20.1-alpha] - 2026-12-27
### Balanceado
- **Munição de Bronze (`src/data/items.ts`, `src/data/workshop.ts`, `src/ui/baseHubModal.ts`, `src/i18n/items-*.json`):**
  - **Loja:** pacote de Munição de Bronze aumentado de `x100` para **`x1.000`** unidades, mantendo o mesmo preço de **`12` Rebites**.
  - **Nova Campanha:** estoque inicial de Munição de Bronze aumentado de `120` para **`5.000`** unidades.

## [0.20.0-alpha] - 2026-12-27
### Adicionado e Melhorado
- **12 Itens, Drops, Munições Frontais, Forja, Durabilidade e Kits de Solda (`public/assets/items/*.png`, `tools/extract_items.py`, `src/data/items.ts`, `src/core/inventorySystem.ts`, `src/ui/forgeTab.ts`, `src/ui/itemsStyles.css`):**
  - Extraídos 12 ícones PNG transparentes das 3 folhas enviadas: minérios (**Bronze, Prata, Ouro, Diamante**), materiais (**Núcleo de Cristal, Metal Reforçado, Fibra de Carbono, Kit de Solda**) e munições (**Bronze, Prata, Ouro, Diamante**).
  - **Tabela de drops (taxas baixas):** inimigos comuns dropam **apenas Rebites**; Chefes dropam Bronze (`28%`), Prata (`10%`), Metal Reforçado (`12%`) e Kit de Solda (`15%`); Mega Chefes / Soberano da Ascensão adicionam Ouro (`14%`), Fibra de Carbono (`10%`), Núcleo de Cristal (`12%`) e Diamante Bruto (`5%`).
  - **Munições Frontais (Opção A):** consumidas **exclusivamente** nas armas principais frontais (laterais e traseiras são infinitas); troca automática se zerar o tipo atual e **trava a arma frontal** se todas acabarem. Bônus de dano: Bronze `+0%`, Prata `+18%`, Ouro `+40%`, Diamante `+70%`.
  - **Forja de Munições (`Base & Loja → Forja`):** `1 barra de minério → 100 munições` correspondentes (`+100` ou `Tudo`).
  - **Durabilidade e Oficina:** escalada por raridade (**Comum `100`, Raro `150`, Épico `220`, Lendário `320`, Mítico `450`**). Módulos em `0%` ficam `AVARIADO -40%`. Subir de nível exige **1 Metal Reforçado** (Comum–Épico) ou **1 Fibra de Carbono** (Lendário–Mítico) + Rebites; promover raridade exige **3 / 10 / 25 / 100 Núcleos de Cristal** + Rebites; botão **Reparar Tudo** na Oficina usa Rebites.
  - **Kit de Solda (`F` ou botão no HUD):** restaura **`+10% HP`** e **`+5% durabilidade`** de todos os módulos equipados — **recarga de `3s` em voo e `0s` na Base Central**.
  - **Loja & Mochila:** Loja agora vende **Munição de Bronze (x100 · 12 Rebites)** e **Kit de Solda (x1 · 18 Rebites)**; Mochila exibe todos os 12 itens e barras de durabilidade.
  - **QA (`src/gm/gmPanel.ts` — removido no build de produção):** adicionados `+ Pack Itens` e `Desgastar 50%`.

## [0.19.0-alpha] - 2026-12-27
### Adicionado e Melhorado
- **Animação de Queda e Explosão da Nave do Jogador (`src/core/sortieStats.ts`, `src/render/skillVisuals.ts`, `src/render/entityLayer.ts`, `src/main.ts`):**
  - Quando o HP chega a zero, a aeronave agora entra em **queda em espiral** (`1.75s`), desacelerando e encolhendo em direção ao solo/mar enquanto a sombra se aproxima, soltando rastro denso de fumaça escura, fogo, faíscas e **2 explosões intermediárias**.
  - Ao atingir o impacto, detona uma **grande explosão final** com dupla onda de choque, clarão de tela e tremor forte antes de abrir o Relatório de Combate da Morte.
- **Sistema de Relacionamento com Pilotos do Clã e Rivais (`src/core/relationshipSystem.ts`, `encounterActions.ts`, `encounterSystem.ts`, `encounterLayer.ts`, `encounterModal.ts`, `hudBannerHelper.ts`, `saveDb.ts`):**
  - Pontuação individual persistida no save (`-100` a `+100`) com **mudanças graduais e leves** (inicia `+15` no mesmo clã e `-10` em clãs rivais): formar equipe (`+4`/`+6`), cada 3 abates juntos (`+1`), retorno seguro à Base (`+3`), despedida pacífica (`+1`), aliado abatido (`-3`), recusa rival (`-5`), ameaça (`-10` e `-4` no clã), abater rival (`-6` e `-2` no clã).
  - **Buffs de Equipe:** pilotos **Confiáveis (`+25` a `+59`)** concedem `+10%` dano/cadência, `+4%` velocidade e regen leve (`★ +10%` no HUD e anel ciano brilhante); pilotos com **Laço de Asa (`≥ +60`)** concedem `+20%` dano, `+15%` cadência, `+10%` velocidade e regen forte (`★ +20%` no HUD e **anel duplo dourado-ciano**).
  - **Hostilidade Imediata (`≤ -45`):** pilotos que te odeiam já surgem **ameaçando e atacando imediatamente** (`SEM CONVERSA — FOGO LIVRE!`), sem oferecer opção de aliança.
  - **Diplomacia dinâmica:** chance de trégua com rivais escala conforme a afinidade (`22%` / `42%` / `76%` / `95%`).
- **QA (`src/gm/gmPanel.ts` — removido no build de produção):** adicionados botões `Rel. +25 (Todos)` e `Rel. -30 (Rivais)`.

## [0.18.0-alpha] - 2026-12-27
### Adicionado e Melhorado
- **Sistema de Encontros de Pilotos, Esquadrão de Clã e Rivalidades (`src/core/encounterTypes.ts`, `encounterActions.ts`, `encounterSystem.ts`, `src/render/encounterLayer.ts`, `src/ui/encounterModal.ts`, `encounterStyles.css`):**
  - Encontros naturais no mapa aberto (fora da Base Central) com pilotos e patrulhas de **todos os 16 heróis** montados com **aeronaves modulares reais** do `SpriteBank` (chassi, cabine, asas e armas exclusivas por piloto).
  - **Botão contextual de interação** na tela quando um piloto entra no alcance de rádio (`640 px`), além de ícones de aliado/patrulha/rival no minimapa.
  - **Mesmo Clã:** convite para **Formar Equipe** (100% de aceitação, **até 4 pilotos no total** — você + 3 aliados em formação em V). Os aliados disparam contra inimigos e pilotos rivais, têm barra de HP abaixo da nave e mini-card no canto superior esquerdo (`ESQUADRÃO X/4`), permanecendo até serem abatidos ou até você retornar à **Base Central**.
  - **Clã Rival (patrulhas de 1 a 3 pilotos):** escolha entre **Oferecer Aliança** (42% de chance de trégua e união ao esquadrão; **58% de chance de recusar e toda a patrulha atacar!**), **Ameaçar e Atacar** (combate imediato) ou **Seguir Voo**.
  - **Combate completo:** tiros automáticos do jogador e dos aliados miram também nos pilotos rivais hostis, com recompensas de XP/Rebites ao abatê-los e estatísticas de dano/abates integradas ao relatório da morte.
- **Localização e QA (`src/i18n/encounters-pt-BR.json`, `encounters-en-US.json`, `src/gm/gmPanel.ts`):** traduções completas em PT-BR/EN-US e botões GM `+ Piloto Clã`, `+ Piloto Rival` e `+ Patrula Rival x2` (removidos no build de produção).

## [0.17.0-alpha] - 2026-12-27
### Adicionado e Melhorado
- **Relatório de Combate na Morte e Respawn na Base Central (`src/core/sortieStats.ts`, `src/ui/deathModal.ts`, `src/ui/dockStyles.css`, `src/core/simulation.ts`):**
  - Ao ser abatido, a tela exibe estatísticas completas **desde a última morte**: **Tempo de Voo**, **Abates**, **Chefes Abatidos**, **Dano Causado**, **Dano Sofrido**, **XP Ganho (+Nv.)**, **Rebites** e **Distância Máx.** da Base.
  - O botão **Retornar à Base Central** reconstrói a nave em `(0, 0)` (`0E 0N`) com vida/escudo/combustível restaurados, invulnerabilidade inicial (`2.0s`), inimigos/perigos limpos e estatísticas da sortida zeradas.
- **Efeito Visual e Sonoro de Level Up na Aeronave (`src/core/sortieStats.ts`, `src/render/skillVisuals.ts`, `src/render/entityLayer.ts`, `src/render/audioEngine.ts`):**
  - Subir de nível agora dispara pilar de luz dourada ascendente, aura radiante, **duas ondas de choque** (dourada e ciano), 6 estrelas/raios giratórios ao redor das asas, brilho dourado no casco, centelhas, recarga de **+25% HP / +50% Escudo**, texto flutuante `NÍVEL X! +1 PT` e **fanfarra ascendente de 4 notas**.
- **Curva de Progressão de Nível Mais Desafiadora (`src/data/balance.ts`, `src/ui/hud.ts`, `src/ui/pilotTreeModal.ts`, `src/core/simulation.ts`):**
  - Fórmula unificada `pilotXpForNextLevel(level)` (`180 + n*115 + n^1.55*28`): Nv. 1→2 agora exige `180 XP` (antes `100`), Nv. 2→3 `323 XP` (antes `165`), Nv. 5→6 `880 XP` (antes `360`), Nv. 10→11 `2060 XP` (antes `685`).
- **Controles GM de QA (`src/gm/gmPanel.ts` — removidos no build de produção):** `+1 Nível Piloto` agora concede o XP exato para acionar o efeito completo de Level Up e foi adicionado o botão `Testar Morte`.

## [0.16.0-alpha] - 2026-12-27
### Adicionado e Melhorado
- **Estrela-do-Mar de Ferro (`starfish.png` + `starfish_p2.png` `256×256`, `bossStarfishSystem.ts`, `starfishVisuals.ts`, `tools/extract_starfish.py`):**
  - Centralização radial exata no núcleo da turbina central para giro contínuo em 60 FPS **sem tremer**.
  - **5 foguetes animados nas pontas** que intensificam as chamas durante o preparo, investida e Fase 2.
  - **Fase 1 (Canhões):** gira constantemente disparando **espirais de 5 projéteis** com clarões de disparo nas pontas.
  - **Investida Giratória:** para de atirar, acelera o giro com linha de mira telegrafada (`0.78s`) e se lança girando rapidamente (`540–600 px/s`, `18 rad/s`) com vórtice de fogo — **se acertar, empurra a nave do piloto para trás (`540` de knockback) e causa dano pesado**.
  - **Fase 2 (<50% HP):** os **5 canhões explodem** e o sprite troca automaticamente para a versão avariada com núcleo rachado incandescente (`starfish_p2.png`), substituindo os tiros por **5 lança-chamas giratórios** (jatos de fogo contínuos + bolas de fogo duplas em espiral).
- **Integração (`enemySystems.ts`, `simulation.ts`, `poiSystem.ts`, `hudBannerHelper.ts`, `minimap.ts`, `gmPanel.ts`, `entityLayer.ts`):** projéteis de fogo inimigos em 2 camadas, marcador próprio no minimapa, banner de HP/Fase 2, rotação nos Anéis 2–5 e ondas finais de POIs (`armored_convoy` Anel 3+ / `hive_lair` Anel 4), e botão `+ Estrela do Mar` no Painel GM (removido no build de produção).

## [0.15.0-alpha] - 2026-12-27
### Adicionado e Melhorado
- **Colmeia Voadora (`hive_carrier.png` `320×320`), Abelhas Operárias (`bee_worker*.png` `128×128`) e nova Rainha do Enxame (`bee_queen*.png` `256×256`):**
  - **Colmeia Voadora (`bossHiveSystem.ts`, `hiveBossLayer.ts`):** fortaleza hexagonal pintada à mão mantida no ar por **6 chamas de foguete animadas**, favo âmbar pulsante e geração contínua de abelhas operárias. Ao atingir **50% de HP (Opção B)**, fecha uma **blindagem hexagonal invulnerável** (`shielded = true`), libera a **nova Rainha do Enxame** + tropa de **5 operárias** e só reabre para o golpe final quando a Rainha for derrotada! Destruir a colmeia derruba imediatamente todas as operárias restantes.
  - **Abelhas Operárias:** asas pintadas separadas do corpo em zumbido rápido (`148 rad/s`); aproximam-se em zigue-zague, telegrafam o bote (`0.45s`) e se projetam para picar. Se errarem, dão a volta e tentam novamente; **se acertarem**, injetam **ácido corrosivo (DoT)**, perdem o ferrão e as asas e **caem girando e encolhendo abaixo das nuvens como abelhas reais**.
  - **Rainha do Enxame (boss exclusivo):** abelha-rainha imperial pintada à mão (coroa dourada, tórax carmesim/ouro e tanques de néctar âmbar), com asas em zumbido ultra-rápido (`122–162 rad/s`) + *motion blur* dourado, **rajadas duplas de ferrões ácidos**, **poças de mel corrosivo** que aplicam lentidão (`-28%` de velocidade por `1.45s`) e **comando de enxame + nova de feromônios**.
- **Áudio, HUD, Minimapa, POIs e QA (`audioEngine.ts`, `hudBannerHelper.ts`, `minimap.ts`, `poiSystem.ts`, `gmPanel.ts`, `bosses-*.json`):** novos efeitos sonoros (`hive_shield_up`, `hive_shield_break`, `bee_sting`), prioridade de banner para a Rainha enquanto a Colmeia está blindada, marcadores no minimapa, rotação nos Anéis 2–5 e ondas finais de POIs (`wasp_nest`/`hive_lair` Anel 3+), e botões `+ Colmeia` e `+ Rainha Abelha` no Painel GM (removidos no build de produção).

## [0.14.2-alpha] - 2026-12-27
### Melhorado
- **Imperatriz da Colmeia (`newBossLayer.ts`, `bossAnimFx.ts`):** batimento de asas acelerado para zumbido ultra-rápido de inseto (`118 / 138 / 158 rad/s` — calibrado logo abaixo do limite de aliasing em 60 FPS para evitar o efeito "roda de carroça" em câmera lenta), com maior amplitude (`scaleY` `0.50–1.0`, `±0.44 rad`), leve cintilação de opacidade e leques translúcidos de *motion blur* atrás das asas.

## [0.14.1-alpha] - 2026-12-27
### Melhorado e Animado
- **Imperatriz da Colmeia (`tools/extract_bosses.py`, `wasp_queen_body/wing_l/wing_r.png`, `newBossLayer.ts`, `bossAnimFx.ts`):** asas pintadas separadas do corpo para bater em 60 FPS (`28–44 Hz`, mais rápido na Fase 2 e durante a investida) com rotação e perspectiva (`scaleY`), pulsação da sombra, arcos de ventos translúcidos, brilho esmeralda nos olhos e jato propulsor no ferrão.
- **Leviatã de Ferro (`bossAnimFx.ts`, `bossLeviathanSystem.ts`):** 4 hélices giratórias em alta rotação, 6 chamas de foguete/turbina animadas (2 propulsores principais na popa + 4 turbinas laterais, mais intensas na Fase 2), faíscas incandescentes contínuas, núcleo da fornalha pulsante com aletas giratórias e clarões nos canhões laterais durante rajadas.
- **Colosso Antiaéreo (`bossAnimFx.ts`, `bossColossusSystem.ts`):** 4 esteiras de tanque com garras rolantes sincronizadas com o deslocamento (`e.phase`), chamas duplas nos propulsores traseiros com faíscas e poeira/esteira d'água, vibração sutil do motor diesel, clarões de disparo nos 4 canos AA, escotilha central alinhada ao núcleo `(0, +21)` com íris giratória / núcleo aberto pulsante, luzes vermelhas piscantes e holofotes varredores na Fase 2.

## [0.14.0-alpha] - 2026-12-27
### Adicionado e Melhorado
- **3 novos chefes pintados à mão + VFX vetoriais (`tools/extract_bosses.py`, `public/assets/bosses/`, `newBossLayer.ts`, `bossHazardPool.ts`):**
  - **Leviatã de Ferro (`leviathan.png` `384×384`):** zepelim couraçado aéreo com sombra projetada abaixo das nuvens, espiral dupla de energia, zonas de morteiro incendiário telegrafadas, enxame de drones kamikaze e **Fase 2 (<50% HP — Caldeira em Sobrecarga)** com onda de choque e raio térmico varredor em 3 camadas.
  - **Imperatriz da Colmeia (`wasp_queen.png` `256×256`):** vespa-rainha mecânica veloz em voo em figura-8 com **3 placas de escudo hexagonal giratórias** (defletem projéteis!), leques de 5/7 ferrões, investida real telegrafada e **Fase 2** com nuvens tóxicas aéreas e trio de investidas encadeadas.
  - **Colosso Antiaéreo (`colossus.png` `288×288`):** fortaleza terrestre gigante que trafega **abaixo das nuvens** (com barcaça metálica no mar), dispara barragens de flak 3D ascendente (salva tripla cruzada na Fase 2 + holofotes vermelhos varredores), alterna janelas de **Escotilha Aberta** para bombardeio e usa barra segmentada de **6 blocos** (escala até 8 blocos em níveis altos).
- **Pool terrestre unificada (`isGroundEnemy`):** atualizado o código de combate, habilidades, ultimates, POIs e simulação para reconhecer `aa_turret` e `colossus` como inimigos terrestres de forma consistente (evitando dano aéreo indevido e liberando bombas/skills de solo).
- **Audio, HUD, Minimapa e QA (`audioEngine.ts`, `hudBannerHelper.ts`, `minimap.ts`, `poiSystem.ts`, `simulation.ts`, `gmPanel.ts`, `bosses-*.json`):** novos efeitos sonoros (`boss_roar`, `boss_beam`, `boss_mortar`, `boss_shield`), barra de HP de chefe no topo (com contador de blocos para o Colosso), marcadores dedicados no minimapa, aparição natural nos Anéis 2–5 e ondas finais de POIs, e botões `+ Leviatã`, `+ Vespa-Rainha` e `+ Colosso` no Painel GM (removidos no build de produção).

## [0.13.1-alpha] - 2026-12-27
### Alterado e Melhorado
- **Loja de Rebites enxuta (`workshop.ts`, `baseHubModal.ts`, `dockStyles.css`, `dock-*.json`):** removidos o **`Manual Tático (+120 XP)`** e a **`Caixa de Peças (+1 Nv.)`**, mantendo apenas a **`Sobrecarga de Núcleo`** (15 Rebites) centralizada no card da loja.
- **Oficina completa com todos os módulos (`baseHubModal.ts`, `dockStyles.css`, `dock-*.json`):** adicionadas as **8 abas de categoria** (`Chassi`, `Cabine`, `Asas`, `Motor`, `Frontal`, `Lateral`, `Traseira`, `Ultimate`) exibindo **todos os módulos disponíveis** (equipados ou não, incluindo todas as 20 Ultimates com ícone) para evoluir Nível e Raridade diretamente, com selo **`Equipado`** no item em uso e preservação da rolagem (`wsScrollTop`).

## [0.13.0-alpha] - 2026-12-27
### Adicionado e Melhorado
- **Estruturas híbridas pintadas + vetores (`tools/extract_structures.py`, `public/assets/structures/`, `structureLayer.ts`, `poiVisuals.ts`, `pixiRenderer.ts`):**
  - **Base Segura da Aliança (`alliance_base.png` `512×512`):** porta-aviões celeste dieselpunk pintado à mão com pistas duplas, cúpula de hangar iluminada e turbinas a vapor laterais, renderizado **acima das nuvens médias** com sombra projetada, anel de atracagem dinâmico, varredura de radar giratória e 6 luzes de aproximação piscantes.
  - **Postos Avançados Aliados (`allied_outpost.png` `256×256`):** plataformas octogonais pintadas nos setores (POIs) liberados com reator de reparo ciano-esmeralda, tanques de combustível e antena de radar, com onda expansiva de reparo e pulso de radar.
- **Sistema Contextual de Doca, Oficina, Loja e Mochila (Opção A) (`dockingSystem.ts`, `workshop.ts`, `baseHubModal.ts`, `inventoryModal.ts`, `dockStyles.css`, `dock-*.json`):**
  - **Base Segura (`⚓ Base & Loja`):** hub completo com abas **Oficina** (subir **Nível** e **Raridade** dos 8 módulos equipados gastando **Rebites**, de Verde até Mítico), **Loja** (`Sobrecarga de Núcleo`, `Manual Tático +120 XP`, `Caixa de Peças +1 Nv.`) e **Hangar Modular**.
  - **Postos Avançados (`🔧 Hangar de Campo`):** reparo aéreo passivo, **Hangar de Campo**, **Mochila / Status** e salto instantâneo para a Base Segura.
  - **Em pleno voo (`🎒 Mochila` + `⌂ Base (3s)`):** a mochila vira **somente leitura** (status, módulos equipados e Rebites). O botão **Retorno de Emergência (Recall)** canaliza por `3.0s` com anel de portal vetorial em volta do avião (cancelado automaticamente ao receber dano!) e teleporta de volta à Base Segura.
- **Atalho QA (`gmPanel.ts`):** adicionado **`+100 Rebites`** no Painel GM (removido no build de produção).

## [0.12.1-alpha] - 2026-12-27
### Melhorado
- **Destaque luminoso noturno (`pixiRenderer.ts`, `weatherLayer.ts`):** `weather.worldContainer` (farol aditivo da aeronave, detritos radioativos, raios elétricos e feixes da Tempestade Solar) e `weather.flashG` foram elevados acima da camada de escurecimento noturno/atmosférico (`weather.screenContainer`), sincronizando `position`/`scale` com a câmera.
- **Contraste dos perigos climáticos (`weatherLayer.ts`):** farol noturno agora usa `blendMode = 'add'` com brilho reforçado; raios, halos radioativos e feixes solares (aviso + disparo em 3 camadas) brilham com nitidez total mesmo durante **Noite** e **Madrugada**.

## [0.12.0-alpha] - 2026-12-27
### Adicionado e Melhorado
- **Ciclo dinâmico de Dia/Noite (`weather.ts`, `weatherLayer.ts`, `cloudLayer.ts`, `saveDb.ts`):** transições contínuas entre **Manhã**, **Tarde**, **Noite** e **Madrugada** (60 s por período, ciclo completo de 4 min), com iluminação atmosférica gradual, nuvens tingidas dinamicamente e farol/holofote quente na aeronave durante **Noite** e **Madrugada**. Progresso salvo no IndexedDB (`dayProgress` e `weather`).
- **6 climas dinâmicos com perigos reais (`weatherSystem.ts`, `weatherLayer.ts`, `audioEngine.ts`, `pack_atlas.py`):**
  - **Sol:** raios diagonais dourados na atmosfera.
  - **Chuva:** 75 riscos de chuva inclinados e nuvens escurecidas aceleradas.
  - **Neblina:** bancos suaves de névoa deslizando pela tela.
  - **Tempestade Radioativa:** névoa/vinheta verde pulsante, partículas de fallout, cliques de contador Geiger e detritos reais empacotados no atlas (`rad_barrel`, `rad_crystal`, `rad_mine`) que causam dano e corrosão ao colidir.
  - **Tempestade de Raios:** anéis ciano telegrafando o alvo com arcos elétricos convergentes seguidos de raios bifurcados vindos do céu, flash de tela, trovão e empurrão.
  - **Tempestade Solar:** feixes de luz dourados atravessam a atmosfera piscando rapidamente no céu como aviso de pouco tempo para desviar antes do disparo de plasma em 3 camadas (`corona / ouro / núcleo branco`), flash âmbar e efeito sonoro próprio.
- **HUD minimalista, polimento mobile e QA (`hud.ts`, `hudBannerHelper.ts`, `worldStyles.css`, `weather-*.json`, `gmPanel.ts`):** adicionada pílula compacta de período + clima abaixo da zona (`.fw-weather-pill`), alertas temporários ao iniciar tempestades, `atlas.png` com cache-busting `?v=${__APP_VERSION__}`, ajuste de espaçamento mobile (`390×844`) corrigindo a quebra do algarismo romano `I` no banner do **Soberano da Colmeia**, e atalhos QA **`Período ☀/🌙`** e **`Clima ⛈`** (exclusivos do build QA).

## [0.11.0-alpha] - 2026-12-27
### Adicionado e Melhorado
- **Sinalizadores Aliados & Teletransporte (`ascensionSystem.ts`, `poiVisuals.ts`, `minimap.ts`, `worldModal.ts`, `simulation.ts`):** a Base Segura (`0E 0N`) e todos os setores (POIs) liberados agora atuam como **Sinalizadores Aliados** com plataforma dupla verde-ciano no chão, ícone de cruz/losango no minimapa e reparo aéreo passivo (`+16 HP/s`, `+22 escudo/s` ao sobrevoar). A nova aba **Sinalizadores** no modal do mapa lista todos os destinos desbloqueados com distância e botão **Teleportar ✦**.
- **Chefe Supremo de Ascensão — `Soberano da Colmeia` (`ascensionSystem.ts`, `bossCrabSystem.ts`, `enemyHelpers.ts`, `entityLayer.ts`, `hudBannerHelper.ts`):** liberar 3 POIs agora habilita o desafio **`⚔ Desafiar Soberano (Mundo X)`** em vez de ascender instantaneamente. O Soberano é uma variante gigante dourada/carmesim (`244×244`, `2.2× HP`, aura pulsante) com 2 fases: dispara anéis radiais de orbes (`10` na Fase 1, `14` na Fase 2 com cadência acelerada), entra em **Fúria** abaixo de 50% HP invocando escoltas e exibe barra de vida própria no topo da tela (`.fw-poi-banner.supreme`). Abatê-lo concede jackpot de XP e Rebites e desbloqueia automaticamente o próximo Mundo (`Mundo I → II → III... ∞`).
- **Modularização e i18n (`hudBannerHelper.ts`, `hud.ts`, `worldStyles.css`, `world-*.json`, `gmPanel.ts`):** lógica da pílula de zona, toast de anel, banner de onda e barra de vida do Chefe Supremo extraída para `hudBannerHelper.ts` mantendo todos os arquivos em `src/` abaixo de `300` linhas. Adicionadas chaves `pt-BR`/`en-US` completas e atalhos QA **Liberar 3 POIs** e **Invocar Soberano** (exclusivos do build QA).

## [0.10.0-alpha] - 2026-12-27
### Adicionado e Melhorado
- **Progressão Híbrida em Mundo Aberto — 5 Anéis de Perigo + Base Segura (`worldZones.ts`, `world-*.json`, `simulation.ts`):** o centro (`0,0`, raio `900 px`) virou a **Base Segura da Aliança** (livre de inimigos errantes), cercada por 5 anéis concêntricos de perigo (**Esmeralda**, **Bronze**, **Cobalto**, **Cinzas** e **Colmeia**) com escalonamento real de HP, dano, velocidade, pips AA, XP e **Rebites** dos inimigos pela distância do centro (`enemyHelpers.ts`, `enemySystems.ts`, `combatSystems.ts`, `bossCrabSystem.ts`, `bossCentipedeSystem.ts`, `skillHelpers.ts`).
- **24 Pontos de Interesse (POIs) com mini-ondas + Chefe (`poiSystem.ts`, `poiVisuals.ts`, `entityLayer.ts`):** gerados deterministicamente a partir da seed do mapa e do Mundo atual (com 2 setores iniciais próximos da base). Entrar em um setor inicia um evento de **3 ondas** com Chefe garantido na onda 3 (`Caranguejo` / `Centopeia` / dupla no `Covil da Colmeia` dos anéis 4–5) e recompensa generosa em XP e **Rebites**.
- **Ascensão Infinita (`Mundo I, II, III... ∞`) e persistência (`worldModal.ts`, `saveDb.ts`, `main.ts`):** liberar 3 setores habilita ascender para o próximo Mundo (`+35 Nv.` nos inimigos, multiplicadores de HP/dano e recompensas maiores). Progresso de `worldTier` e `clearedPoiIds` salvo no IndexedDB.
- **Radar, HUD minimalista e Painel GM (`minimap.ts`, `hud.ts`, `worldStyles.css`, `gmPanel.ts`):** losangos de POI e marcador direcional dourado do setor mais próximo no minimapa, pílula clicável da zona/nível/mundo abaixo das coordenadas, banner discreto de onda ativa (posicionado abaixo do topo no mobile), aviso temporário ao trocar de anel e atalhos QA **Ir p/ POI** e **+1 Mundo**.

## [0.9.0-alpha] - 2026-12-27
### Adicionado e Melhorado
- **Árvore de Upgrade do Piloto com 20 nós (`tools/extract_talents.py`, `public/assets/talents/`, `pilotTree.ts`, `talents-*.json`):** extraídos os 20 ícones transparentes (`128×128` RGBA) da folha `1798372801979.jpg` via vales de projeção (preservando ondas de rádio, projéteis, raios, estrelas, lua, engrenagens e batimentos), com nome, descrição e efeito real em combate (`pt-BR` e `en-US`).
- **Pontos por nível e evolução de raridade a cada 20 níveis (`pilotTreeModal.ts`, `pilotTreeStyles.css`, `modules.ts`, `simulation.ts`, `skillActions.ts`, `saveDb.ts`):** cada level-up do piloto concede **+1 ponto** persistido no IndexedDB (com bônus de XP, dano, cadência, velocidade de projéteis, velocidade/manobra/turbo, HP/escudo, regeneração de HP, recarga de escudo, resistência a veneno/empurrão, redução de recarga de Dash/H1/H2 e carga Especial). A borda de cada upgrade evolui a cada 20 níveis: **Verde (0–19) → Azul (20–39) → Roxo (40–59) → Laranja (60–79) → Vermelho (80+)**. Inclui destaque selecionado, botões `+1`, `+5`, `+` rápido nos cards, `Redistribuir` e aba **Habilidades & Perfil**.
- **Alerta `!` na HUD do piloto (`hud.ts`, `styles.css`):** o card do piloto no canto superior esquerdo agora exibe um emblema `!` dourado pulsante sempre que houver pontos não distribuídos; clicar abre diretamente a Árvore de Upgrades.
- **Atalhos QA no Painel GM (`gmPanel.ts`):** adicionados **+1 Nv. Piloto** e **+20 Nv. Piloto** (exclusivos do build QA).

## [0.8.1-alpha] - 2026-12-27
### Melhorado e Adicionado
- **Informações visíveis de todas as 20 Ultimates no Hangar (`hangarModal.ts`, `menuStyles.css`, `pt-BR.json`, `en-US.json`):**
  - Adicionado painel de destaque **Ultimate Equipada** (`.fw-ult-detail`) acima da lista na aba `Ultimate` exibindo ícone, selo, nome, tag e **descrição completa sem corte**.
  - Todos os 20 cards na lista agora exibem a **descrição inline visível** diretamente na tela (em 2 colunas no desktop e 1 coluna larga e legível no mobile vertical), sem depender de hover/tooltip.
  - Preservada a posição de rolagem (`ultScrollTop`) ao selecionar uma Ultimate mais abaixo na lista, e tornado o emblema `.fw-preview-ult` no preview clicável para abrir direto a aba `Ultimate`.
- **Núcleo Ultimate no modal Piloto & Talentos (`main.ts`):** exibida a seção **Núcleo Ultimate Equipado** com emblema, tecla (`ESP`/`SP`), nome, tag e descrição completa logo abaixo das habilidades `H1`/`H2`.

## [0.8.0-alpha] - 2026-12-27
### Adicionado e Melhorado
- **20 Ultimates Especiais (`tools/extract_ultimates.py`, `src/data/ultimates.ts`, `src/i18n/ultimates-*.json`):** extraídos os 20 emblemas únicos transparentes (`128×128` RGBA) da folha `1798362255604.jpg` em `public/assets/ultimates/` (sem vazamento de bordas), com cache-buster `?v=${__APP_VERSION__}`, nome, tag e descrição em `pt-BR` e `en-US`.
- **8º módulo da aeronave: Núcleo Ultimate (`modules.ts`, `hangarModal.ts`, `menuStyles.css`):** adicionada a aba **Ultimate** no Hangar (8 abas no desktop; grade `4×2` no mobile) com lista rolável para os 20 núcleos, tooltip descritivo e selo da Ultimate equipada no canto superior direito do preview da nave. Compatível com saves antigos sem o slot `ultimate`.
- **Lógica e VFX completos das 20 Ultimates (`ultimateActions.ts`, `ultimateSystems.ts`, `ultimateVisuals.ts`, `skillTypes.ts`, `skillSystems.ts`, `simulation.ts`, `entityLayer.ts`):** implementadas todas as 20 Ultimates acionadas por `ESP`/`Q` em 100% (`Armada de Bombardeiros`, `Nova Atômica`, `Ascensão da Fênix`, `Tempestade Flak`, `Zeppelin Couraçado`, `Cometa Meteoro`, `Pulso Repulsor`, `Tempestade de Zeus`, `Salva de Couraçado`, `Fortaleza Égide`, `Tapete Infernal`, `Salva Hidra Celeste`, `Raio Solar Orbital`, `Ampulheta Cronos`, `Tsunami de Torpedos`, `Campo Minado de Ferro`, `Quebra-Domos`, `Esquadrão Fantasma`, `Inferno do Dragão` e `Estandarte da Aliança`), incluindo transparência espectral no `Esquadrão Fantasma`.
- **Botão `ESP` e espaçamento do arco mobile (`hud.ts`, `styles.css`):** o botão `ESP`/`Q` agora exibe o emblema da Ultimate equipada com indicador percentual de carga (`0–99%`) que desaparece quando pronta (`100%`). Adicionado `PORTRAIT_ARC_LAYOUT` responsivo (`< 640px`) com listener de `resize` para eliminar o toque entre `R` e `DASH` em telas mobile verticais.

## [0.7.1-alpha] - 2026-12-26
### Melhorado e Adicionado
- **Novo layout superior da HUD (`hud.ts`, `styles.css`):**
  - **Canto superior direito:** minimapa circular e botão de engrenagem (`⚙`) posicionado diretamente no canto superior direito do minimapa, com coordenadas abaixo.
  - **Canto superior esquerdo:** cartão clicável do piloto exibindo retrato emoldurado, nome completo, selo de nível (`Nv. X`), barra verde de progresso de XP (`atual/próximo`) e contador da moeda **Rebites**, com o botão compacto **Hangar** logo abaixo.
- **Moeda Rebites (`tools/extract_rivet.py`, `public/assets/ui/rivet_icon.png`, `simTypes.ts`, `saveDb.ts`, `simulation.ts`, `main.ts`):** criado ícone dieselpunk de rebite metálico (`96×96` RGBA transparente) e adicionada a estrutura `rivets` no estado do jogador e no schema de save (sem lógica de ganho ainda).

## [0.7.0-alpha] - 2026-12-26
### Adicionado
- **Lógica real das 32 habilidades de piloto em combate (`skillTypes.ts`, `skillActions.ts`, `skillSystems.ts`):** todas as 16 duplas `H1`/`H2` agora executam seus efeitos completos — mobilidade (`Giro Relâmpago`, `Pós-Combustor Brasa`, `Loop Immelmann`, `Rasante de Alta-G`, `Mergulho Sônico`), defesa/controle (`Cortina de Fumaça`, `Baluarte de Ferro` refletindo tiros, `Domo Boreal`, `Nova de Choque`, `Camuflagem de Nuvem`, `Pulso PEM`), ataque/área (`Salva Pesada`, `Aríete Blindado`, `Barragem de Foguetes`, `Perfurador de Aço`, `Tapete de Bombas`, `Bomba Incendiária`, `Varredura de Asa`, `Munição Fragmentada`, `Torpedo de Cruzeiro`, `Disparo Cirúrgico`, `Estilhaço Flak`), tática/buff/suporte (`Sinalizadores Isca`, `Sinal de Emboscada`, `Trava de Radar` +45% dano, `Sobrecarga de Motor`, `Foco de Águia` bullet-time, `Chamado de Ala` com 2 caças aliados, `Ordem de Comando`, `Suprimento Médico` com paraquedas, `Recalibração Rápida` e `Torreta Automática` 360° dorsal).
- **VFX dedicados, áudio e cooldown ao vivo (`skillVisuals.ts`, `entityLayer.ts`, `audioEngine.ts`, `hud.ts`):** adicionadas zonas visuais, escudos/domos, cones sônicos, alas aliados em V, torreta dorsal independente, retículo de radar, translucidez de camuflagem, tonel animado, SFX procedurais por tipo de habilidade e contador numérico de recarga nos botões circulares `H1`/`H2` da HUD.
- **Atalhos QA no Painel GM (`gmPanel.ts`):** adicionados **Resetar Skills** e **Próximo Piloto** (exclusivos de `build:gm`, removidos no build de produção).

## [0.6.0-alpha] - 2026-12-26
### Revertido e Adicionado
- **Molduras ornamentadas removidas (`tools/extract_heroes.py`, `menuStyles.css`, `styles.css`):** revertidos os 16 retratos para os bustos limpos da `v0.5.0-alpha` (`256×256` RGBA, ancorados na base em molduras discretas de latão, sem animação de flutuação). Mantido o cache-buster automático `?v=${__APP_VERSION__}`, o clique direto no chip da HUD e o selo `Orin`/`Valerius` no Hangar.
- **32 habilidades exclusivas de piloto — Hab 1 e Hab 2 (`tools/extract_skills.py`, `src/data/skills.ts`, `src/i18n/skills-*.json`):** recortados os 32 ícones circulares da folha `1798329002823.jpg` via detecção de componentes conectados (sem vazamento de bordas e sem nenhum ícone repetido). Cada um dos 16 pilotos recebeu sua própria dupla de habilidades (`H1`/`H2`) com ícone, nome, categoria, cooldown previsto e descrição em `pt-BR` e `en-US` (conceito visual pronto; lógica em combate virá na próxima etapa).
- **Visualização das habilidades em 3 pontos (`mainMenu.ts`, `hud.ts`, `main.ts`):** exibidas no Spotlight de seleção de piloto, nos botões circulares `H1`/`H2` da HUD durante o voo e no modal **Piloto & Talentos**.

## [0.5.1-alpha] - 2026-12-26
### Melhorado e Corrigido
- **Molduras ornamentadas por espécie (`tools/extract_heroes.py`, `public/assets/heroes/`):** os 16 retratos agora são compostos diretamente dentro das 4 molduras enviadas (`1798328109894.jpg`) — **Lobo** (aço rebitado), **Raposa** (cobre/bronze), **Águia** (ouro e esmeralda) e **Coruja** (engrenagens em latão) — com gradiente de estúdio escuro, corte octagonal rente sem halo e ombros encaixados atrás do chanfro inferior em `300×356` RGBA.
- **Fim das caixas duplas em CSS (`menuStyles.css`, `styles.css`):** removidas as bordas/caixas CSS extras ao redor dos retratos no Spotlight, miniaturas seletoras, Jogos Salvos, Hangar, chip da HUD e modal **Piloto & Talentos**, mantendo apenas sombra suave.
- **Correções de HUD e Hangar (`hud.ts`, `hangarModal.ts`):** cacheado o `innerHTML` do chip de piloto na HUD para eliminar regravação por frame e garantir abertura no primeiro clique; removidos prefixos `Prof.`/`Cmd.` no selo do Hangar para exibir `Orin` e `Valerius`.
- **Cache-buster automático nos retratos (`heroes.ts`):** adicionado `?v=${__APP_VERSION__}` às URLs dos retratos para evitar imagens antigas sem moldura em cache no navegador do jogador.

## [0.5.0-alpha] - 2026-12-26
### Adicionado e Melhorado
- **Pool expandida de 4 → 16 pilotos (`src/data/heroes.ts`, `public/assets/heroes/`):** adicionados 12 novos aviadores (3 por espécie: **Raposas**, **Lobos**, **Águias** e **Corujas**), cada um com nome único, função, lore, bônus de voo, cor de destaque, habilidades futuras e frase pessoal de impacto em `pt-BR` e `en-US` (sem áudio de voz).
- **Retratos extraídos com segurança (`tools/extract_heroes.py`):** remoção de fundo por flood-fill de borda (preservando pelos/penas brancas de `wolf_2`, `owl_2`, `owl_3` e `fox_4`), limpeza dos bolsos fechados sob os braços erguidos (`owl` e `fox_4`) e alinhamento rente à base (`0px` de folga inferior) em `256×256` RGBA.
- **Molduras de retrato ancoradas (`menuStyles.css`, `styles.css`, `main.ts`):** removida completamente a animação de flutuação (`@keyframes fw-float`); todos os 16 retratos agora aparecem apoiados na base de molduras clássicas de latão no Spotlight, miniaturas seletoras, Jogos Salvos, Hangar, chip da HUD e modal do Piloto.
- **Seletor de 16 pilotos por espécie (`mainMenu.ts`):** abas compactas (`Raposas (4)`, `Lobos (4)`, `Águias (4)`, `Corujas (4)`) + paginação rápida (`‹ X / 16 ›`) sem scroll no desktop e mobile.
- **Traduções modularizadas (`src/i18n/heroes-pt-BR.json`, `heroes-en-US.json`):** separação das falas e textos dos heróis mesclada em `src/i18n/index.ts`, mantendo todos os arquivos abaixo de 300 linhas.

## [0.4.2-alpha] - 2026-12-26
### Removido
- **Vozes dos pilotos removidas:** apagados `public/assets/audio/voices/` (8 MP3s), `tools/generate_voices.py`, `src/render/voiceEngine.ts`, `playRadioCue` em `audioEngine.ts`, campos de síntese em `heroes.ts` e o ícone de equalizador na tela de seleção. Mantidas intactas as **frases de impacto em texto**, lore, bônus, banner animado, Hangar minimalista, nuvens em paralaxe, separação chão × ar e mira/timing antiaéreo.

## [0.4.1-alpha] - 2026-12-26
### Melhorado
- **Vozes quentes com masterização de estúdio (`tools/generate_voices.py`):** removido o filtro telefônico metálico que deixava as falas frias; todos os 8 áudios agora são renderizados em **44,1 kHz / 96 kbps** com corpo grave acolhedor, brilho suave, compressão leve, reverberação discreta de hangar e **trilha atmosférica exclusiva por piloto** (`-19 dB`).
- **Elenco nativo em Português (zero sotaque estrangeiro):** **Lyra** (`pt-BR-ThalitaMultilingualNeural`), **Fenrik** (`pt-BR-AntonioNeural`), **Aquila** (`pt-BR-FranciscaNeural`) e **Vespera** (`pt-PT-RaquelNeural`), auditadas individualmente e sem onomatopeias lidas literalmente pelo TTS.
- **Reprodução imediata (`voiceEngine.ts` / `audioEngine.ts`):** bip suave de confirmação sem chiado, reprodução instantânea em volume cheio com cache-buster `?v=0.4.1`.

## [0.4.0-alpha] - 2026-12-26
### Melhorado e Adicionado
- **Vozes neurais únicas por piloto (`tools/generate_voices.py` / `voiceEngine.ts`):** gerados 8 arquivos MP3 exclusivos (`pt-BR` e `en-US`, ~27–42 KB cada, com EQ de rádio de cockpit via `ffmpeg`) usando vozes neurais distintas para cada piloto (`Francisca`, `Antonio`, `AvaMultilingual`, `EmmaMultilingual` em pt-BR). As falas agora são frases pessoais de impacto e tocam automaticamente ao tocar no piloto — removido o botão `Ouvir fala`.
- **Separação visual Chão × Ar (`cloudLayer.ts` / `pixiRenderer.ts` / `entityLayer.ts`):** adicionada camada de nuvens translúcidas com paralaxe (`0,88×`) posicionada **entre** o chão (terreno, bunkers AA e todas as sombras) e as entidades aéreas (jogador, Caranguejo, Centopeia, Drones). Sombras aéreas passaram a ter deslocamento realista de altitude, enquanto torres AA ganharam base escavada de concreto/terra, sombra de contato curta, leve tom atmosférico e colchetes âmbar de bombardeio ao aproximar.
- **Clareza e timing dos tiros antiaéreos do chão (`enemyVisuals.ts` / `combatSystems.ts` / `enemySystems.ts`):** subida calibrada (`vz = 0.96`), linha tracejada do bunker até o céu durante a mira, **mira fixa na altitude do avião** com **anel de contagem regressiva que fecha exatamente em `z = 1.0`**, projétil que cruza debaixo para cima das nuvens crescendo com cauda luminosa e anel de explosão antiaérea + fumaça ao atingir a altitude do avião.
- **Simetria na Tela Inicial (`menuStyles.css`):** `Novo Jogo` ocupa a linha superior e `Jogos Salvos`, `Modo Online` e `Configurações` ficam alinhados em 3 colunas iguais no desktop.

## [0.3.0-alpha] - 2026-12-26
### Melhorado e Adicionado
- **Tela inicial com banner animado (`menuBanner.ts` / `menu_banner.webp`):** removidos os pilotos da tela principal; agora exibe ilustração dieselpunk de pôr do sol (`82 KB` WebP) com efeito Ken Burns, nuvens flutuantes, aviões em patrulha com rastros, brasas douradas e apenas o emblema e botões do menu.
- **Fluxo de Novo Jogo sem slots visíveis (`mainMenu.ts` / `main.ts`):**
  - **Passo 1/2 — Escolha do Piloto:** destaque visual com retrato animado, nome, função, bônus em pílulas, lore resumida, texto auxiliar discreto e **fala falada em pt-BR/en-US** (`voiceEngine.ts` + sinal de rádio em `audioEngine.ts`) ao selecionar cada piloto.
  - **Save automático:** slots de salvamento foram ocultados da UI; novos jogos usam automaticamente o próximo slot livre (ou o mais antigo se os 5 estiverem cheios). `Jogos Salvos` exibe apenas campanhas existentes com nome, nível, tempo e abates.
  - **Passo 2/2 — Montagem da Nave:** ao avançar, o jogador monta a aeronave antes de decolar usando o novo Hangar minimalista (atlas pré-carregado durante o menu).
- **Hangar Modular minimalista sem scroll (`hangarModal.ts` / `menuStyles.css`):** 7 abas compactas com ponto da cor da raridade equipada, dica rápida da categoria, grade `2×2` com miniaturas reais dos módulos, borda colorida exclusiva por raridade (**Regra 13**) e layout responsivo para desktop, retrato e paisagem.

## [0.2.0-alpha] - 2026-12-26
### Corrigido e Restaurado
- **Atlas com sprite sheets fatiadas (`tools/pack_atlas.py`):** `crab_hull.png` (4 frames), `centipede_parts.png` (cabeça/corpo/cauda) e `kamikaze_drone.png` (2 frames) agora são fatiados antes de empacotar em `atlas.png` (38 frames, `2022×424`, 693 KB), junto com `crab_hook.png` e `aa_ruin.png`.
- **Caranguejo de Ferro (`bossCrabSystem.ts`):** restaurados 1200 HP, 4 frames animados, sombras no chão, torre superior independente (`crab_turret`) com recuo e **mira laser teleguiada**, rajada de 1 projétil pesado + 4 orbes, **investida propulsada** com corredor telegrafado e **gancho mecânico com corrente** que fisga, puxa e esmaga o jogador, além de explosões múltiplas na morte.
- **Centopeia Ácida (`bossCentipedeSystem.ts`):** restaurados 1100 HP, **12 segmentos articulados** (cabeça + 10 corpos com oscilação de pernas + cauda dupla), sombras individuais, gotas de ácido, **IA zigzag completa** (`STALK`, `SWOOP_TELEGRAPH` com linha verde, `ZIGZAG_LUNGE`, `COIL_LOOP`), hitbox multi-segmento com **crítico 1,25× na cabeça**, veneno corrosivo (4 DPS/5 s) e explosão em cadeia cabeça→cauda.
- **Vespa Kamikaze (`enemySystems.ts` / `enemyHelpers.ts`):** restaurados 2 frames, vibração na preparação, **curva Bézier telegrafada**, zonas de explosão AoE (núcleo 42 px / raio 142 px), dano com decaimento que atinge jogador, bosses (135 base) e outros drones em cadeia.
- **Torres AA (`entityLayer.ts` / `enemyVisuals.ts`):** restauradas **plataformas oceânicas** octogonais, ruínas fumegantes (`aa_ruin`), sprite `player_bomb` diminuindo em queda livre, fumaça/faíscas em 1/2 pip e **flash periférico cinema-3D** nos tiros que passam perto da câmera.
- **Áudio Web Audio (`audioEngine.ts`):** adicionado buffer de ruído e restaurados SFX específicos de todos os inimigos (lock da torre, canhão, dash, gancho, silvo/veneno da centopeia, drone e impactos).
- **Painel GM (QA):** reposicionado (`left: 42%`, `max-width: min(440px, 58vw)`) para não sobrepor o botão `H2 R` em `1280×720`.

## [0.1.0-alpha] - 2026-12-26
### Adicionado
- Repositório oficial de produção criado (`SeytaniR/foxwing-alliance`), mantendo `skybirds-prototype` intacto como referência.
- Governança obrigatória: `RULES.md`, `AGENTS.md`, `ARCHITECTURE.md` e `CHANGELOG.md`.
- Stack **TypeScript + Vite + PixiJS v8 (WebGL)** com flag de compilação `__GM_ENABLED__` (`VITE_GM_MODE`) para remover 100% do código GM no build de produção/APK.
- Sistema **ECS leve** (`src/core/ecs.ts`) e **Object Pools** (`src/core/pool.ts`) para inimigos, projéteis e partículas.
- **Mapa finito gigante (20 min em cruzeiro máximo — `390.000 × 390.000 px`)** com geração determinística de macro-mapa na tela de loading + renderização de chunks `256 px` com cache LRU.
- **Hero Pool inicial** com os 4 retratos recortados em PNG transparente (**Raposa — Lyra**, **Lobo — Fenrik**, **Águia — Aquila**, **Coruja — Vespera**) e estrutura pronta para habilidades 1 & 2, lore e árvore de upgrades.
- **23 módulos ilustrados em 7 encaixes** com pré-fusão (`spriteBaker.ts`), níveis estruturais e bordas de raridade no Hangar (**Verde / Azul / Roxa / Laranja / Vermelho**).
- **Atlas de sprites único** (`public/assets/sprites/atlas.png`, `2020×424`, 668 KB lossless) empacotando todos os 30 sprites via `tools/pack_atlas.py` (`assets_src/` separado do `public/`), reduzindo 30 requisições HTTP para apenas 1.
- **i18n** completo (`pt-BR` e `en-US`) sem strings hardcoded na UI.
- **Save IndexedDB** com **5 slots offline** + preferências de idioma, áudio, atalhos PC e layout de controles.
- **Base MMO futura** via `SimulationTransport` (`LocalTransport` + stub `RemoteTransport` pronto para VPS Oracle Free).
- **Tela inicial**, **Loading** (progresso combinado sprites + macro-mapa e tratamento de erro), **HUD minimalista adaptativo** (retrato/paisagem/desktop + *safe areas*), **arcos de vida/escudo/especial abaixo das naves**, controles em arco com **editor visual** e clique estilo *League of Legends* no PC + HUD de habilidades visível.
- **Pool de inimigos** integrada: Torres Antiaéreas (2 pips, auto-bombardeio, tiros 3D), Drones Kamikaze, Caranguejo de Ferro e Centopeia Ácida.
- **Modo GM isolado** (`src/gm/gmPanel.ts`) para QA rápido, 100% removido do bundle final de produção/APK (`npm run build`).
- **Deploy QA no GitHub Pages** (`gh-pages`) com build `npm run build:gm`, mantendo `npm run build` 100% livre de código GM para APKs.
