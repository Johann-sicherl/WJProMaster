# Mapa — Esboço

> Parte do mapa do código; o índice é `../SKILL.md`. Conferido por `scripts/teste-mapa.ts`.

| Pedido sobre… | Abrir primeiro | Especificação |
|---|---|---|
| Esboço: ferramenta, encaixe, seleção, arrasto | `src/esboco/editor.ts` (2 800 l) | `docs/funcional/sketch.md` |
| Esboço: relações automáticas (H/V, colinear, paralela, perpendicular, coincidente ao soltar o arraste) | `src/esboco/relacoesAuto.ts` (puro) → chamado pelo `editor.ts`; chave em `PrefsCad.relacoesAuto` | `sketch.md` §2 |
| Esboço: entidades compostas, aparar, offset, espelhar | `src/esboco/operacoes.ts` + `geometria.ts` (aparar em convertida: `apararConvertida` em `externas.ts`) | `sketch.md` |
| Esboço: padrão linear "até a referência" (passo pela linha/aresta + offset, vínculo vivo) | `src/esboco/padraoAte.ts` (puro; chamado pelo `solver.ts` a cada resolução e por `operacoes.ts`) | `sketch.md` (padrão linear) |
| Esboço: Definir totalmente (relações e cotas que faltam) | `src/esboco/definirTotal.ts` (puro, em passos); painel `painelDefinir` em `src/esboco/painel.ts`; `aplicarDefinir` em `editor.ts`; teste `scripts/teste-definir-total.ts`, roteiro `scripts/roteiro-definir-total.cjs` | `sketch.md` §3 |
| Cotas/relações do esboço, solver | `src/esboco/cotas.ts`, `solver.ts` (PlaneGCS, `aplicarValorGradual`) · teclado-calculadora das cotas `src/ui/tecladoCota.ts` | `sketch.md` |
| Camada 3D do esboço, referencial do plano | `src/esboco/visual.ts`, `src/esboco/referencial.ts` | — |
| Painel do esboço (definição, opções) | `src/esboco/painel.ts` | `sketch.md` |
| Escala 1:1 / calibrar tela | `src/esboco/escalaReal.ts` | `sketch.md` §7 |
| Importar DXF como esboço (leitor ASCII, unidades, camadas, união das pontas, relatório) | `src/esboco/importarDxf.ts` (puro) → `editor.importarDxf` → `src/ui/importarDxf.ts` (janela) + `main.ts` (`escolherFonteDxf`, `importarDxfDe`, `aplicarDxfPendente`) | `sketch.md` |
| Converter entidades / interseção / silhueta / texto | `src/esboco/externas.ts`, `malhaPlano.ts`, `texto.ts`, `fontesTexto.ts`, `opentype.d.ts` | `sketch.md` |

| Teste | Cobre |
|---|---|
| `teste-cotas-livres.ts` | reorganizar cotas do esboço: arrasto livre do número e da linha (ímã 5 px, sem mínimo de passo, sem centralizar à força), só `texto` muda (valor, geometria e solver intactos), guardado no JSON, todos os tipos de cota |
| `teste-importar-dxf.ts` | importar DXF: leitor, unidades, camadas, origem, união de pontas, bojo, spline/elipse, relatório e extrusão no kernel |
| `teste-esboco.ts` | geometria e operações do esboço (inclui filete/chanfro em canto unido por Coincidente) |
| `teste-relacoes-auto.ts` | relações automáticas do esboço: candidatas, sem redundância/conflito, arrastar e soltar |
