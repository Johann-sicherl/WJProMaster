---
name: wjpromaster-mapa
description: Mapa do código do WJProMaster (WJCAD, WJPDM, WJPlan, WJWrite, WJApresentation, WJCronProject, WJERP, WJTaskPlan, WJVideoMaker, WJCalcEng, WJGoldDiamond, WJFlow) — qual arquivo abrir para cada tipo de tarefa, onde está cada motor e teste, como validar no tablet e publicar. Usar ANTES de procurar com grep/find em qualquer tarefa de código ou documentação deste repositório, para ir direto aos arquivos certos e gastar menos contexto.
---

# Mapa do WJProMaster (índice curto; consultar antes de explorar)

**Como usar:** ache o assunto aqui, abra o arquivo de detalhes dele em `.claude/skills/wjpromaster-mapa/mapa/` (arquivo por
arquivo, especificação e testes) e leia só o trecho necessário do código (`grep -n` + `sed -n a,bp`). Antes de mexer em
código, ler `mapa/armadilhas.md`. Regras: `docs/global/regras.md` até o fim dos índices e as seções que eles apontarem.
Stack, tabela das faces, roteiro e decisões técnicas: `tecnico.md` (só a seção da tarefa).

**Manter vivo no mesmo PR:** arquivo criado, renomeado ou removido → linha no arquivo do assunto em `mapa/`; assunto novo → linha
aqui; armadilha → `mapa/armadilhas.md`; decisão técnica ou fase entregue → `tecnico.md`; decisão do Johann → regras.
Este índice entra inteiro no início da sessão, e o sistema corta saída acima de 10.000 caracteres: `scripts/teste-mapa.ts`
reprova índice acima de 9.500 bytes e arquivo de `src/` ou teste fora do mapa. Detalhe não entra aqui.

## 1. Onde mexer, por assunto

| Assunto | Começar por | Detalhes |
|---|---|---|
| Comandos da Peça (extrusão, filete, chanfro, casca, furo, padrão, varredura, loft, dividir, edição direta) | `src/ui/esquemas.ts` → `src/kernel/regenerar.ts` → `src/model.ts` | `mapa/peca.md` |
| Chapa metálica, planificar, DXF; importar STEP/STL; imagens → 3D | `src/kernel/chapa.ts`, `src/kernel/dxf.ts`, `src/kernel/importar.ts`, `src/imagem3d/` | `mapa/peca.md` |
| Tela da Peça: barra, árvore, atalhos, seleção, vista 3D, régua, cotas do recurso, configurações, equações | `src/main.ts`, `src/viewport.ts`, `src/comandos.ts`, `src/ui/` | `mapa/peca.md` |
| Medir, massa, análises; worker do kernel; desempenho da reconstrução | `src/kernel/avaliar.ts`, `src/kernel/worker.ts`, `src/kernel/cliente.ts` | `mapa/peca.md` |
| Esboço: ferramentas, relações, cotas, solver, converter, texto, importar DXF | `src/esboco/editor.ts`, `src/esboco/solver.ts` | `mapa/esboco.md` |
| Montagem; Desenho (folha, vistas, cotas) | `src/montagem/main.ts`, `src/desenho/main.ts` | `mapa/montagem-desenho.md` |
| Biblioteca de fixação; engrenagens | `src/biblioteca/` | `mapa/montagem-desenho.md` |
| Perfis aerodinâmicos, polares, escolha pela missão, Asa, malha de vórtices | `src/aerofolios/`, `src/kernel/` | `mapa/asa-perfis.md` |
| Superfícies móveis (aileron, flap, fenda) e winglet | `src/aeronave/superficies.ts` | `mapa/asa-perfis.md` |
| Aeronave: grupo, painel, arraste, fuselagem, carenagem, união, assistente, CG e CP | `src/aeronave/` | `mapa/aeronave.md` |
| Estrutura da Aeronave: nervuras, cavernas, partes para imprimir, luva, junta, longarina, amparos | `src/aeronave/estrutura/`, `src/kernel/estrutura.ts` | `mapa/estrutura.md` |
| Componentes de aeromodelo (servo, motor, ESC, bateria, hélice…) e conjunto de comando | `src/componentes/` | `mapa/componentes.md` |
| Cofre, GO-OUT/GO-IN, sincronia, Drive, login do Google, WJPDM | `src/comum/cofre.ts`, `src/pdm/` | `mapa/comum.md` |
| Casca comum dos apps, calculadora de campo, versão e offline, página inicial | `src/comum/`, `src/inicio/inicio.ts` | `mapa/comum.md` |
| Integrações entre faces, central, estado geral do CAD | `docs/global/integracoes.md`, `docs/funcional/README.md` | `mapa/comum.md` |
| WJPlan, WJWrite, WJApresentation, WJCronProject, WJERP, WJTaskPlan | `src/planilha/`, `src/documento/`, `src/apresentacao/`, `src/cronograma/`, `src/erp/`, `src/tarefas/` | `mapa/faces.md` |
| WJVideoMaker, WJCalcEng, WJGoldDiamond, WJSlicer3D, WJFlow | `src/video/`, `src/calceng/`, `src/joia/`, `src/slicer/`, `src/flow/` | `mapa/faces.md` |
| Roteiros de navegador (Playwright), estresse, testes gerais | `scripts/` | `mapa/testes.md` |

## 2. Testes

Um só: `pnpm exec tsx scripts/teste-<x>.ts` (enquanto trabalha; o que cada um cobre está no arquivo do assunto). Antes do commit:
`pnpm teste:afetados` (só os que a mudança alcança; `src/kernel` = todos os de geometria; dúvida = todos; `--listar` só mostra).
A suíte inteira (`pnpm teste`, Node, sem DOM) é obrigatória no "Verificar PR".

## 3. Validar no navegador (tablet simulado)

1. `pnpm dev --port 5199 --strictPort` em segundo plano (início em `/`, WJCAD em `/cad/`, demais em `/<pagina>/`).
2. Playwright do ambiente (`require("playwright")`, `chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] })`):
   viewport 1280×800, `hasTouch: true`, `isMobile: true`, e antes de abrir
   `localStorage.setItem("jlscad:interface", JSON.stringify({ dispositivo: "tablet", caixaFlutuante: false }))`.
3. Modelo pronto: `scripts/roteiro-ui.cjs [computador|tablet|celular]` (localizadores da faixa/abas, espera do
   "Reconstruindo", leitura do volume no rodapé). Na Peça, `window.__cad.doc()` expõe o documento.
4. Conferência rápida de Peça, Montagem e Desenho (sobe o servidor sozinha): `NODE_PATH=$(npm root -g) node scripts/tela-tablet.cjs [pasta]`.
   Roda também em cada PR ("Teste de tela", não barra o merge). Não substitui o roteiro da entrega.
5. Capturas para o Johann: `deviceScaleFactor: 2`; capturas só para conferência: 1.

## 4. Publicar (regra 6) — sequência sem pausa

`git fetch origin main` + mesclar `origin/main` no ramo (outras sessões publicam ao mesmo tempo, `regras.md`
regra 16) → `pnpm check && pnpm teste:afetados && pnpm build` → commit em português → `git push -u origin <branch>` →
PR para `main` (ferramentas `mcp__github__*`) → esperar **"Verificar PR"** verde (`verificar.yml`: check,
teste em grupos paralelos, build sobre o PR juntado com o `main`) → corrigir → merge **pelo número devolvido ao criar o PR**, com
`expectedHeadSha` → acompanhar `deploy.yml` → conferir `https://johann-sicherl.github.io/WJProMaster/`.
