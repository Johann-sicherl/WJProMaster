# Passagem da 64ª central (31/12/2026)

- **Entregue:** PR #249 (merge aae01c3, publicação 243): mapa curto, `pnpm teste:afetados`, "Teste de tela". Decisão, travas e tabela
  de comparação das 5 entregas: `regras.md` ("Método de trabalho" item 6; §1 itens 6, 9 e 14). Preencher a tabela a cada entrega.
- **Só no ramo `claude/central-45`:** esta passagem e a linha do #249 na tabela; saem no próximo lote.
- **Limites medidos:** mudança na Aeronave alcança 93 testes, porque `src/kernel/regenerar.ts` importa tudo. Testes que já abrem vários
  processos disputam os núcleos quando rodam em paralelo.
- **Abas da faixa no tablet têm 36 px** (regra: 44 px). Fora do teste de tela até o Johann decidir.
- **Pausa da Aeronave continua** até ele mandar; ordem na volta: E11a parte 5 (aileron), dobradiças, winglet.
- **Sem resposta dele:** chapa metálica antes ou depois da Aeronave (e a tabela da dobradeira); limpeza de ~240 linhas repetidas; falha
  vista no código, não reproduzida: `abrirPopover` e `mostrarBarra` de `src/main.ts` põem o rótulo em `innerHTML`, e um nome com "<"
  pode sair cortado (`src/ui/basico.ts` já usa `textContent`).
- **Contexto:** a 64ª passou do teto (219 mil) por medir só no fim. Medir a cada etapa, não a cada resposta.
