# Foxwing Alliance — Regras Obrigatórias de Produção

Qualquer desenvolvedor ou IA que trabalhar neste repositório **DEVE** seguir todas as regras abaixo sem exceção.

1. **Sem God Objects:** Cada módulo/classe/arquivo tem responsabilidade única e limite alvo de **≤ 300 linhas**. Se crescer além disso, divida em submódulos.
2. **Modular, ES6 & ECS:** Todo gameplay usa arquitetura **Entity-Component-System (ECS)** em **TypeScript / ES6 Modules** (`src/core/`). Renderização, entrada, UI e rede nunca misturam lógica de simulação.
3. **Layout Adaptativo Universal:** Suporte real a **mobile vertical (retrato)**, **mobile horizontal (paisagem)** e **desktop**, usando `viewport-fit=cover` e `env(safe-area-inset-*)`. Nada pode sobrepor ou ficar cortado.
4. **HUD Minimalista & Arco de Controles:**
   - Minimapa + coordenadas + engrenagem de configurações.
   - Joystick + arco nos cantos com **Boost**, **Dash**, **Especial** e **Habilidades 1 & 2**.
   - Controles editáveis nas configurações (posição/escala no mobile e atalhos no PC).
   - **Desktop:** clique do mouse direciona o avião estilo *League of Legends* (segue reto na direção do último clique — o avião nunca para no ar), tiro automático, teclas configuráveis e **HUD de habilidades visível na tela**.
5. **Arcos de Vida & Especial:** Barras de vida e especial em **formato de arco** abaixo das aeronaves (estilo *Steambirds Alliance*).
6. **Textos Flutuantes Discretos:** Por ser um *bullet-hell*, números/avisos de dano são pequenos, rápidos e translúcidos, sem poluir a tela.
7. **Internacionalização (i18n):** **Zero texto de interface hardcoded.** Toda string visível passa por `t('chave')` em `src/i18n/pt-BR.json` e `src/i18n/en-US.json`.
8. **Base Pronta para MMO Futuro:** Simulação de passo fixo (`FIXED_DT`), IDs numéricos de entidade, comandos serializáveis e adaptador `SimulationTransport` (`LocalTransport` vs `RemoteTransport`). **Offline e Online são módulos/contas separados** (progresso offline não é levado para o online).
9. **Mapa Finito Gigante (não infinito):** Mundo determinístico de escala **20 minutos de voo em linha reta** (`390.000 × 390.000` em cruzeiro máximo), construído em camadas leves no loading (macro-grid de biomas + ilhas/bases/POI) e renderizado por chunks com cache LRU perto da câmera.
10. **Tela Inicial Completa:** `Novo Jogo` (seleção de herói + slot), `Jogos Salvos` (**até 5 slots** em IndexedDB), `Modo Online` (separado / em preparação) e `Configurações`.
11. **Zero Sobreposição & Zero Corte:** Testar responsividade em pelo menos Desktop, Mobile Retrato e Mobile Paisagem antes de publicar.
12. **Object Pooling Obrigatório:** Todos os **inimigos**, **projéteis** e **partículas** utilizam pools reutilizáveis (`src/core/pool.ts`) para eliminar pausas de GC no mobile.
13. **Módulos Livres + Nível & Raridade:** Todos os módulos de avião estão disponíveis desde o início. Cada módulo possui `level` (sem teto inicial) e `rarity` — **somente a borda do item no Hangar muda de cor**:
    - **Comum:** Verde (`#3ecf6b`)
    - **Raro:** Azul (`#3aa0ff`)
    - **Épico:** Roxo (`#b266ff`)
    - **Lendário:** Laranja (`#ff9a2e`)
    - **Mítico:** Vermelho (`#ff3e4d`)
14. **Piloto Único & Árvore de Upgrades:** Hero Pool inicial com **Raposa, Lobo, Águia e Coruja**; estrutura pronta para habilidades 1 & 2 exclusivas, lore, nível de piloto e árvore de talentos.
15. **Governança & Changelog:** A cada turno/entrega de trabalho, **atualize `CHANGELOG.md`** e **incremente a versão SemVer** em `package.json`.
16. **Sem Botões de Debug para Jogador Final:** Nenhum botão de trocar clima, chefe, etc. na interface pública.
17. **Modo GM Estritamente Isolado:** Ferramentas de teste vivem exclusivamente em `src/gm/`, atrás da flag de compilação `__GM_ENABLED__` (`VITE_GM_MODE`). **O build de produção (`npm run build` / APK) remove 100% do código GM por tree-shaking.**

---

## Comandos Oficiais
- `npm run dev` — desenvolvimento local com GM ativo
- `npm run build` — **build de produção / APK (SEM GM)**
- `npm run build:gm` — build de teste (com GM ativo para QA)
- `npm run typecheck` — checagem estrita TypeScript
