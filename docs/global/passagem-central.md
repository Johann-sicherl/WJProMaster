# Passagem da central (02/12/2026)

Conversa anterior parou por teto de 200 mil tokens (regra 12 do `CLAUDE.md`). Ramo de trabalho: `claude/central-escopo-slicer` (WIP já enviado).

## Em andamento neste ramo (sem PR ainda; `pnpm check` verde, falta `pnpm teste` e `pnpm build`)
1. **Régua e Escala 1:1 da peça na aba Avaliar** (comandos `regua` e `escala3d` em `src/comandos.ts` + `comandoAvaliar` em `src/main.ts`); a Régua saiu do grupo Escala 1:1 da aba Sketch. Testado no tablet (botões, pressionado, zoom 4,6541): ok.
2. **Botão "Só o modelo"** (canto superior direito da vista, só com a Escala 1:1 da peça ligada): recolhe topo, comandos, abas, árvore, vistas e rodapé. Código em `sincronizarSoModelo` (`src/main.ts`), CSS `body.so-modelo` (`src/style.css`), ícones `maximizar`/`recolher` (`src/icones.ts`). **Falta testar no navegador (tablet) e atualizar mapa/docs.**
3. **Slider "arrastar as features" mais fino no tablet**: NÃO identificado com certeza. A barra de retrocesso (`.barra-retrocesso`, `src/main.ts` ~3242) mede só 4 px no tablet. Pedir ao Johann uma captura do que está grosso antes de mexer.

## Depois
- Publicar: `pnpm check && pnpm teste && pnpm build` → PR para `main` → CI verde → merge (`gh api` REST) → deploy conferido. PR da régua (#169) e L2 (#168) já estão no ar.
- Pendências do Johann: filamento PLA (P1S/Kobra 3/ambas; preço R$ 20 ou 120/kg), % da janela de 5 h e da semana, perfis "Calibrado Letras", permissões `create_trigger`/`delete_trigger`/`archive_session` (tarefa agendada antiga `trig_011jFrUZiHNAGXFKD3qUzgYv` e central antiga `session_01MWdNyiMAKKrWKZaykxQCXb` ainda abertas), L3 do WJSlicer3D.
- Esta sessão (profundidade 8/8) não consegue criar conversas: abrir a nova pelo app.
