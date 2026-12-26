# Arquitetura — Foxwing Alliance (`v0.1.0-alpha`)

```text
src/
├── main.ts                 # Bootstrap enxuto (conecta menus, renderer, engine, UI, GM condicional)
├── core/
│   ├── ecs.ts              # World ECS leve (IDs numéricos, queries por componente)
│   ├── pool.ts             # ObjectPool genérico para inimigos, projéteis e partículas
│   ├── math.ts             # Ângulos, clamp, lerp, distâncias
│   ├── noise.ts            # Simplex/FBM determinístico (sem alocações por pixel)
│   ├── worldGen.ts         # Macro-mapa finito de 20 min (390.000 x 390.000 px) + biomas
│   ├── simulation.ts       # Simulação fixed-timestep desacoplada da renderização
│   └── netAdapter.ts       # Interface SimulationTransport (LocalTransport vs stub MMO Oracle VPS)
├── data/
│   ├── balance.ts          # Constantes e fórmulas únicas de escala/nível/raridade/dano
│   ├── biomes.ts           # Paletas e propriedades dos biomas
│   ├── heroes.ts           # Hero Pool (Raposa, Lobo, Águia, Coruja)
│   ├── modules.ts          # 23 módulos nos 7 encaixes + raridades + HULL_SOCKETS
│   ├── enemies.ts          # Catálogo da Colmeia Mecânica (Torres AA, Drones, Caranguejo, Centopeia)
│   └── pilotTree.ts        # Estrutura da árvore de upgrades do piloto
├── i18n/
│   ├── index.ts            # Loader simples t(key, vars?) com fallback e evento de troca
│   ├── pt-BR.json          # Português do Brasil
│   └── en-US.json          # English
├── storage/
│   └── saveDb.ts           # IndexedDB (até 5 slots offline + settings + schema versionado)
├── render/
│   ├── pixiRenderer.ts     # WebGL PixiJS v8 + câmera + layers + resize adaptativo
│   ├── terrainLayer.ts     # Chunks 256px sob demanda com cache LRU (sem estourar RAM)
│   ├── spriteBaker.ts      # Pré-fusão dos módulos da nave em 1 textura + sombra + overlays
│   ├── entityLayer.ts      # Renderização das entidades ECS (naves, chefes, torres, projéteis)
│   ├── arcBars.ts          # Arcos de vida/escudo/especial abaixo das naves + pips terrestres
│   ├── fxLayer.ts          # Explosões, raios, fumaça e textos flutuantes discretos
│   └── audioEngine.ts      # Web Audio procedural (propulsão, armas, impactos, bombas)
├── input/
│   └── inputManager.ts     # Toque mobile (joystick + botões) + PC (clique estilo LoL + teclas remapeáveis)
├── ui/
│   ├── styles.css          # Tema dieselpunk latão/azul + safe-areas + responsivo 3 modos
│   ├── mainMenu.ts         # Novo Jogo (com seleção de herói), Jogos Salvos (5 slots), Online, Config
│   ├── loadingScreen.ts    # Tela de loading da geração do macro-mapa
│   ├── hud.ts              # HUD minimalista, coordenadas, engrenagem, arcos de botões (mobile & PC)
│   ├── minimap.ts          # Radar circular desenhado dos chunks já cacheados
│   ├── hangarModal.ts      # Hangar modular 2x2 com bordas de raridade e prévia ao vivo
│   ├── settingsModal.ts    # Idioma, som, teclas PC, abrir editor de controles mobile
│   └── controlEditor.ts    # Editor drag/escala dos controles em arco
└── gm/
    └── gmPanel.ts          # Painel GM isolado — REMOVIDO 100% no build de produção/APK
```

## Separando Offline vs Online (MMO na Oracle VPS Free)
- O núcleo `src/core/simulation.ts` não acessa DOM, `window`, PixiJS nem IndexedDB.
- No **Offline**, `LocalTransport` executa o tick fixo no cliente e salva em IndexedDB (5 slots).
- No **Online (futuro)**, o mesmo `core/` rodará em Node.js na **VPS Oracle Free** validando tudo de forma autoritativa; o cliente envia apenas `InputCommand` e recebe snapshots, com contas totalmente separadas do offline.
