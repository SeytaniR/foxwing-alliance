# AGENTS.md — Instruções para IAs

Leia **[RULES.md](./RULES.md)** e **[ARCHITECTURE.md](./ARCHITECTURE.md)** antes de editar qualquer arquivo.

Checklist obrigatório por turno de trabalho:
1. Respeite o limite de **≤ 300 linhas por arquivo** (sem *god objects*).
2. Adicione strings visíveis **sempre** em `src/i18n/pt-BR.json` **e** `src/i18n/en-US.json`.
3. Coloque ferramentas de teste **apenas** em `src/gm/` dentro de guarda `if (__GM_ENABLED__)`.
4. Rode `npm run typecheck`, `npm run build` (verificando ausência de GM no bundle final) e `npm run build:gm` se publicar para QA.
5. Registre mudanças em **[CHANGELOG.md](./CHANGELOG.md)** e atualize `version` em `package.json`.
