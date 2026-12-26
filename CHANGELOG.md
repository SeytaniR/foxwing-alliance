# Changelog

Todas as mudanças relevantes em **Foxwing Alliance** são registradas aqui seguindo [SemVer](https://semver.org/).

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
- **CI/CD GitHub Pages** (`.github/workflows/pages.yml`) com `typecheck`, auditoria automática anti-vazamento do GM no build de produção e deploy do build QA (`npm run build:gm`).
