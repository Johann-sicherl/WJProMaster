# Mapa — Cofre, WJPDM, casca comum, publicação e página inicial

> Parte do mapa do código; o índice é `../SKILL.md`. Conferido por `scripts/teste-mapa.ts`.

| Pedido sobre… | Abrir primeiro | Especificação |
|---|---|---|
| Botão calculadora em todo campo numérico (todas as faces) | componente comum `src/comum/calculadora.ts` (`ligarCalculadora` explícito no painel `formulario.ts`, ⚙ e cotas no modelo; `instalarCalculadoras` automático em cada página; `data-sem-calculadora` tira) | `regras.md` §4 |
| Cofre: salvar, explorador, GO-OUT/GO-IN (janela do comentário), abrir com GO-OUT ou consulta, painel Cofre, faixa "Cofre:" | `src/comum/cofre.ts` (1 650 l) · regras puras `src/pdm/regras.ts` (`acoesDoCofre`, `modoDeAbrir`) · janela do Google `src/comum/drive.ts` (`pedidoUnico`) · Montagem por componente em `src/montagem/main.ts` (`acoesDeCofre`) | `regras/cofre.md` §5.1, `pdm.md` §10 |
| Cópias (aparelho, pasta, pendrive) e sincronia | `src/comum/repositorios.ts`, `src/pdm/sincronia.ts` | `regras/cofre.md` §5.2 |
| Zerar cofre (identidade nova) e Importar pasta/arquivos no WJPDM | identidade em `src/pdm/sincronia.ts` (`indiceZerado`, `escolherIdentidade`) → `zerarCofre` em `src/comum/cofre.ts`; plano puro `src/pdm/importar.ts` → interface em `src/pdm/main.ts` (`importarPasta`, `confirmarZerar`) | `regras/cofre.md` §5.2, `pdm.md` |
| Google Drive e login do Google (trava entre janelas, `login_hint`, "Conectar agora" explícito, motivo do erro, registro das aberturas) | `src/comum/drive.ts` (`pedirAcesso`, `textoDoErro`) · faixa em `src/comum/cofre.ts` (`faixaConexoes`) | `regras/cofre.md` §5.3 |
| WJPDM (app) | `src/pdm/main.ts`, regras puras `src/pdm/regras.ts` | `docs/global/pdm.md` |
| Casca comum dos apps (barra, faixa, janelas, desfazer, autosave) | `src/comum/casca.ts`, `icones.ts`, `armazem.ts`, `janelas.ts`; faixa rolável `faixaRolavel.ts`/`.css` | — |
| Arquivo grande passado entre páginas · diagnóstico do aparelho | `src/comum/transferir.ts`, `src/comum/diagnostico.ts` | — |
| Atualização/versão/offline | `src/comum/atualizacao.ts`, `public/sw.js`, `vite.config.ts` (plugin `offline`), `src/versao.d.ts` | `regras.md` §8 |
| Página inicial / ⚙ Configurações | `src/inicio/inicio.ts` | — |
| Integrações entre faces | — | `docs/global/integracoes.md` |
| Central de eficiência (aprimorar pedidos, conferir entregas, registro de custo e acerto) | — | `docs/global/central.md` · fila e prompts: `docs/global/fila-central.md` |
| Status geral do CAD / lacunas priorizadas | — | `docs/funcional/README.md`, `referencia-introducao.md`, `comparacao-comandos.md` (comando a comando × CAD de referência, contagens, 20 lacunas) |

| Teste | Cobre |
|---|---|
| `teste-pdm.ts`, `teste-sincronia.ts`, `teste-drive.ts` | regras do cofre, sincronia das cópias, Drive simulado |
| `teste-publicacao.ts` | grupos do CI cobrem a lista inteira e a prova recusa árvore diferente, falha e fork: `testes-grupos.ts` (+ `duracoes-testes.json`), `ci/prova-testes.mjs`, `.github/workflows/{verificar,testes,deploy}.yml` (tecnico.md, Testes e publicação no CI) |
| `teste-afetados.ts` | escolha dos testes afetados (`scripts/testes-afetados.ts`): importações, pastas lidas, núcleo de geometria inteiro, dúvida roda tudo |
