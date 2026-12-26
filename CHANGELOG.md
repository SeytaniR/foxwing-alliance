# Changelog

Todas as mudanças relevantes em **Foxwing Alliance** são registradas aqui seguindo [SemVer](https://semver.org/).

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
