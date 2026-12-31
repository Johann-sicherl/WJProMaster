# Mapa — Peça: comandos, kernel, medidas e tela

> Parte do mapa do código; o índice é `../SKILL.md`. Conferido por `scripts/teste-mapa.ts`.

| Pedido sobre… | Abrir primeiro | Especificação |
|---|---|---|
| Comando de Features (extrusão, filete, padrão, furo…) | `src/ui/esquemas.ts` (painel campo a campo) → `src/kernel/regenerar.ts` (geometria, 3 000 l) → `src/model.ts` (tipo do recurso) | `docs/funcional/features.md` |
| Modelar/remodelar uma peça do Johann a partir de STL, foto ou anúncio | `docs/global/modelagem-wjcad.md` (sem mexer em `src/`; script gerador no scratchpad, formato em `src/model.ts`) | `modelagem-wjcad.md` |
| Varredura / loft / curvas 3D / recursos do menu Inserir | `src/kernel/varredura.ts`, `loft.ts`, `curvas.ts`, `recursosExtras.ts` | `features.md` §13, §15 |
| Furo assistido (tabelas ISO) | `src/kernel/furos.ts` | `features.md` |
| Edição direta (mover/excluir/substituir face) | `src/kernel/edicaoDireta.ts` | `features.md` §18 |
| Cotas do recurso no modelo (duplo clique no corpo, na face ou na árvore), lugar de reserva e valor aceito | lugar puro `src/cotasRecurso.ts` (`lugarDasCotas`) · limites do campo `limitesDoCampo`/`valorAceito` em `src/ui/esquemas.ts` · `rotulosDoRecurso` em `src/main.ts` · faces por recurso (Mover corpo/Escala levam as faces junto: `transportar`) `src/kernel/facesRecurso.ts` | `features.md` §0 |
| Régua em escala real (ponteiros de início e fim) | `src/ui/regua.ts` (interface) + `src/ui/reguaCalculo.ts` (contas) → ligada em `src/main.ts` (comandos `regua` e `escala3d`, via `comandoAvaliar`; botão "Só o modelo" = `sincronizarSoModelo`, CSS `body.so-modelo` em `style.css`, ícones `maximizar`/`recolher` em `icones.ts`) e `src/comandos.ts` (aba Avaliar, grupo 4); usa a calibração de `escalaReal.ts` | `sketch.md` §7 |
| Atalhos de teclado do perfil Computador (mesmos do CAD de referência; tabela, lista da janela "Atalhos", dica dos botões) | `src/ui/atalhosCad.ts` (tabela pura) → ligada em `src/main.ts` (`atalhoComputador`, `executarAtalho`, `dicaAtalho`, `mostrarAtalhos`); só `body.disp-computador` | `docs/funcional/comparacao-comandos.md`, `regras.md` §3 |
| Chapa metálica, planificar, DXF | `src/kernel/chapa.ts`, `src/kernel/dxf.ts` | `docs/funcional/chapa.md` |
| Avaliar (medir, massa, seção, análises) | `src/kernel/avaliar.ts` (exato) · `src/analises.ts` (sobre a malha) | `docs/funcional/avaliar.md` |
| Imagens → modelo 3D (fotos das vistas, casco visual) | `src/imagem3d/casco.ts` (silhueta, medidas, escultura, superfície, STL), `worker.ts`, `main.ts`, `imagem3d.css` · página `cad/imagem3d/` | `docs/global/cad.md` §5 |
| Importar STEP/STL, cores do STEP | `src/kernel/importar.ts`, `stl.ts`, `coresStep.ts`, `coresImportadas.ts` | `CLAUDE.md` (Modelo) |
| Seleção de faces/arestas, referências persistentes | `src/kernel/topologia.ts` (`acharFace`/`acharAresta`: nome primeiro, assinatura de reserva), `facesRecurso.ts` · nomes persistentes pela história (recurso + entidade do esboço, início/fim; aresta = par de faces) `src/kernel/nomes.ts` · esboço que acompanha a peça na reconstrução: `acompanharExternas` em `regenerar.ts` → `aplicarAtualizacoes` em `src/main.ts` | `features.md` §0 |
| Vista 3D, câmera, mouse/toque no modelo | `src/viewport.ts` (1 600 l) | `regras.md` §3 |
| ⚙ Configurações do WJCAD (Peça, Montagem, Desenho): seções, opções do aparelho, roda do mouse | tela `src/ui/configuracoesCad.ts` (itens por seção) · preferências puras e contas do zoom `src/ui/preferenciasCad.ts` (`jlscad:interface`) | `regras/wjcad.md` §6 |
| Peça: barra, árvore, menus, atalhos, abrir/salvar | `src/main.ts` (5 000 l — sempre buscar por `grep -n`) | `regras.md` §4 |
| Abas e botões de comando | `src/comandos.ts` · ícones `src/icones.ts` | — |
| Painel de comando ✓/✕ genérico | `src/ui/formulario.ts` | — |
| Caixa de seleção ativa (rosa) ao abrir o comando e ao encher uma caixa de um item só | regra pura `src/ui/caixasSelecao.ts` (`camposDeSelecao`, `campoInicial`, `proximoCampo`) → `abrirComando`/`adicionarAoCampo` em `src/main.ts`; caixas com valor de fábrica: `comPadrao` em `criarRecurso` | `features.md` §0 |
| Barra de status da Peça: "Distância X mm" (faces planas paralelas) ou "Ângulo X°" (não paralelas) | `src/distanciaFaces.ts` (puro; também `textoAnguloPrincipal` da janela "Propriedades de seção") → `atualizarStatus` em `src/main.ts` | `regras/wjcad.md` §6 |
| Filete/Chanfro: barra de seleção rápida (arestas da face, do recurso, côncavas/convexas) | escolha pura sobre a malha `src/selecaoArestas.ts` → `preparoSelecaoRapida`/`mostrarSelecaoRapida` em `src/main.ts` | `features.md` §7 |
| Aparência (cor) | `src/aparencia.ts`, `src/ui/editorCor.ts` | `regras/wjcad.md` §6 |
| Configurações / equações / pai-filho | `src/configuracoes.ts`, `src/equacoes.ts`, `src/dependencias.ts`; globo nas cotas/campos ligados a variável global: `src/globais.ts` (puro) | `sketch.md` §4 |
| Booleana de sólido e consulta de distância sem prender memória do kernel | `src/kernel/booleanas.ts` (`unirSolidos`, `cortarSolido`, `comumSolidos`, `soltar`), `src/kernel/consulta.ts` (`ConsultaDistancia`); testes `scripts/teste-memoria-kernel.ts` e `scripts/teste-booleanas.ts` (faces curvas: conferência e novas tentativas) | `tecnico.md` (armadilhas da memória e da simplificação) |
| Casca (Shell): geometria e conferência da parede | `src/kernel/casca.ts` (chamado pelo caso `casca` de `regenerar.ts`); teste `scripts/teste-casca.ts` | `docs/funcional/features.md` §10 |
| Kernel/worker, mensagens entre UI e kernel | `src/kernel/worker.ts`, `src/kernel/cliente.ts` (fila: uma reconstrução no worker, a mais nova substitui a que espera; mesmo estado reaproveitado no ✓; prévia vermelha numa 2ª mensagem) | — |
| Desempenho da reconstrução (toque → prévia, ✓ → peça) | marcas de tempo `src/comum/medicao.ts` (`marcar`; `window.__cad.kernel()`) · etapas do kernel em `ResultadoRegeneracao.etapas` · materiais fixos e `aquecerShaders` em `src/viewport.ts` · `scripts/teste-desempenho.ts` + `scripts/roteiro-desempenho.cjs` | `features.md` §0 |

| Teste | Cobre |
|---|---|
| `teste-kernel.ts`, `teste-recursos.ts` | regeneração, features, chapa (kernel em Node); mesclar face com face, folga com aviso, origem fixa do plano e a TAMPA_JANELA real (`scripts/modelos/tampa-janela.wjcad`) |
| `teste-memoria-kernel.ts` | A mesma reconstrução repetida não prende memória do wasm (corte, fusão, combinar, dividir, padrões de 50, vários recursos); volume, faces e nomes conferidos |
| `teste-booleanas.ts` | União, corte e comum com esfera, toro, cilindro e cone contra a fórmula da lente e integral própria; entradas intactas, malha com borda, recursos da Peça |
| `teste-casca.ts` | Casca: parede que não cabe é recusada com o motivo (o kernel devolvia a peça cheia calado); caixa, nervura fina, para fora, fechada e asa |
| `teste-dividir.ts` | Dividir com regiões ("S" cortado 3 vezes: escolher regiões → mover corpo → esboço na face do corte → extrusão até a face com mesclar → 1 corpo), STL sólido e corpo de malha |
| `teste-desempenho.ts` | Caixa 60×60 do Johann: filete R6 (verticais e bordas de cima) e chanfro abaixo do limite (folga para o CI), prévia em duas partes igual à calculada junto, e o cliente do kernel com Worker simulado (fila com a mais nova, ✓ reaproveitando a prévia pronta ou em voo, medir na ordem, erro não trava) |
| `teste-distancia-faces.ts` (+ `roteiro-distancia-faces.cjs`, tablet) | distância entre faces planas paralelas e ângulo das não paralelas (opostas, mesmo sentido, coplanares = 0, perpendiculares, 0,01°) e texto pt-BR da barra de status |
| `teste-selecao-arestas.ts` | caixa ativa nos esquemas reais (Filete, Chanfro, Plano, Espelhar, Padrões, Furo) e seleção rápida sobre peças do kernel: caixa, bolsão do Corte (8 côncavas), furo passante, bordas tangentes do filete |
| `teste-nomes.ts` | nomes persistentes: filete nas mesmas arestas depois de mudar as cotas, rasgo na borda que continua rasgo (cota e Colinear com a aresta), migração de referência antiga, aviso de referência perdida, STEP pela assinatura, linha sobre a aresta da peça |
| `teste-cotas-recurso.ts` | cotas do recurso no modelo: todo recurso com valores tem lugar (faces ou reserva), faces continuam da extrusão depois de Mover corpo/Escala, valor aceito conforme o painel (ΔX negativo), linha sobre a aresta externa (Colinear, sem redundância) |
| `teste-importar.ts` | STEP/STL, montagem STEP |
| `teste-imagem3d.ts` | gerador imagens → 3D (silhueta, medidas, casco, faces, STL) |
| `teste-medida-volume.ts` | medida única de volume, centro e inércia (`propriedadesVolume`): extrusão, loft, revolução e Asa em NACA 0006/0009/2412 contra a fórmula (≤ 0,1 %), Asa com extrusão, revolução, spline e furo; reconstrução = painel = corpos; peça comum igual à medida padrão; tempo com 40 painéis |
| `afericao-frente-5.ts` | aferição independente de geometria e massa (`docs/global/afericao/frente-5.md`): interferência, Medir, massa da montagem, seções e sólidos contra solução fechada, pelo worker real; `REPROVADOS` = erros do app conhecidos, não derrubam; `--tabela` mostra tudo |
| `teste-regua.ts` | régua em escala real: px↔mm (100 mm = 465,41 px no TCL TAB A1 Plus), arredondamento 0,1 / 1 mm, leitura em mm e cm, traços (1 mm, 5 mm, cm; tela apertada só 5/10 mm) |
| `teste-atalhos.ts` | atalhos do computador: tabela sem tecla repetida, comandos existentes e sem "em breve", leitura da combinação (Alt pela tecla física, Caps, Ctrl+Espaço), conflitos resolvidos (S/K, O/Shift+O, E, Ctrl+Shift+Z), lista da janela, sem nome de terceiros |
| `teste-escala3d.ts` | Escala real 1:1 na vista 3D: px por mm × zoom da câmera ortográfica (cubo de 50 mm, TCL TAB A1 Plus pela ficha, retrato × paisagem) |
| `teste-globais.ts` | cotas/campos ligados a variável global: dependência, usos, plano de edição, mudar a global pela cota, desvincular |
| `teste-configuracoes.ts` | preferências do WJCAD: passo e sentido do zoom da roda (vista 3D e folha do Desenho) |
