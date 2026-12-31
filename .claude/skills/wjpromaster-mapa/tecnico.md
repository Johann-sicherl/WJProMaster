# WJProMaster — detalhes técnicos e decisões (movido do CLAUDE.md em 07/11/2026)

> Lido sob demanda (skill `wjpromaster-mapa`). Regras e decisões vigentes: `docs/global/regras.md` (núcleo) e `docs/global/regras/`.
> Texto original do `CLAUDE.md`, sem cortes. Mudou algo técnico: atualizar aqui no mesmo PR.

## Objetivo

CAD paramétrico **próprio e simplificado** para rodar em **tablet Android** (navegador Chrome / PWA).
O fluxo de trabalho de CADs paramétricos comerciais serve de **inspiração funcional**
(esboço → feature → árvore de histórico), mas **nada é copiado**:

- Proibido: código, ícones, logos, cores de marca, nomes registrados (ex.: "FeatureManager",
  "CommandManager", "SOLIDWORKS"), formatos proprietários (.sldprt/.sldasm) e engenharia reversa.
- Permitido: conceitos genéricos de CAD (abas de comando, árvore de features, planos de referência,
  tríade de eixos, cotas e relações de esboço, chapa metálica com fator K).
- Ícones são desenhados por nós (SVG próprio). Nomes da UI são nossos, em português.
- Não versionar arquivos de instalação nem arquivos de terceiros.

## Stack atual (v0.1, já funcionando)

- Vite + TypeScript, sem framework de UI (DOM puro)
- Kernel B-Rep: OpenCascade via `replicad` + `replicad-opencascadejs`, rodando em Web Worker
  (`src/kernel/worker.ts`); lógica pura em `src/kernel/regenerar.ts` (testável em Node)
- Esboço (`src/esboco/`): solver PlaneGCS via `@salusoft89/planegcs` (WASM, LGPL) na thread da UI
  (resposta imediata ao arrastar); geometria/operações puras e testadas em `scripts/teste-esboco.ts`
- Visualização: Three.js (`src/viewport.ts`), **Y para cima** (Frontal = XY, Superior = XZ, Lateral = YZ;
  isométrica de (1, 1, 1)), render só quando algo muda. Arquivos até a versão 2 (Z para cima) são
  migrados ao abrir (`validarDocumento`)
- Modelo: lista de features serializada em JSON (`.wjcad`; abre `.jlscad` e `.cadt` antigos), em `src/model.ts`.
  **Importar STEP/STL**: abrir um `.step/.stp/.stl` cria peça com o recurso `importado` (arquivo em base64 no
  `.wjcad`, lido no kernel com `STEPControl_Reader`/`StlAPI_Reader` + costura; fica fora das fotografias do desfazer;
  STL acima de 10 000 triângulos = **corpo de malha** só exibido, `malha: true`, lido em `src/kernel/stl.ts`; ao abrir STL
  grande a janela "STL grande" oferece **simplificar** (`simplificarStl`, no worker) para virar sólido editável. Conteúdo importado
  > 1 MB vai ao kernel **uma vez** (depois só a assinatura, `PREFIXO_ENVIADO`; o kernel pede de novo se descartou).
  Listar faces/arestas de sólidos grandes: `listarTopo` (linear), não `forma.faces/edges` do replicad (quadrático)).
  **Montagem STEP** → `.wjasm` (`src/kernel/importar.ts` separa sólidos/instâncias; nomes pelo texto em
  `src/montagem/step.ts`; teste `scripts/teste-importar.ts`); a Peça repassa o arquivo à Montagem (`#importar-step`).
  **Montagem → Editar peça / cotas** (`docs/funcional/montagem.md` §2.12): cotas dos componentes editáveis na
  montagem (`src/montagem/cotas.ts`), Peça em contexto com a montagem transparente (`src/montagem/contexto.ts`,
  `cad/#editar-contexto`) e referências a outros componentes (`ctx` nas `Referencia`, marca "->" na árvore).
  **Edição direta** (Features → Edição direta ▾: Mover / Excluir / Substituir face, `src/kernel/edicaoDireta.ts`,
  `docs/funcional/features.md` §18): edita corpos sem árvore (STEP/STL); sem defeaturing no build, só casos garantidos
- **Ambientes do WJCAD**: Peça em `cad/` (`src/main.ts`), **Montagem** em `cad/montagem/` (`src/montagem/`:
  modelo, cena junta, solver de posicionamentos, testados em `scripts/teste-montagem.ts`) e **Desenho** em
  `cad/desenho/` (`src/desenho/`: folha ABNT em SVG, vistas por projeção HLR no kernel em
  `src/kernel/projecao.ts`, testadas em `scripts/teste-desenho.ts`). Mesma interface (barra, faixa, árvore, painel de comando; peças comuns em
  `src/ui/basico.ts`). Arquivos `.wjasm`/`.wjdrw` no cofre (apps `asm`/`drw`); ao salvar, montagem e desenho gravam a
  tabela `referencias` do WJPDM (tipos `componente` e `desenho`). Especificação em `docs/funcional/montagem.md` e `desenho.md`.
- **Várias páginas** (Vite multi-page): `index.html` = **início do WJProMaster** (caixas de cada software,
  `src/inicio/`, leve: sem Three.js nem kernel; **⚙ Configurações do WJProMaster** no topo = perfil do dispositivo e
  cópias de todos os apps, `abrirCopias(…, mestre)` carregado só no toque), `cad/index.html` = **WJCAD** (`src/main.ts`) e uma página
  por face (seção "Outras faces"). O logo de cada app volta ao início. Em desenvolvimento: `/` é o início,
  `/cad/` é o WJCAD. Página nova: entrada em `vite.config.ts` (`rollupOptions.input`), em `PAGINAS` do
  `public/sw.js` e caixa em `src/inicio/inicio.ts`.
- PWA (manifest + `public/sw.js`). Hospedagem **em uso: GitHub Pages**
  (`https://johann-sicherl.github.io/WJProMaster/`; o GitHub Actions `.github/workflows/deploy.yml` roda
  check/teste/build e publica a cada merge no `main`). O kernel usa o build de **uma thread**
  (`replicad_single`), então não precisa de `crossOriginIsolated`. **Cloudflare Pages** fica para depois
  (kernel com várias threads via COOP/COEP em `public/_headers`, e servidor da G5); atenção: COOP
  `same-origin` quebra a janela de login do Google (Drive) — usar `same-origin-allow-popups` nesse dia.
  Origem autorizada no cliente OAuth do Google: `https://johann-sicherl.github.io`.
- Unidade: **mm** (sistema MMGS)

Gerenciador de pacotes: **pnpm** (não usar npm; segurança em `pnpm-workspace.yaml`:
scripts de instalação bloqueados exceto `onlyBuiltDependencies`, `minimumReleaseAge` de 3 dias).
Nova dependência só com justificativa, de projeto conhecido, e revisando o `pnpm-lock.yaml`.

Comandos: `pnpm dev` · `pnpm check` (tsc) · `pnpm teste:afetados` · `pnpm teste` (todos, em Node) · `pnpm build`.
Antes de cada commit: `pnpm check && pnpm teste:afetados && pnpm build` devem passar.

## Outras faces (v1 locais, 25/10/2026)

Casca comum em `src/comum/` (`casca.ts`: barra superior, faixa de comandos por abas, status,
janelas, menus, desfazer por fotografias, autosave; `icones.ts`; `armazem.ts` = IndexedDB).
Motores puros testados em Node (`pnpm teste`). Estado detalhado no fim de cada `docs/global/<face>.md`.

| Face | Página | Código | Motor testado | Arquivo / dados |
|---|---|---|---|---|
| WJPlan | `planilha/` | `src/planilha/` | `src/formulas/` (`teste-formulas.ts`) | `.wjpl`, autosave `wjpl:documento` |
| WJWrite | `documento/` | `src/documento/` | — | `.wjdoc`, autosave `wjdoc:documento` |
| WJApresentation | `apresentacao/` | `src/apresentacao/` | — | `.wjapn`, autosave `wjapn:documento` |
| WJCronProject | `cronograma/` | `src/cronograma/` | `src/agenda/` (`teste-agenda.ts`) | `.wjcron`, XML MSPDI, autosave `wjcron:documento` |
| WJPDM | `pdm/` | `src/pdm/` | `src/pdm/regras.ts` (`teste-pdm.ts`) | IndexedDB `wjpdm`, cópia `.wjpdm` |
| WJERP | `erp/` | `src/erp/` | `src/erp/regras.ts` (`teste-erp.ts`) | IndexedDB `wjerp`, cópia `.wjerp` |
| WJTaskPlan | `tarefas/` | `src/tarefas/` | `src/tarefas/regras.ts` (`teste-tarefas.ts`) | IndexedDB `wjtaskplan`; `WJTaskPlan/tarefas.json` + `.csv` (pasta irmã do WJPDM nas cópias) |
| WJVideoMaker | `video/` (editor, V1) + `video/aparelho/` (V0) | `src/video/` | `src/video/projeto.ts`, `audio.ts`, `tempo.ts`, `capacidade.ts` (`teste-video.ts`) | `.wjvid` no cofre (app `video`, pasta "Vídeos"), autosave `wjvid:documento`; mídia importada do aparelho ou do WJPDM com cópia no OPFS (`wjvideo/midia/<id>`); exportação MP4 no Worker com a `mediabunny` (MPL-2.0), "Salvar no WJPDM" sem versões (`exportarComo(..., { semVersoes })`) |
| WJCalcEng | `calceng/` | `src/calceng/` | `src/calceng/cg2d.ts` (`teste-calceng.ts`) | `.wjcalc` (pasta Cálculos do cofre), autosave `wjcalc:documento`; calculadora 1 = centro de gravidade 2D: o desenho é o **esboço do WJCAD** (`EditorEsboco`, faixa Sketch, `Viewport.definir2D`), cada região fechada = figura; painel direito = massa única ou por figura, CG, inércia; demais calculadoras (álgebra, matrizes, física) em `src/calceng/calculadoras.ts` (campos + resolução passo a passo, `calcs[id]` no arquivo), catálogo e lupa em `modulos.ts`; cálculo simbólico próprio (sem biblioteca: os passos são o objetivo) em `expressao.ts` (racionais exatos, simplificação canônica, impressão texto/HTML/LaTeX) e `calculo.ts` (derivada com regras, integral com tabela/substituição/partes/frações parciais, **primitiva sempre conferida derivando**); campo `tipo: "expressao"` com prévia e teclado matemático |
| WJGoldDiamond | `joia/` | `src/joia/` | `src/joia/regras.ts` + `gemasLivres.ts` + `geometria.ts` (`teste-joia.ts`) | `.wjgd` (pasta Joias do cofre), autosave `wjgd:documento`; construtores de joia (aro, cabeça, pavé, gravação, textura, fabricação, preço) no mesmo kernel OpenCascade, worker próprio |
| WJSlicer3D | `slicer/` | `src/slicer/` | `fatiar.ts`, `caminhos.ts`, `campo.ts`, `paredes.ts`, `costura.ts`, `planejador.ts`, `malha.ts`, `perfis.ts`, `orcamento.ts`, `proposta.ts` (`teste-slicer.ts`, `teste-paredes.ts`, `teste-costura.ts`, `teste-mesa.ts`, `teste-matriz-purga.ts`, `teste-orcamento.ts`; tablet: `roteiro-slicer.cjs`, `roteiro-slicer-mesa.cjs`, `roteiro-slicer-layout.cjs`, `roteiro-slicer-matriz.cjs`, `roteiro-slicer-fatiar.cjs`, `roteiro-orcamento.cjs`) | sem documento: lê STL do cofre (pasta CAD), do aparelho ou do WJCAD (`transferir.ts`, chave `slicer:peca`, malha em Y para cima, soldada e posta em pé no worker); preferências em `localStorage["wjslicer:preferencias"]` (impressora fora da lista volta à P1S; suporte antigo sim/não vira o tipo do perfil). Fatiamento real próprio, sem G-code (15/11/2026): cada camada vira **campo de distância com sinal numa grade** (célula ≥ 0,15 mm, ≤ 200 mil células, mapas em bits ≤ 48 MB) → paredes = curvas de nível (marcha dos quadrados), preenchimento = linhas/curvas recortadas pelo campo e pelas classes das células (topo/fundo pelas N camadas vizinhas em palavras de 32 bits, ponte, esparso pequeno vira sólido), âncoras junto às paredes; suporte por mapas (ângulo-limite, folgas Z/XY, interface, só na mesa) ou galhos de árvore; planejador com jerk por eixo, passadas para trás/frente, a2d do Klipper, tempo mínimo de camada desacelerando a extrusão. **Cores (16/11/2026)**: pintura por triângulo (0–3), cor de cada célula da camada = trecho pintado mais perto (duas varreduras em chanfro), faces horizontais pintadas semeiam as camadas de topo/fundo só além de `paredes×largura+0,3 mm` da parede (a borda segue as laterais); caminhos cortados onde a cor muda e agrupados por cor (começa pela ferramenta do bico, termina numa cor da camada de cima); troca = tempo + purga/vazão (parte `troca`), torre = anel de estabilização até a última camada com troca (parte `torre`); material por cor com densidade e R$/kg do filamento (o 1º segue "Impressora e material"). **Multimaterial X1 (27/11/2026)**: campos novos no `Processo` (`MULTIMATERIAL_PADRAO` em `perfis.ts`, neutro = resultado idêntico ao de antes, provado contra a linha de base gravada em `teste-multimaterial.ts`): filamento por função (`filamentoParede/SolidoInterno/Suporte/Interface`, 0 = hoje) vira cor fixa da parte em `colorir` (a parede não é cortada por cor) e entra na previsão da camada de cima (parede sempre; suporte/interface pelos mapas `sup.corpo/galhos/interface`); purga aproveitada = mín(purga, volume das partes que recebem a purga na cor que entra, naquela camada; mesma conta de `emitir`) e desconta purga e tempo (purga ÷ vazão); com "purgar no suporte" o que é livre sai no grupo logo depois da 1ª troca; torre: anel até a última troca + borda (voltas na 1ª camada) + linhas de purga (`torreVolume` × trocas da camada, na cor que entra, limitadas pela vazão), lado cresce para caber as linhas (√(comprimento × passo) + 2 s, com aviso); posição escolhida = canto a partir da frente à esquerda, conferida contra a mesa e as caixas das cópias (folga 2 mm) com o giro (diagonal). **Matriz de purga X2 (02/12/2026)**: `ConfigTroca.matriz?` (4 × 4, mm³, de → para) + `multiplicador?` por impressora (no cartão "Custo das trocas de cor" e em `trocas` do `.wjslc`); **opcional de propósito**: sem matriz todo par usa `purgaMm3` (`purgaDoPar`/`matrizDe` em `perfis.ts`, casa inválida cai no valor único) — projeto e preferência antigos abrem iguais e o valor único segue mudando a matriz até alguém editar uma casa; "Preencher com o valor único" apaga a matriz guardada. Cada troca usa `purgaDoPar(bico, cor)`; a ordem das cores da camada é escolhida entre as permutações (≤ 24) por (fim numa cor da camada de cima, menor purga), **empate = a ordem de antes** (matriz uniforme não muda nada, provado nos 20 casos da linha de base). `trocas.pares` = por par (trocas, purga, aproveitada, linhas da torre, tempo, g, R$ no filamento que entra). Cone da torre (`torreAnguloCone`, ângulo do vértice): uma volta afastada (altura que falta) × tan(â/2) enquanto > 1 linha, borda em volta da base, área ocupada + 2 × afastamento da 1ª camada; nervura e distância de ponte congeladas (ocultas). As 13 linhas 🔶 `matrizPurga.*` saíram do esquema (ids velhos em perfis são ignorados). Casas da matriz com `data-sem-calculadora` (não cabem 4 por linha na lateral de 360 px). **Armadilha**: `purgaMm3` do resultado = Σ purga bruta dos pares − aproveitada (valores inteiros: soma exata, igual à conta antiga `total × purga − aproveitada`). Vista com malha **sem índice** (cor por triângulo; `faceIndex` = triângulo); caneta/mouse pintam num listener de captura no contêiner (antes do OrbitControls), dedo navega. Projeto `.wjslc` (face `slicer` do cofre, pasta "Impressão 3D") guarda a malha em binário gzip dentro do JSON; abrir do cofre passa pelo `localStorage["wjslc:documento"]` + `#abrir-autosave` (limite ~5 MB do navegador: projetos enormes não abrem por esse caminho). Valores de fábrica da troca (purga 280/250 mm³, 35/50 s) são estimativas típicas a confirmar. **Armadilha**: no laço do campo, funções internas que alteram variáveis capturadas deixam o V8 10× mais lento (laço escrito sem elas); plano de corte do Three.js fica nas coordenadas do mundo (Y para cima) **Orçamento (S3, 16/11/2026)**: contas da MATRIZ_V01 em `orcamento.ts` — lucro é **markup sobre o custo** (preço = custo × fator; 1,8 = 80 %), `ARREDONDAR.PARA.CIMA` em 2 casas (`subir2`, com arredondamento a 1e-6 contra ruído de ponto flutuante), lucro bruto por mesa, líquido = bruto − 30 % ("oferta"), dias = horas ÷ 20, "% matriz" = líquido ÷ preço da faixa Variável (referência fixa `$E$9` da planilha: replicado e rotulado). Conferido contra a planilha recalculada no LibreOffice (openpyxl muda E1/E2/E3/J2/E5; `soffice --headless --convert-to xlsx`). **Todas as linhas guardam os valores** (custo, lucro, unidade, nome): mudar/desativar item na biblioteca não mexe em orçamento feito. Linhas da impressão têm `chave` (`fil:<cor>`, `maq:energia`, `maq:desgaste`): `sincronizarImpressao` só atualiza a quantidade (e traz de volta as tiradas com `restaurar`). Orçamento no projeto `.wjslc` (`config.orcamento`) e em `localStorage["wjslicer:orcamento"]`. **Biblioteca = um arquivo `Biblioteca de custos.wjcus` em Impressão 3D** (`lerArquivoFixo`/`gravarArquivoFixo` em `cofre.ts`: publicado, sem GO-OUT, substitui sem versões; extensão **fora** de `EXT_DA_FACE`/`APPS` de propósito, senão abrir a biblioteca como projeto ligaria o arquivo ao app e o próximo salvar de projeto a sobrescreveria); cópia em `localStorage["wjslicer:biblioteca"]`; **a mais recente (campo `mod`) vence e aparelho sem cópia tem `mod` vazio, então o cofre vence** (bug pego no roteiro: a de fábrica, "mais nova", sobrescrevia o cofre). WJERP: `importarDoErp` lê a loja `itens` do banco `wjerp` (só abre se o banco existir) e atualiza pelo `codigo`. Proposta: `proposta.ts` gera `.wjdoc` (HTML) no modelo do .docx do Johann, salvo em Documentos › Propostas (`gravarArquivoFixo`, nome repetido vira versão); imagens só `data:image/(png|jpeg)`; vista isométrica = `isometrica.ts` (WebGL fora da tela, JPEG); vistas do WJCAD: `Viewport.capturarVista()` (JPEG sobre branco, antes da tríade) → `deixar("slicer:vistas")` (lista acumulada). **DOCX**: `src/documento/docx.ts` — zip "armazenado" próprio (CRC-32), `gerarDocx(blocos)` puro, `htmlParaBlocos(HTML)` no navegador; validado abrindo no LibreOffice (PDF). A janela do cofre/diálogo do `casca.janela` tem z-index 40: telas cheias do orçamento ficam em 30 |
| WJFlow | `flow/` (+ `flow/aparelho/`) | `src/flow/` | `src/flow/lbm.ts`, `geometria.ts`, `estudo.ts` (`teste-flow.ts`) | `.wjflow` (estudo + peça), autosave IndexedDB `wjflow`; túnel de vento LBM D3Q19 em WebGPU |

Integrações já feitas: o WJPDM abre arquivos nos apps (grava o autosave do app; o WJCAD abre direto
com `cad/#abrir-autosave`) e faz check-in do documento aberto num app; o WJERP importa itens e
listas de materiais do cofre do WJPDM; o WJCAD manda a peça para o WJFlow (menu Arquivo → Abrir no
WJFlow), que é atalho de navegação: o WJCAD continua sem comandos de simulação; do mesmo jeito, menu → Estimar
impressão 3D manda a malha para o WJSlicer3D. Tudo local no aparelho até o servidor (G5/G7).

## Decisões de produto (definidas pelo Johann)

- **Tema claro** (fundo claro no viewport e painéis). Vista sempre em **projeção ortográfica**
  (sem perspectiva/ponto de fuga).
- **Início limpo:** o app abre sem documento (só Novo/Abrir e recentes); **Novo** abre a janela de
  escolha do ambiente (por enquanto só **Peça**).
- **Nome:** **WJCAD** (face do WJProMaster; antes JLSCAD); arquivo de peça **`.wjcad`** (abre também
  `.jlscad` e `.cadt` dos nomes antigos). Chaves internas (`jlscad:` no localStorage, cache `jlscad-`)
  ficam como estão para não perder o autosave e as preferências de quem já usa.
- **Perfil de dispositivo** escolhido na janela inicial (Celular / Tablet / Computador; trocar na
  ⚙ Configurações → Dispositivo): cada perfil mostra só as adaptações do seu operador. Celular: ícones
  sem texto, árvore/painéis em gaveta, dedo desenha. Tablet: caneta + dedo, alvos ≥ 44 px, lupa.
  Computador: botões compactos, mouse e atalhos. Classe `disp-*` no `body`.
- **Cofre único (WJPDM):** todo arquivo de todos os apps vive no cofre do WJPDM (`src/comum/cofre.ts`).
  **O primeiro salvar** (💾/Ctrl+S) abre o **explorador do cofre** (estilo explorador de arquivos:
  Voltar, Pasta acima, caminho clicável, Nova pasta, pastas **e** arquivos em detalhes, duplo clique/toque
  entra na pasta ou escolhe o arquivo; o mesmo explorador serve para Abrir do cofre e para escolher peça/
  modelo; `explorarCofre` em `src/comum/cofre.ts`) e **já publica a versão 1** no dispositivo, no pendrive e no Drive (GO-IN automático; o
  arquivo segue em GO-OUT com quem salvou). **Todo salvar vai também para todas as cópias** (06/11/2026:
  cópia de trabalho e arquivo nunca publicado no índice interno `.wjpdm`, para abrir em qualquer aparelho;
  a mensagem diz onde chegou). **GO-IN** (sem comentário: é só a cópia) cria a versão e publica: os
  **arquivos visíveis** do pendrive e do Drive só mostram o que passou por GO-IN (`vistaPublicada` só nos
  visíveis; o índice e os conteúdos vão inteiros); no WJPDM há
  **GO-IN da pasta** inteira (com as subpastas). Nas três cópias, ao lado de cada arquivo fica a pasta
  `<nome> (versões)/<nome> v<n>[ rev X].<ext>` com uma cópia de cada GO-IN (`visiveisDoIndice`); o app
  mostra só os arquivos. Arquivos antigos `soLocal` ("só no dispositivo") continuam até o GO-IN. Aba **Cofre** na lateral direita de cada app
  (`instalarPainelCofre`): dados da peça (pasta, estado, revisão, versão, GO-OUT), GO-OUT / GO-IN /
  Desfazer GO-OUT e "Meus arquivos em GO-OUT" (todos os apps) com GO-IN por item ou dos marcados.
  **GO-IN com comentário** (10/11/2026): `janelaGoIn` (comentário + manter) → `goInLocal` (versão criada na
  hora; devolve `sincronia`, a publicação nas cópias) ou `goIn` (espera tudo, WJPDM); `goInComJanela`
  junta janela + `antes` (salvar o que está na tela; a sincronia desse salvar fica adiada, `sincroniaAdiada`).
  **Abrir no WJCAD** (`abrirArquivoNoApp` → `perguntarModoDeAbrir`, regra pura `modoDeAbrir`): GO-OUT ou
  consulta; em consulta, `salvarNoCofre` das faces `cad/asm/drw` pede o GO-OUT antes. Montagem: situação
  de cada peça em cache (`situacaoNoCofre`, atualizado por `aoMudarCofre`) para o menu abrir na hora;
  painel com `opcoes.componentes`. **Armadilha (login que nunca conecta, 06/12/2026)**: `prompt: none` numa janela em branco (PWA do Chrome/COOP) fecha sem erro útil (`popup_closed`) e o código só marcava "pedir interação" para `interaction_required` → laço eterno; a trava (120 s) também ficava presa se a janela fechasse. Hoje: qualquer falha da silenciosa liga `wjgoogle:interacao` e `wjgoogle:pausaAuto`; "Conectar agora" = `conectarAgora` (select_account, ignora trava, novo `pedidoUnico`); erro em `wjgoogle:erro` → `textoDoErro` → faixa e registro.
  **Armadilha (GO-IN travado, 10/11/2026)**: a renovação do Google no
  `pointerup` (`sincroniaAutomatica`) e o clique do GO-IN pediam a janela juntos; o Google responde a um só
  e a promessa do outro nunca terminava, prendendo a fila de sincronia e o painel esmaecido. Agora
  `pedirAcesso` é `pedidoUnico` (um pedido por vez, prazo de 2 min, desiste 4 s depois de o app voltar ao
  foco sem resposta) e a sincronia espera a renovação no máximo 150 s (`comPrazo`).  **Armadilha (sincronia pendurada, 02/12/2026, tablet)**: uma operação de uma cópia que nunca terminava
  (pasta do dispositivo no Android, sem prazo nenhum) segurava a sincronia inteira — o conteúdo ia primeiro
  para ela e o Drive esperava para sempre; a fila (`fila`) prendia toda sincronia seguinte ("Sincronizando…"
  sem fim, GO-IN sem chegar ao Drive) e a falha não preenchia a "Última: …". Agora `sincronizar(repos, agora,
  prazos)` dá prazo a cada operação (`noPrazo`/`SemResposta`: leitura 60 s, escrita 60 s + 1 s/MB, visíveis +20 s
  por item), a cópia que falha sai do resto da sincronia (`caiu`, sem tentar a cada conteúdo), cada conteúdo vai às
  cópias em paralelo, a permissão da pasta tem 20 s e `sincronizarCofre` tem teto de 6 min (`parar`) e
  **nunca rejeita**: a falha vira "Sincronia não concluída: …" e a "Última". Teste 17 de `teste-sincronia.ts`. Roteiros:
  `scripts/roteiro-cofre-goin.cjs [primeiro|nenhum|normal]` e `scripts/roteiro-cofre-montagem.cjs`.
  O cofre tem até três cópias além do banco do aparelho: **pendrive** (WJPDM/ na raiz), **Google
  Drive** e **pasta padrão do dispositivo** (mesma estrutura nas três). Ao salvar/publicar e **a cada
  abertura de um app** (`sincronizarAoAbrir`, também na página inicial e no WJTaskPlan, sem pedir permissão;
  ao terminar aparece a **faixa "Cofre:"** com a situação de Google Drive, pasta do dispositivo e pendrive
  — `situacaoDasCopias()`; tudo certo some sozinha; cópia que precisa de toque deixa **"Conectar agora"**,
  e um toque iguala o cofre e as tarefas; depois, tentativas automáticas a cada 5 min / ao voltar a internet ou ao app, e o acesso do Google é renovado sozinho no primeiro toque quando falta < 10 min — `sincroniaAutomatica`), as cópias se igualam
  (`src/pdm/sincronia.ts`, testes em `scripts/teste-sincronia.ts`): o que falta é copiado; registro
  alterado em duas: **a mais recente vence** e a outra vai para a lixeira; exclusões propagam pela
  lixeira (30 dias). Estrutura na cópia: `WJPDM/<pastas>/<arquivo>` legível + `WJPDM/.wjpdm/`
  (índice e versões). **Google Drive** (`src/comum/drive.ts`, teste com Drive simulado em
  `scripts/teste-drive.ts`): login do Google no navegador (token de 1 h, renovado no toque ao salvar),
  escopo `drive.file`, cliente OAuth `751073631393-8tmbb…` do projeto `wjpromaster`; o cofre fica em
  Meu Drive/WJPDM (arquivos atualizados no lugar: o Drive guarda as revisões). Chave secreta não é usada.
- **O cofre manda nas cópias** (15/11/2026, decisão do Johann: ele não mexe mais no Drive à mão; saiu o
  `src/pdm/espelho.ts` dos #122/#125 — `lerEspelho`, aviso "Cofre atualizado pelo Drive", "Mudanças no Drive"):
  `gravarVisiveis(i, lerBlob)` regrava os visíveis como o cofre está. Ficou do #122: no Drive, pastas e
  "(versões)" **pelo id guardado** (`pastas.json` formato 2; o antigo é migrado), mover/renomear por PATCH
  (`colocar`), **nada de DELETE** (lixeira do Drive, blobs também). `RepositorioPasta` só compara com o
  `visiveis.json` (sem varrer o disco).
- **Zerar cofre** (15/11/2026): `Indice.cofre = {id, zeradoEm}` (`indiceZerado`); `escolherIdentidade` dá a vitória ao
  zerar mais recente; índices de outra identidade ficam fora da mescla e a cópia recebe o índice novo (blobs
  apagados pela limpeza normal, visíveis pela lixeira/remoção) → `ResultadoSincronia.zeradas`. Banco do
  aparelho guarda a identidade em `meta/identidade` e **recusa** índice de identidade mais antiga
  (`ERRO_COFRE_ZERADO`, a sincronia para: sincronia de outra janela iniciada antes do zerar não traz o antigo de
  volta). Índice nulo (cópia nova) nunca conta como zerada. `zerarCofre()` em `cofre.ts` (na fila, dentro do
  toque) e evento `EVENTO_ZERADO` (WJPDM recarrega e avisa). Vínculos `wjpdm:vinculo:*` são esquecidos.
- **Importar pasta/arquivos** (15/11/2026): plano puro em `src/pdm/importar.ts` (`planejarImportacao`: pastas
  reaproveitadas pelo nome, repetidos contados e decididos numa escolha só; `registroImportado`: v1 publicada
  ou versão seguinte; mídia substituída troca o conteúdo). `Arquivo.midia` tira a pasta "(versões)" em
  `visiveisDoIndice`. Pasta pelo `showDirectoryPicker` (não entra em .wjpdm/"(versões)"; conta como 1
  ignorado) ou `<input webkitdirectory>`.
- **Login do Google** (15/11/2026): trava `wjgoogle:trava` (dono = id da janela, 120 s), token válido de outra
  janela dispensa a janela, quem chega com a trava ocupada espera o evento `storage`; `login_hint` com
  `wjgoogle:conta` (lida de `drive/v3/about` depois do 1º token) e `prompt: "none"` (falhou → `wjgoogle:interacao`
  e a próxima abre normal); renovação automática do primeiro toque: 1 a cada 10 min entre todas as janelas
  (`wjgoogle:ultimaAuto`); registro `wjgoogle:aberturas` (200) → WJPDM › Ferramentas › Login do Google.
  **Armadilha do Drive simulado**: conteúdo vs. metadados se distingue pelo caminho `/upload/`, não pelo
  Content-Type (o índice é JSON).
- **Arquivo órfão** (12/11/2026): `mesclar` deixa a exclusão de uma pasta vencer sem olhar os arquivos postos
  nela em outra cópia (corrida entre aparelhos, ou versão antiga do app): o arquivo ficava com `pasta` de id
  inexistente — `caminhoDoArquivo` cai na raiz (Drive o publicava lá) e o WJPDM, que lista por `a.pasta === id`,
  não o mostrava. `sincronizar` chama `recuperarOrfaos` depois da mescla e do espelho: leva para "Recuperados"
  (id fixo `recuperados` ou pasta de raiz com esse nome), histórico, `ResultadoSincronia.recuperados` → `resumo`.
  WJERP não é arquivo: banco local + cópia `ERP/WJERP.wjerp` no cofre; banco de verdade na G5.
- **WJPDM:** check-out/check-in se chamam **GO-OUT / GO-IN** na interface (código mantém `checkout`).
  **Fluxo de trabalho editável** (um só por cofre, `meta.fluxo`; de fábrica: Protótipo / Pré-série /
  Série × em desenvolvimento / em produção / em revisão + Obsoleto; revisão por fase com prefixo
  P1 → 01 → A). "Em revisão" = fora da produção e do desenvolvimento (travado).
- **Sem gestos de mouse/caneta** (guia radial com botão direito + arrastar): o Johann não quer.
- **Entrada:** caneta (S Pen) **e** dedo. Caneta desenha no esboço; dedo navega (1 dedo orbita,
  2 dedos zoom/pan). Sem caneta, o dedo também esboça, com snaps maiores e lupa de precisão.
- **Também precisa funcionar no computador** (Chrome/Edge com mouse e teclado), com o mouse dos CADs
  profissionais: esquerdo seleciona/desenha, **meio gira** (Ctrl + meio arrasta), roda aproxima no
  cursor, **direito abre o menu de contexto**. Atalhos: Ctrl+1…8 vistas, Espaço orientação, F
  enquadrar, S barra de atalhos, Ctrl+B reconstruir, Enter/Esc OK/Cancelar, Ctrl+Z/Y/S; no esboço
  L, R, C, A, S, P, T, D, O, M, V, Delete.
- **Interação (fluxo de CAD profissional):** selecionar faces/arestas no modelo mostra a barra de
  contexto; comandos abrem o **painel de comando à esquerda** (no lugar da árvore) com ✓/✕ e o
  **canto de confirmação** no viewport; campos rosa recebem a geometria tocada; esboços consumidos
  ficam aninhados no recurso; barra de retrocesso na árvore.
- **Só quatro áreas de comando:** **Features**, **Sketch**, **Sheet Metal** e **Avaliar**
  (medir, propriedades de massa, vista de seção, análises). Nada de superfícies, soldas, moldes,
  simulação etc.
- **Fluxo e comportamento o mais próximos possível do SOLIDWORKS** (referência profissional do
  Johann): mesmos painéis de comando, campos, opções, condições finais, mouse e atalhos.
  Continua proibido copiar ícones, cores da marca, logotipos, textos e nomes registrados.
  A especificação campo a campo de cada comando está em **`docs/funcional/`** — consultar antes de
  implementar qualquer comando e atualizar o status (✅/🟡/fase) ao entregar.
  O Johann forneceu o guia introdutório oficial do CAD de referência (PDF no Drive dele, **não
  versionar**); a comparação e as lacunas priorizadas estão em `docs/funcional/referencia-introducao.md`
  — usar como base para os próximos pedidos.
- Layout de referência (genérico de CAD): barra superior com menus/ações rápidas → linha de ícones
  da aba ativa → abas Features / Sketch / Sheet Metal / Avaliar; árvore à esquerda com planos Frontal,
  Superior, Lateral, Origem e features; barra de vistas flutuante no topo do viewport;
  tríade de eixos no canto inferior esquerdo; barra de status embaixo (unidades, estado).
  Tudo adaptado a toque (alvos ≥ 44 px).

## Roteiro (uma fase por vez, cada uma utilizável no tablet)

1. **Interface nova** — tema claro; abas Features / Sketch / Sheet Metal com ícones próprios;
   árvore com planos e origem; barra de vistas; tríade; barra de status.
2. **Sketch real** — linha, retângulo, círculo, arco, rasgo, polígono, spline, aparar, offset,
   espelhar; cotas e relações (coincidente, horizontal, vertical, paralelo, perpendicular,
   tangente, igual, concêntrico, fixo) com solver **PlaneGCS** (WASM, LGPL); esboçar em plano ou
   em face selecionada; indicação de esboço sub/totalmente definido.
3. **Features** — extrusão/revolução a partir do esboço (cego, até a próxima, passante, plano médio);
   seleção de faces/arestas no viewport; filete/chanfro só nas arestas escolhidas;
   padrão linear, padrão circular, espelhar; casca; nervura; furo assistido
   (passante, escareado, rebaixado, rosca métrica); por último varredura e loft.
4. **Sheet Metal** (implementação própria, o kernel não tem) — flange base a partir de esboço;
   flange de aresta; dobra por esboço; tabela material/espessura com fator K e raio de dobra;
   alívios de dobra e de canto; planificação e exportação **DXF** para corte.
5. **Avaliar** — medir (distâncias, ângulos, raios, XYZ, mín./máx.), propriedades de massa
   (com material e densidade), propriedades de seção, vista de seção, verificar geometria,
   análises de inclinação, espessura, zebra e curvatura, tempo de reconstrução por recurso.
   Medir, propriedades de massa e vista de seção podem ser antecipados se forem úteis antes.

Fase atual: Fases 1, 2 e 3 entregues (e quase toda a Fase 5 antecipada); **Fase 4** (Sheet Metal)
com o núcleo entregue (flange base, aba, flange de aresta, bainha, corte, planificar, DXF; modelo
próprio em `src/kernel/chapa.ts`). Canto automático entre abas vizinhas ✅. Árvore com "Chapa metálica" e "Padrão planificado" ✅, dobra esboçada, junta e flange de meia-esquadria ✅,
cantos (fechar canto, alívio de canto, quebrar canto) ✅. Desdobrar/dobrar (cortes atravessando dobras) e converter em chapa (com rasgos) ✅. Pendentes da Fase 4: inserir dobras (sólido com casca), margem/dedução de dobra por tabela. Pendentes da Fase 3: filete variável/de face, furo avançado.
Pendente da Fase 5: propriedades de seção. Estado detalhado em `docs/funcional/README.md`.
Referências a faces/arestas: **nome persistente** pela história (15/11/2026, `src/kernel/nomes.ts`): a extrusão
registra, a cada reconstrução, a superfície de cada face da ferramenta com o nome `<recurso>:<entidade|inicio|fim|fim2>`
(laterais casadas com as linhas/arcos do esboço pela geometria; tampas pela posição na normal); a face da peça
que está sobre essa superfície (mesmo plano/cilindro, centro dentro da caixa da face gerada) é a do nome — vale
depois de booleanas sem precisar do histórico do OpenCascade. Aresta = par ordenado de nomes das faces vizinhas
(`arestasDaFace`). `acharFace`/`acharAresta` (`topologia.ts`) usam o nome só se a peça foi feita NESTA
reconstrução (`RegistroNomes.conhece`: o registro é global e outra peça teria ids iguais); senão a assinatura.
Achada a referência, a assinatura guardada é atualizada no lugar (nome novo + geometria) e anotada
(`alteradas`, com o JSON de antes); `atualizacoesDoDocumento` devolve os caminhos e a interface grava só se o
documento ainda tiver o valor de antes (`aplicarAtualizacoes` em `main.ts`). Esboço com referências do modelo:
`acompanharExternas` resolve no kernel (solver PlaneGCS carregado no worker; `definirSolverEsboco` nos testes),
movendo a referência em passos de ~2 mm a partir da posição ANTIGA (partir da nova espelha a cota sem sinal);
com isso a interface não refaz as externas pela topologia final (`externasNoKernel`).

## Observações técnicas

- **Armadilha da memória do kernel (27/12/2026)**: `.fuse/.cut/.intersect` do replicad e builder de booleana apagado sem `Clear()` prendem memória do wasm para sempre (8 MB por reconstrução num padrão de 50), e o `BRepExtrema_DistShapeShape` prende 3 a 6 KB por objeto apagado: no kernel usar `src/kernel/booleanas.ts` e `ConsultaDistancia` (`consulta.ts`), nunca os do replicad.
- **Armadilha da simplificação (27/12/2026)**: `SimplifyResult`/`UnifySameDomain` estraga calado peça com esfera, toro ou cilindro/cone cruzado (e as entradas): nunca
  chamar direto, usar `simplificar(builder)` de `src/kernel/booleanas.ts`. `new BRepAlgoAPI_X(a, b)` já calcula: `Build()` depois repete a conta. Malha tirada de cópia prende
  memória sem `BRepTools.Clean(forma, true)`, e cada `BRepCheck_Analyzer` apagado prende ~25 kB (reaproveitar com `Init`). Causas e números: `docs/global/afericao/frente-5.md` §8.
- **Armadilha da rosca real (16/12/2026, porca do estepe do Corsa)**: a varredura do V numa hélice de várias
  voltas (`ferramentaRosca`, `src/kernel/recursosExtras.ts`) é um sólido válido, mas a booleana do OpenCascade às
  vezes não acha a interseção das faces helicoidais com o furo/pino e devolve a peça **intacta, sem erro nem aviso**
  (furo de 28 mm: 28/3, 28/3,5, 33/4 conforme o arranjo; estender a hélice ou `SetFuzzyValue` **não** resolve).
  Correção: a ferramenta vai em **trechos de uma volta** (todos começam no mesmo ângulo; resto < 0,1 volta entra no
  último) num composto. Rosca até a borda: a hélice passa um passo além (o sulco sai limpo); se além de uma ponta
  há material (cabeça, ressalto; esfera de teste ∩ peça), a ferramenta é aparada no plano dela. **Conferida pelo
  volume** (`avisoRosca`: tirado entre 20 % e 300 % do sulco estimado prof²·tg30°·2π·r·voltas); fora disso a peça
  volta à de antes e o recurso ganha aviso. Comprimento maior que a face: limitado, com aviso.
- **Pedido C4 (15/11/2026): cotas do recurso, calculadora em todo campo e linha sobre a aresta da peça.**
  **Armadilha corrigida**: Mover corpo e Escala refazem todas as faces; o `RastreadorFaces` as dava ao recurso
  que move (ou a ninguém, na Escala) e o duplo toque no corpo mostrava só ΔX, nunca o D1 da extrusão. Agora o
  recurso põe o movimento em `ctx.transporte` e `rastreador.transportar` acrescenta a cada recurso anterior as
  cópias movidas das faces dele (as originais ficam: corpos que não se moveram; limite de 20 000 faces × cópias).
  Rótulos sem faces próprias não somem mais em silêncio: `lugarDasCotas` (`src/cotasRecurso.ts`) tem reservas
  (esboço — a extrusão vai na ponta —, referência, itens usados, meio da peça) e o aviso diz quem ficou sem lugar.
  Valor digitado no modelo segue o **campo do painel** (`limitesDoCampo` lê `min`/`max` de `esquemaDe`; instâncias
  inteiras ≥ 1). Calculadora: `src/comum/calculadora.ts`; em modo automático o campo é **envolvido** com o botão
  (`.calc-envolve`, ocupa a célula da grade; botão solto quebrava grades) e o passo "− campo +" fica de fora (não
  cabe); o botão abre no **pointerup** (sobre a vista 3D o toque não vira `click`); a calculadora fica em
  `z-index: 10000` (abria atrás das janelas). **Armadilha (03/12/2026)**: o `click` fantasma do mesmo toque caía na calculadora recém-aberta sob o dedo (botão no pé do painel da Extrusão → fechava no Cancelar); `engolirCliqueFantasma` engole só esse 1º click dentro de `.tc` (um novo `pointerdown` desarma). Linha sobre a aresta: `aplicarAutoModelo`/`previaLinhaSobreModelo`
  em `relacoesAuto.ts` (puros), arestas projetadas em cache no editor (`arestasDoModelo`).

- **Caixa de seleção ativa e seleção rápida de arestas** (15/11/2026): `campoInicial` (primeira caixa vazia; sem
  vazia, a 1ª de um item só listada em `comPadrao` — o valor de fábrica posto por `criarRecurso`, ex.: Superior do
  Plano, Direito do Espelhar) e `proximoCampo` (próxima vazia depois da cheia, depois volta ao começo) em
  `src/ui/caixasSelecao.ts`; pulam aba fechada, caixa escondida e caixa opcional desmarcada. Seleção rápida do
  Filete/Chanfro em `src/selecaoArestas.ts`, **sem kernel**: vizinhança face↔aresta por `topologia.arestasDaFace`,
  corpo por vizinhança, côncava/convexa pela malha da vista (normal dos vértices sobre a aresta + centro do
  triângulo mais próximo de cada face; tangente < 5° fica de fora), em cache por malha. As opções viram
  referências **no toque** (a prévia muda a topologia logo depois) e deixam de fora as arestas das faces do
  próprio recurso em edição (só existem na prévia). **Armadilha corrigida**: o `RastreadorFaces` media a face
  curva nova contra o **sólido** anterior (ponto dentro do sólido = distância 0) e a face do filete / a parede do
  furo do Corte passava por "recortada" (sem dono em `facesPorRecurso`); agora mede contra as **faces** antigas
  (`makeCompound` de **cópias** — o replicad apaga as faces que recebe).

- **WJTaskPlan: prazo da etapa ≤ prazo da tarefa** (10/11/2026, `src/tarefas/regras.ts`): `adicionarEtapa`,
  `prazoEtapa` e `mudarPrazoTarefa` recusam o conflito sem `escolha` (`EscolhaPrazo`: "trazer" as etapas para o
  prazo da tarefa / "estender" a tarefa até `maiorPrazoEtapas`); `conflitoPrazos` simula a mudança pedida e dá
  afetadas + prazo da tarefa + maior prazo para o alerta; `resolverPrazos` corrige o dado já errado (nunca
  corrigido na carga nem na `mesclar`). A interface (`main.ts`: `escolherPrazo`, um alerta só para tarefa,
  etapa e selo; `corrigirPrazos`) só pergunta; a janela da tarefa usa um rascunho `ComEtapas` com as mesmas
  funções. **Ordem das etapas**: `ordenarEtapas` (estável; sem prazo no fim; etapa que mudou de data vai para o
  fim do grupo da nova data) roda em toda mudança de data, em `validarBase` e em `mesclar` sem mexer em
  `atualizado`; `moverEtapa`/`podeMoverEtapa` só trocam dentro do mesmo grupo de data. Etapas feitas não saem
  do lugar.
  **Armadilha**: `<input type="date">` no computador dispara `change` com ano parcial ("0002-…") enquanto se
  digita — a janela da tarefa só confere o prazo com ano ≥ 1900 (`dataCompleta`) e confere de novo no OK.
- **Mesclar / fusão** (10/11/2026, `src/kernel/regenerar.ts`): toda união de "mesclar" passa por `fundir()`
  (`aplicar` e Espelhar corpo). A fusão comum do OpenCascade já une face com face; só quando a ferramenta
  sobra solta (mais corpos que antes) tenta `BRepAlgoAPI_Fuse` com `SetFuzzyValue(FOLGA_NUMERICA = 0,001 mm)`
  e aceita se o volume não mudar. Depois de cada recurso de `mesclaNaPeca`, se o nº de sólidos subiu,
  `avisoCorpoSeparado` mede a distância (`BRepExtrema_DistShapeShape`, até 12 corpos) e grava em
  `ResultadoRegeneracao.avisos` (não é erro; árvore `.com-aviso`, painel `.prop-aviso`, status "N avisos").
  **Armadilha** (TAMPA_JANELA do Johann, modelo de teste `scripts/modelos/tampa-janela.wjcad`): plano a partir
  de face com origem no centro da face anda quando a face muda e leva junto o perfil sem relações (0,033 mm
  de folga → corpo separado). Planos novos: `origemFixa`.
- **✓/✕ da ferramenta do esboço** (10/11/2026, `editor.ts` `confirmarFerramenta`/`cancelarFerramenta`, barra
  `.esb-ferr-barra` em `painel.ts`): `definirFerramenta` guarda `JSON.stringify(esb)` ao trocar de ferramenta
  (mudar só o tipo não reinicia); o ✕ restaura no mesmo objeto (`Object.assign`, o `doc` continua apontando
  para ele) e grava passo de desfazer. `COMANDOS_SELECAO` decide Esc = ✕. Canto da vista: classe
  `modo-esboco` em `#canto-confirmacao` (`rotularCantoConfirmacao` em `main.ts`). **Armadilha:** o 1º toque
  numa cota refaz a etiqueta, então o `dblclick` do navegador nunca chega: o duplo toque é medido por tempo
  (`ultimoToqueCota`, 450 ms).

- **Reorganizar cotas** (27/11/2026, C7, `cotas.ts` `ajustarTextoCota(..., livre)`/`moverLinhaCota`, `editor.ts` `prenderArrasteCota`):
  só muda `CotaEsboco.texto` (posição absoluta no plano; decisão: não relativa, é a mais simples e já é salva), nunca valor,
  geometria nem solver. Rigidez antiga: número 29×22 px, mínimo de 1 passo, centralização forçada. Agora: alvo de 44 px
  (`::after`, tablet/celular), arrasto livre com ímã de 5 px, faixa invisível `.cota-faixa` sobre a linha (só Selecionar ou
  Cota sem cota em andamento; angular só pelo número). **Armadilha:** `montarOverlay` refaz tudo a cada `redesenhar`; o
  elemento arrastado (`arrCota`) é reaproveitado, senão o toque se perde; o número tem `z-index: 1` acima da faixa. Esc e
  `pointercancel` restauram o texto.

- **Referência oculta do esboço** (10/11/2026, `src/esboco/externas.ts`): `GeoEsboco.oculta` marca a geometria
  externa criada para cota, linha de espelho ou direção de padrão (`criarExterna(..., true)`). Fica fora de
  `visual.ts` (traço e pontos), `achar`/`encaixar` do editor, `idsNaSelecao`, relações automáticas, lista de
  relações (o "fixo" dela) e perfil (`encontrarLacos`, `cadeiaAberta`, chapa). **Armadilha:** oculta e
  visível nunca se reaproveitam (`externaExistente(..., oculta)`): selecionar a aresta para relação revelaria a
  referência da cota. **03/12/2026: relação com a peça também é oculta** — `pontoDo`, `concluirArraste` e
  `autoModeloLinhas` criam com `oculta=true` (vértice: ponto novo + Coincidente com a referência), e
  `ocultarRefsAuxiliares(esb)` roda em todo `resolver` (referência de construção sem geometria ligada e usada
  por relação/cota não-"fixo" vira oculta; a recém-tocada sem relação continua visível até ganhar uma ou ser
  podada); ao abrir, `ocultarRefsAuxiliares(esb, true)` também separa o vértice externo que era ponta de
  entidade (`trocarPonto`). Convertida (sem `construcao`) nunca é ocultada. **Armadilha:** voltar uma
  convertida para construção com relação a esconde (aceito: é referência de relação). `achar` dá prioridade ao que não é
  externo; `toqueSelecionar` alterna esboço ↔ peça no toque repetido; `caixaNoComando` liga a caixa no
  Espelhar/Deslocar/Padrões. `window.__cad.editor()` (só em dev) expõe o editor aos roteiros.
- **Aparar em convertidas** (03/12/2026, `apararConvertida` em `externas.ts`): o editor embrulha `op.aparar` /
  `op.apararEntre`; a convertida perde `externa` e o "fixo", nasce uma referência **oculta** igual (`criarExterna(…, true)`)
  e, depois do corte, cada pedaço é amarrado sem redundância: linha = ponta original Coincidente com a ponta da
  referência + ponto de corte Coincidente (sobre) a referência; arco = centro Coincidente + ponta original
  Coincidente, ou Igual se não sobrou ponta original. A colinear/igual que `aparar` cria entre os pedaços sai
  (seria redundante). Novo corte num pedaço já solto acha a referência por `refDaPeca`. Sem mudança, o esboço volta
  (cópia JSON); "manter como construção" sem corte volta a ser a referência de construção. `cortesNaGeo` ignora
  geos `oculta` (referência escondida não corta). **Armadilha:** o "fixo" do arco externo (centro+raio+pontas) já
  era redundante para o solver (invisível na lista); o teste ignora só esse. Roteiro: `roteiro-aparar-convertidas.cjs`
  (depois da caneta o dedo só navega: o Canto é tocado com a caneta).
- **Relações automáticas do esboço** (10/11/2026, `src/esboco/relacoesAuto.ts`): a prévia (símbolo no cursor)
  usa só geometria, a cada movimento; ao soltar, `tentarRelacao` resolve com e sem a relação e só a mantém se
  o grau de liberdade cair sem conflito nem redundância nova (senão desfaz e devolve as posições). Colinear
  com linha ligada é redundante no PlaneGCS (o ponto comum já está na reta): vira Paralela. **Armadilha:** os
  objetos de `mapaPontos` são os pontos vivos do esboço (com `id`); espalhar um deles num arrasto
  (`{ id, ...ponto }`) troca o id e arrasta o ponto errado — copiar só `x`/`y`.
- **Canto do filete/chanfro por grupo** (10/11/2026, `operacoes.ts` `grupoCoincidente`): o canto é o conjunto
  de pontos ligados por Coincidente ponto-ponto; ao aplicar, só as pontas das duas linhas são unificadas
  (`unificarCanto`), e a coincidência com a origem continua relação (o canto virtual segue preso nela).

- **⚙ Configurações do WJCAD** (`src/ui/configuracoesCad.ts`): itens declarativos por seção (`itensDaSecao`:
  escolha, interruptor, passo, botão, nota) e um adaptador por ambiente (`ler`/`mudar`/extras). A Peça grava
  no objeto `prefs` dela (senão o próximo `salvarPrefs` apagaria a mudança); Montagem e Desenho usam
  `gravarPrefsCad` (junta campos, não apaga os da Peça). Outras janelas seguem pelo evento `storage`
  (`aoMudarPrefsCad`); a Peça só reaplica a interface se dispositivo/toque longo/caixa mudaram (não refaz o
  painel do comando à toa). Opção nova = um item na seção certa.
- **Roda do mouse** (`src/ui/preferenciasCad.ts`): 1 clique = 100 px de `deltaY` (linha ×16, página ×100). Vista
  3D: `OrbitControls.zoomSpeed = ln(1 − passo)/ln(0,95)` (5 % = 1, o comportamento antigo) e o sentido invertido
  troca o sinal em `_customWheelEvent` (sobrescrito na instância, em `viewport.ts`; conferir ao atualizar o
  three). Ctrl + roda (pinça do touchpad) não inverte. Folha do Desenho: `ampliacaoDaRoda`. A escala 1:1 desliga
  `enableZoom`. Roteiro de navegador: `scripts/roteiro-configuracoes.cjs`.

- Erros do OpenCascade chegam como `WebAssembly.Exception` sem texto: traduzir para mensagem útil
  e marcar a feature com erro na árvore, sem interromper a regeneração das demais.
- Manter o kernel fora da thread da UI. Regenerações antigas são descartadas (`seq`).
- **Imagens → 3D (fase 1)**: casco visual em `src/imagem3d/casco.ts` — fração coberta 0–255 na grade (não binária) + surface nets = superfície sub-voxel sem tabelas de marching cubes; a grade inteira é `Uint8Array` (48 M pontos no máximo) e a superfície é feita em duas camadas de índices por vez. `simplificarStl` (agrupamento) custa mais que gerar: só usar se a malha passou mais de 8% do pedido.
- **Exportar como "Salvar como"** (`exportarComo` em `src/comum/cofre.ts`): o explorador do cofre aceita `tipos` (seletor "Salvar como tipo" troca extensão e filtro), `dispositivo` (botão "No dispositivo": baixa) e `substituir` (nome repetido vira versão seguinte). Abre em `pastaDoDocumento(app)`. O conteúdo só é gerado depois da escolha. No Playwright, download com nome acentuado aparece como `download` (só no teste).
- `vite.config.ts`: `base` vem de `BASE_PATH` (padrão `/`, Cloudflare); o workflow do GitHub Pages usa `/<nome do repositório>/`.
- **Versão** ao lado do WJProMaster na página inicial e do nome de cada app (`%WJ_VERSAO%` no HTML, `__VERSAO__` no código): `<version do package.json>.<GITHUB_RUN_NUMBER>`
  (`__VERSAO__` em `vite.config.ts`; em desenvolvimento termina em `.dev`). O último número sobe sozinho a cada
  publicação; os três primeiros só mudam editando `version` no `package.json` (entregas grandes).
- Offline: **cache primeiro também nas páginas** (abrir não espera a rede; versão nova pela faixa). O build gera `precache.json` (todos os arquivos) e carimba a versão do cache no `sw.js`
  (plugin `offline` em `vite.config.ts`). O service worker guarda na instalação só as páginas e os
  arquivos pequenos; o kernel `.wasm` (~23 MB, 7 MB comprimido) é guardado quando o WJCAD termina de
  carregá-lo (mensagem `guardar`, reaproveitando o cache HTTP: nada é baixado duas vezes). Não editar
  a versão do cache à mão. Versão nova publicada com o app aberto: faixa "Versão nova do WJProMaster disponível → Atualizar"
  (`src/comum/atualizacao.ts`, `registrarComAtualizacao` em todas as páginas; confere ao voltar para o app e a cada 30 min).
- **Várias janelas** (`src/comum/janelas.ts`): com um documento aberto, abrir/criar outro (peça, montagem, desenho, do
  cofre ou do aparelho) vai para uma janela nova. Salvamento automático e vínculo com o cofre ficam por janela
  (`chave@<id>`, id em `window.name`) além da chave comum (usada para passar documento entre apps, `#abrir-autosave`).
  Montagem e desenho se atualizam do cofre ao voltar para a janela (`visibilitychange`). Planos padrão começam ocultos.
- **Booleanas do OpenCascade (aprendido no WJGoldDiamond)**: usar `BRepAlgoAPI_*` com `SetArguments/SetTools`
  (várias ferramentas de uma vez, podem se cruzar) e conferir o resultado pelo volume (`segura` em
  `src/joia/geometria.ts`); compostos sobrepostos e a simplificação do replicad quebram sólidos sem erro.
  Evitar **arestas exatamente coincidentes** (ponta de tubo = esfera, tubo espelhado encostando no eixo, plano
  passando por aresta do perfil): aparar 0,6·r ou folgar 0,02 mm deixa 3–5× mais rápido e correto.
  Superfícies analíticas (toro, cilindro, plano) são bem mais rápidas que B-spline (loft) nos cortes.
  Fio de Ø variável: varredura com `Law_Linear` (`genericSweep` com `law`), não loft (autointercepta em voltas fechadas).
- **Dividir com regiões (10/11/2026)**: `cortarPorFaces` em `regenerar.ts` usa um `BRepAlgoAPI_Splitter` só (todas as
  faces de corte de uma vez) e confere a soma dos volumes (o par intersect/cut com prisma no sólido facetado de STL
  devolvia lascas de 0,0007 mm³ sem erro). Regiões casadas por assinatura em `casarRegioes` (um para um, tolerância
  0,5·∛V); desmarcadas do mesmo corpo original são unidas com `fundir`. As malhas das regiões (destaque do painel)
  saem só na prévia (`ctx.previa`) e **antes** do `makeCompound`, que apaga as formas de entrada.
- **STL → sólido**: o STL do Johann (HeadPhones Holder, 16 286 triângulos, fechado) vira sólido válido em 12 s na forma
  exata; simplificado para 10 000 fica **inválido** (+2 % de volume, corte perde metade). Por isso a janela "STL grande"
  e o "Converter em sólido" do Dividir oferecem a forma exata (até `LIMITE_SOLIDO_EXATO` = 50 000) e o kernel avisa
  sólido de STL inválido (`BRepCheck_Analyzer`). Tempos nessa peça (Node): reconstruir só o importado ≈ 8,6 s (malha
  e topologia de 14 784 faces); Mover corpo 16 s → 2,3 s e Dividir ≈ 3,6 s depois do índice por plano no
  rastreador de faces (`facesRecurso.ts`) e do plano da face sem `f.center`.
- **Gemas livres (WJGoldDiamond J9a, 21/11/2026)**: hastes = **cápsulas por revolução** (`capsulaRev`, um sólido
  só) com raios levemente diferentes nas juntas (esferas concêntricas iguais = faces coincidentes): a união das
  garras do modelo caiu de 10,6 para 3,9 s. Assento das gemas livres em **polígono de 16 lados** (plano × cilindro é
  analítico; spline × cilindro não): corte 7,4 → 4,0 s. Cortar as garras à parte e unir depois ficou **pior** (54 s:
  as faces do assento ficam no mesmo plano no corpo e na garra). Lascas soltas do corte (< 0,5 mm³) saem em
  `semLascas`. Aro dividido com **afastamento**: cunha do topo cortada + loft do meio perfil de cada lado
  (recuado 0,01 mm, passando 3° para dentro do aro). Modelo "Anel folhas com oval": 22,5 s em Node, ~26 s no
  navegador do teste (prévia na hora).
- **Foto, fios, folhas e concordância (WJGoldDiamond J9b, 25/11/2026)**: versão final **na malha** (`src/joia/final.ts`):
  o OpenCascade só faz as peças (`pecas()` em `geometria.ts`), fios avançados (`fios.ts`), folhas (`folhas.ts`) e
  esculturas são malhas, união e cortes (assentos, ramos do aro dividido) no `manifold-3d`; STEP segue por
  `construir()` (só a parte paramétrica). Concordância (`concordancia.ts`) = **fechamento morfológico** (dilatar/erodir R)
  em voxels só perto das junções; o enchimento menos os assentos é unido (só acrescenta metal; migalhas < 0,5 mm³
  saem; peças soltas que já existiam são aceitas na conferência). **Suavização Laplaciana descartada** (deforma tudo).
  Folha: dobra em V e nervura estreita cruzavam a face de baixo → dobra arredondada (raio ≥ espessura) e nervura
  ≥ 1,2·√(2·prof·e). Trançado em voluta muito fechada não é fundível. Câmera da foto por Levenberg–Marquardt
  (`referencia.ts`; 4 pares acertam também o foco); perspectiva **só** no modo "câmera da foto". `malhaVista` usa
  normais com quebra de 35°. Toque sintético do Playwright não tem captura de ponteiro: `setPointerCapture` em
  try (vista da joia e editor de esboço). Modelo "Anel folhas com oval": 2,89 g, ~5 s com concordância.
- **Malha × B-Rep (WJGoldDiamond J8)**: escultura fica em malha; para peso/área/STL a joia do OpenCascade é
  tesselada (`mesh`, tol. 0,01 mm; volume ~0,5 % abaixo do exato), soldada (`Mesh.merge`) e unida no
  `manifold-3d` (centenas de ms). Não unir malha densa no OpenCascade (milhares de faces = minutos).
  `manifold-3d` entra com `overrides` no `pnpm-workspace.yaml` cortando as dependências do editor CAD do pacote
  (gltf-transform, sharp, esbuild-wasm…): só `manifold.js` + `manifold.wasm` são usados.
- **WJVideoMaker — armadilhas (08/11/2026):** o `AudioSampleSource` da `mediabunny` exige taxa e canais
  constantes (a opção `transform` não aceita taxas que mudam): todo áudio passa pelo `Reamostrador`
  (`src/video/audio.ts`, 48 kHz estéreo, com a velocidade). O Chromium de testes recusa nome com acento
  no OPFS (`TypeMismatchError`): gravar com nome interno ASCII e renomear o `File` ao entregar. No
  Playwright, um toque logo depois de um arraste com o dedo (< ~0,5 s) não gera `click` (Chrome móvel):
  pausar no roteiro. Guardar `FileSystemDirectoryHandle` do OPFS no IndexedDB derruba o Chromium de
  testes (no tablet funciona). Carregar a `mediabunny` de dois caminhos na mesma página dá aviso de
  "carregada duas vezes": nos testes, gerar/conferir mídia numa aba à parte.

## Escala real 1:1 na vista 3D (21/11/2026)
- Câmera ortográfica com frustum em pixels: `camera.zoom` = px CSS por mm; escala real = `zoom = lerPxPorMm()`.
  `Viewport.travarEscala(px, plano, giroLivre)`: no esboço `giroLivre=false` (sem giro); na vista 3D `true` (só zoom travado).
  Guarda `zoomAntesEscala` e volta a ele ao soltar. `aplicarEscalaReal()` (main.ts) decide esboço × vista 3D; `sairEsboco`
  chama de novo. Estado 3D em `sessionStorage` (por janela), declarado logo após `new Viewport` (evita TDZ).
- `enquadrar()` travado na vista 3D só recentra (último ponto tocado via raycast no `pointerup` curto, senão centro da peça).


## Biblioteca de componentes de fixação (21/11/2026, pedido C2)

- Código em `src/biblioteca/` (puro, sem DOM exceto `painel.ts`): `dados.ts` (tabelas; `conferencia` "norma" ou "aproximada"),
  `gerar.ts` (Documento WJCAD por forma; `Construtor` de extrusões no plano XZ e revoluções no XY em torno do eixo Y),
  `encaixe.ts` (furos, entrada, pose, mates, furos iguais, comprimento sugerido), `busca.ts`, `painel.ts`, `cofre.ts`.
  Ligação na Montagem: `abrirBiblioteca`, `tocarFuroBiblioteca`, `encaixarNoFuro` em `src/montagem/main.ts`.
- Convenção: **eixo Y**, apoio em y = 0 (cabeça/porca/arruela em +Y, haste em −Y). Os mates usam o eixo `Y` e o plano `XZ` de
  referência da peça (`{tipo:"eixo",id:"Y"}`, `{tipo:"plano",id:"XZ"}`): "alinhado" na coincidência (o +Y do fixador = normal da face de apoio).
- **Armadilhas**: (1) o índice de uma face na malha é a **posição da trinca** em `malha.faces` (início, quantidade, id) — não o terceiro
  valor; (2) "furo" = cilindro com a normal da malha apontando para o eixo (a assinatura da face não diz se é côncava); (3) o primeiro
  componente da montagem entra **fixo** — o solver move o fixador; (4) rosca real vem do recurso `rosca` com a face descrita pela
  geometria (cilindro Ø d), sem regenerar antes; (5) `gravarArquivoFixo` aceita `cartao` para o cartão do cofre já nascer preenchido;
  (6) só arruelas e porcas empilham (`propriedades.grupo`): a cabeça do parafuso não.
- Roteiro de tablet: `scripts/roteiro-biblioteca.cjs` — a montagem de teste precisa de **GO-OUT** gravado no arquivo, senão o app abre a
  pergunta "GO-OUT ou consulta" e o roteiro espera para sempre.

## Gerador de engrenagens (25/11/2026, pedido C3)

- Motor puro `src/biblioteca/engrenagens.ts` (geometria, contornos como `Trecho[]` = curva por pontos exatos / linha / arco, pares,
  `poseDoPar` com `quatDeBase`), sólido `src/kernel/engrenagem.ts` (`solidoEngrenagem`), painel `painelEngrenagens.ts` (caixas do
  `formulario.ts`, usadas no recurso da Peça e na aba da Montagem), cofre `pecaDeEngrenagem`. Recurso `engrenagem` em `model.ts`
  (`ParamEngrenagem` achatado no recurso; `PARAM_ENGRENAGEM_PADRAO`).
- **Cotas de diâmetro no modelo** (27/11/2026, pedido C6): caixa "Cotas no modelo" no painel (`caixasDeCotas` em `painelEngrenagens.ts`, vale
  na Peça e na Montagem): Diâmetro externo / primitivo (e **interno** só na interna: externo = aro, primitivo = d, interno = ponta da).
  `cotasEngrenagem.ts` (puro) dá as linhas de cota no referencial da peça (eixo Y): plano da face de trás (y = largura; cônica em y = 0,
  onde está a face maior plana e o Ø externo é o dela), externo ao longo de +X, primitivo ao longo de Z (tracejado), interno a 45°;
  valor = `geometria()`, igual às linhas "Valores calculados". `desenhoCotasEngrenagem.ts` desenha em `viewport.grupoEsboco` (LineSegments
  sem teste de profundidade + setas) com os rótulos de `CotasNoModelo` (só leitura). Marcar/desmarcar grava `PrefsCad.engCotas`
  (padrão nenhuma) e avisa por `aoMudarCotasEngrenagem`: **só a vista, sem regenerar**. Peça: `atualizarCotasEngrenagem` no fim de
  `renderizarComando` (comando Engrenagem aberto); Montagem: aba Engrenagens aberta, nas engrenagens selecionadas ou em todas. **Armadilha**:
  a Peça regrava o objeto `prefs` inteiro em `jlscad:interface`; por isso `prefs.engCotas` é atualizado no mesmo ouvinte (senão o
  próximo `salvarPrefs` desfaz a escolha).
- **Armadilhas**: (1) `makeBSplineApproximation` com grau até 6 desvia ~5 µm entre os pontos; **grau 3** com 24 pontos dá nanômetros;
  (2) arestas retas/arcos são ligadas às **pontas reais** das B-splines (senão `assembleWire` dá "disconnected wire");
  (3) `twistExtrude` do replicad não aceita sentido: torção própria com `makeHelix(..., lefthand)` como espinha auxiliar
  (hélice à direita = θ diminui ao subir em +Y); (4) booleanas com centenas de faces helicoidais custam 5–10 s: interna = face com furo
  (`addHolesInFace`) ou cascas + `makeSolid`; sem-fim = seção em espiral de Arquimedes torcida; (5) varredura com lei de escala
  (`complexExtrude`) aproxima as superfícies (espessura 1 % menor): cônica por **loft regrado**; (6) no Tredgold o ângulo desenvolvido
  vai de −passo até 2π·cos δ: desenrolar o `atan2` pelo ponto anterior; (7) medir espessura por casca fina ∩ sólido precisa de altura ≥ 1 mm
  (fatia de 0,02 mm erra 1 %); (8) `shape.rotate/translate/intersect` do replicad apagam o original: `clone()` antes de reusar.
- Montagem: com a aba Engrenagens aberta, o toque no modelo marca/desmarca componentes (até 2); o par fica preso por **Travar** (refs
  `{tipo:"eixo",id:"Y"}` das duas peças, `rel` = pose relativa). `window.__asm.selecionar(ids)` (só em DEV) para o roteiro.
## Desempenho da reconstrução (24/11/2026, P1 "filete lento na 2ª feature")

- Medido: o kernel **não** era o gargalo (Caixa 60×60 + filete R6 = 40–120 ms no Node). As causas estavam no caminho
  interface ↔ worker:
  1. **Armadilha**: `destacarEntidades`, `mostrarPrevia` e `mostrarRegiao` faziam `material.dispose()` a cada toque. No
     three.js isso apaga o **programa de shader** quando ninguém mais o usa, e o quadro seguinte **compila de novo** (1–2
     programas por toque; 8 no 1º toque da sessão). Numa GPU de tablet cada um custa 50–300 ms. Agora os materiais são
     **fixos** (`materialFixo` em `src/viewport.ts`, chave por cor/uso; `limparGrupo` só libera geometria) e
     `aquecerShaders` os compila em segundo plano (`compileAsync`) quando a primeira peça aparece. **Nunca** descartar
     material de destaque ou de prévia; material novo por objeto só se ele for raro.
  2. O ✓ reconstruía de novo o mesmo estado da prévia (e, com a prévia ainda no worker, esperava ela, desenhava e
     depois mandava outra). `ClienteKernel` (`src/kernel/cliente.ts`) agora compara a **chave do estado** (`features` +
     planificado, conteúdo grande pela assinatura) e entrega o resultado pronto (ou marca a reconstrução em voo como a
     final, sem o vermelho). A prévia nunca muda a geometria (o Dividir só acrescenta as regiões), então é seguro.
  3. **Fila do worker**: só uma reconstrução em voo; a que espera é substituída pela mais nova (prévia cancelada a cada
     toque); `medir`/`exportar`… esperam atrás dela, na ordem. Os pedidos são copiados (JSON) ao entrar na fila. O toque
     não espera mais 80 ms (`regenerarPrevia(0)`): a fila já agrupa.
  4. O material removido (vermelho) é uma booleana a mais (metade do tempo de um filete): `previaDepois` no
     `regenerar` guarda antes/depois, o worker manda a peça (`regenerado`) e depois `previa` — e nem calcula se outro
     pedido de reconstrução chegou nesse meio (`setTimeout(0)` para deixá-lo entrar).
  5. `viewport.tamanho()` lia `clientWidth` (layout forçado no meio do toque): agora vem do renderizador (o
     `ResizeObserver` o mantém igual ao da câmera).
- Medição: `marcar()` (`src/comum/medicao.ts`) põe marcas `toque`, `cmd:abrir`, `cmd:ok`, `kernel:envio/volta/aplicado`,
  `peca:tela`, `previa:aplicada/tela`, `salvar:ini/fim` no painel Desempenho do navegador; o kernel devolve `etapas`
  (recursos, prévia, malha, topologia). `scripts/roteiro-desempenho.cjs` (tablet; `FOLGA`, `LENTO`) monta a tabela;
  `scripts/teste-desempenho.ts` (no `pnpm teste`) guarda o kernel e a lógica da fila.

## WJSlicer3D — perfis em camadas (L0, 26/11/2026)
- `esquema.ts` é a fonte dos parâmetros: id = chave do `Processo` achatada (`vBalanco.2`, `arvore.angulo`); `origem` processo/projeto/maquina/material/novo; campos `novo` têm `padrao` neutro e estado ≠ motor (🔶 `naoAplicado`, ou `oculto` para G-code, temperaturas, ventoinhas); `percentual` guarda fração 0–1. Campo novo do motor = uma linha na tabela + o campo em `Processo`/`perfis.ts` (o teste barra id sem par).
- `camadas.ts`: o motor ainda lê `Processo` + `Ajustes`; `resolver()` devolve o `Processo` e `ajustesDe()` o `Ajustes`. As preferências da tela (`pref.ajustes`, localStorage) continuam como estavam e viram diferenças em `diferencasDeAjustes()` no momento de fatiar/salvar. Valor fora do esquema (id, tipo ou limite) é descartado (`limparDiferencas`).
- `.wjprf`: fora de `EXT_DA_FACE`/`APPS` de propósito (igual ao `.wjcus`). A exclusão fica como marca (`excluido`) para propagar entre aparelhos. Sem UI ainda (L2).
- Armadilha: o perfil de sistema 0,12 mm tem MAIS camadas de fundo que "altura 0,12 sobre o padrão" (mantém a espessura em mm); o teste confere os dois caminhos.

## Faixa rolável e aba Toolbox (27/11/2026, pedido C5)

- `src/comum/faixaRolavel.ts` (+ `.css`): `tornarFaixaRolavel(faixa)` embrulha a faixa (`.faixa-comandos` do WJCAD e `.wj-faixa` da casca das
  outras faces) em `.faixa-rol`, com barra fina (14 px computador, 44 px tablet, 28 px celular), setas ‹ ›, roda sem Shift, arrastar com
  o mouse em área sem botão e um `MutationObserver` (a faixa é refeita por `innerHTML` a cada render: mantém a posição na mesma aba e
  traz o `aria-pressed` para a vista). Idempotente; chamada em `renderizarAbas` (Peça, Montagem, Desenho) e na `casca.ts`. Armadilha:
  seta/barra só somem a ≤ 8 px do fim (padding da faixa), senão a seta cobre o último botão.
- Aba `toolbox` em `src/comandos.ts` (`IdAba`) e em `ABAS_M` da Montagem. `Comando.soMontagem` = desabilitado na Peça com selo e aviso.
  Montagem: `abrirBiblioteca("fixacao" | "engrenagens")`; o botão ativo segue `estadoBib.aba`.
- Roteiros: o da biblioteca/engrenagens tocam na aba Toolbox antes; no ambiente da sessão o arrasto com mouse do `roteiro-biblioteca.cjs`
  (passo da arruela) já falhava antes desta mudança. Páginas abrem vazias com `#novo` (Peça, Montagem, Desenho).

## WJSlicer3D — paredes (M1, 27/11/2026)
- `paredes.ts` (`GeradorM1`) só é criado na camada quando algo da M1 está ligado (`geradorParedes = "larguraVariavel"`, `preenchimentoVaos`, `umaParedeTopo` numa camada com superfície de topo): com os padrões o caminho é o clássico, byte a byte (o `teste-paredes.ts` compara tempo e massa com os valores medidos antes da M1 por igualdade exata — mudou de propósito = decisão registrada e números novos ali).
- **Espessura local = raio** na normal (esquerda do laço = dentro do material) até o 1º segmento do corte (`indexar` em baldes de 1 mm + `raio`), não esqueleto da grade: exato e barato (raio ≤ 2× a profundidade das paredes). Raio que acha um lado inclinado além do **ângulo de transição** = parte grossa (cantos vivos ficam clássicos). Na ponta da parte fina (raio na direção do comprimento) o laço fica clássico; o filete do meio é **esticado** até a ponta (`esticar`).
- Pilha (`pilhaVariavel`): nº de filetes cuja soma nominal mais se aproxima de T (1 a 2×paredes), sobra dividida **igual** pelos `geradorParedesTransicao` níveis de dentro (o do meio conta 1), corrigido para ficar entre a largura mínima e 2× a linha; T ≥ 2× profundidade = clássico. Filtro: trecho com outro nº de filetes mais curto que `geradorFiltro` mm herda o vizinho.
- Filete do meio e vão saem da **sonda** (curva de nível rasa, ½ do detalhe mínimo): ponto médio do raio. Os dois lados acham o mesmo eixo: cada trecho seguido, **um por vez**, reserva as células e o seguinte é descartado onde já há reserva (conferir a reserva uma vez por laço deixava os dois lados — bug pego no teste: vão impresso duas vezes).
- Armadilhas: (1) a curva de nível clássica junto ao eixo de uma parte fina vira **ilhas minúsculas** (largura ~0,06 mm) com normais ruins — na largura variável laço com 2·área/perímetro < 0,35× a linha é descartado; (2) pedaço curto entre mudanças de largura não pode ser descartado pelo comprimento (só o trecho contínuo inteiro), senão as pontas da placa somem; (3) largura variável sai como **trechos de largura constante** (pedaço novo quando a cobertura muda > 0,02 mm): o `fatiar.ts` continua com `espacamento(t.w)` por trecho, sem largura por segmento.
- Vãos: cobertura das paredes clássicas que existem na espessura T (`coberturaClassica`); vão entre o detalhe mínimo e uma linha de sólido vira filete central (parte `vaos`, velocidade `vVaos`) e as células dele saem do preenchimento (`semPreench`).
- Uma parede no topo: máscara = dentro nesta camada e fora na de cima (aberta pelo limite/2 quando há limite); paredes internas cortadas ali (fora das partes finas) e o campo do preenchimento é deslocado nessas células (`campoP`) para começar logo depois da externa. Perímetro pequeno: laço (inteiro) mais curto que o limite anda em `vPerimetroPequeno`.

## WJSlicer3D — costura e ordem das paredes (M2, 27/11/2026)
- `costura.ts` (puro) + ganchos em `caminhos.ts` e `fatiar.ts`. Com os padrões (`COSTURA_PADRAO` em `perfis.ts`) **nada roda**: a flag `m2` de `gerarCamada` só liga com alguma opção mudada; `teste-costura.ts` compara tempo e massa por igualdade exata com os valores de antes (cubo/cilindro/balanço + mesa com 2 cópias, borda, saia e suporte).
- Com a M2 ligada a costura de **todo laço de parede é escolhida em `caminhos.ts`, ilha por ilha, antes de ligar o preenchimento** (o laço é girado para começar em `pts[0]` e ganha `costura: true`; o `emitir` do `fatiar.ts` não procura mais o ponto mais perto). "Mais próxima" com a M2 ligada usa a ponta do trecho anterior (1º trecho: fim da camada de baixo, `ctx.fimAnterior`). O preenchimento passa a partir do **fim real** da última parede (`pontaFinal`); sem a M2 continua no `pts[0]` antigo (que não é onde o bico parou: diferença conhecida do padrão, mantida para não mudar o resultado).
- Alinhada: referência = costuras da camada de baixo (`ctx.costuras`) **e as já escolhidas nesta camada** (senão cada laço da 1ª camada escolhe um canto diferente e fica nele para sempre); custo = distância − 1 mm × nota de canto (giro medido a ±0,6 mm, > 30°; côncavo vale 1, convexo 0,7). Atrás = +Y, empate pelo menor X. Aleatória: sorteio determinístico por camada.
- Armadilha: os contornos vêm **simplificados** (vértices só nos cantos de um cubo): recuar a costura alternada ou projetar a saída do desvio **por vértice** pula um lado inteiro — `recuar` insere um ponto à distância exata e `desviar` projeta no segmento mais perto.
- Rampa: laço vira pedaços abertos (rampa subindo em `passos`, resto, rampa de novo descendo); em cada ponto as duas passadas somam um filete: **material igual**, caminho + comprimento da rampa. Vão: laço aberto `vão × 0,4 mm` mais curto. Limpeza (`limpar`/`limparAntes`, uma largura de linha à esquerda = dentro) é executada no `emitir`; laço cortado pela pintura perde a limpeza.
- Ordem das paredes: `porNivel[ilha][k]` (k = voltas para os filetes do meio da M1); padrão = filetes do meio, voltas-1 … 0 (igual a antes). "Interna, externa, interna" = 2ª, externa, 3ª…, filetes do meio (escolha nossa).
- Evitar cruzar: passada final em `gerarCamada` sobre os trechos da peça (antes do suporte e da borda); deslocamento que passa por campo < ½ do nível da parede externa segue pelo contorno entre a externa e a 2ª parede (volta mais curta, até 4 desvios, `evitarCruzarDesvio` = a mais permitido, 0 = sem limite); vai no trecho como `via` + `viaDe`, e o `fatiar.ts` só usa se o bico estiver em `viaDe` (cores e cópias podem mudar a ordem). Retração continua pela regra de antes (comprimento total).
- Medido no cubo P1S: o material total muda um pouco com a costura (âncoras do preenchimento partem de outro ponto), o das paredes não; limpeza a 1 mm/s soma ~42 s de deslocamento mas o total sobe menos (o tempo mínimo de camada desacelera menos).

## WJSlicer3D — casca nova (L1a, 27/11/2026)

- **Estrutura** (`slicer/index.html`, `src/slicer/main.ts`, `slicer.css`, `icones.ts`): barra de topo (Arquivo ▾, Salvar, desfazer/refazer da pintura, Calibrar ▾) + abas
  **Início · Preparar · Prévia · Bancada** (`irPara()`; `body[data-aba]` esconde o que não é da aba por CSS). Barra lateral rolável: em **Preparar** =
  Peças na mesa, Pintura (só ligada), Impressora, Filamento (4 posições + custo das trocas) e Processo; em **Prévia** = resultado (tempo, material, tabela por
  cor e por caminho). Largura 380 px (computador), 360 px (tablet, `body.disp-tablet`), **gaveta** no celular (`.sl-gaveta`, classe `sl-gaveta-aberta`).
  Barra de ferramentas embaixo da vista (só Preparar). **Armadilha**: o `body` tem `data-aba`; seletores de clique usam `button[data-aba]` (um `closest("[data-aba]")` casava o `body` e a gaveta nunca abria).
- **Processo**: Global | Objetos (desabilitado "em breve"); seis abas (Qualidade, Resistência, Velocidade, Suporte, Multimaterial, Outros). Na L1a eram **só os campos
  de hoje**; a **L1b (abaixo) trocou isso pelo painel gerado do esquema**.
- **Perfil de processo na tela** (`pref.perfil` = `"s:<id>"` sistema ou `"u:<id>"` usuário): escolher um perfil traz os valores dele (menos suporte, borda e saia, que são do
  projeto). Desde a L1b o selo ↺ confere **todos** os campos do perfil (veja "Painel gerado" abaixo). `adivinharPerfil()` (6 campos) só escolhe o rótulo de preferência/projeto antigo.
- **Perfis do usuário**: lista em `localStorage["wjslicer:perfis"]` (`perfisUsuario.ts`) e no cofre (`sincronizarPerfisCofre()`: em fila, mescla com `juntarPerfis`,
  só grava se houver perfil ou arquivo no cofre, erro de cofre é ignorado). Menu 💾 (`#sl-perfil-menu`): salvar alterações, salvar como novo, renomear, excluir.
  Um perfil do usuário guarda só as diferenças dos campos do perfil (todos, menos suporte/borda/saia) sobre o perfil de sistema de que herda.
- **Bancada**: as telas de `orcamentoUi.ts` abrem **dentro** da aba (`ctx.raiz` = `#sl-bancada-area`, `.or-tela` vira `position:absolute` ali); `abrirProposta` passou a ser exportado.
  O botão Cofre da Bancada clica na aba flutuante `.wjc-aba` do `instalarPainelCofre`.
- **Ferramentas** (§3.10) ligadas: ＋ Objeto, Organizar (reenvia `mesa` ao worker), Auto-orientar (= "Melhor apoio"), Girar X/Y/Z, Pintar; Mover, Cortar e Medir ficam
  desabilitados "em breve". **Desfazer/Refazer da pintura** no topo (`refazerPilha`, zerada por pintura nova e ao abrir projeto).
- Prévia: ao entrar na aba as camadas ligam sozinhas (`ligarPrevia(true)`), ao sair desligam; a pintura só age na vista em Preparar (`aplicarPintura()`).
  Resumo flutuante `#sl-mini` (tempo, material, trocas) na mesa. Roteiro: `scripts/roteiro-slicer-layout.cjs`.

## WJSlicer3D — painel de processo gerado do esquema (L1b, 28/11/2026)

- **Arquivos**: `painel.ts` (puro, `scripts/teste-painel.ts`), `painelUi.ts` (DOM), `slicer/index.html` (`#sl-nivel`, `#sl-busca`, `#sl-pabs`, `#sl-painel-campos`), `slicer.css`.
  Os 6 painéis são **gerados de `esquema.ts`**: campo novo no esquema = aparece na tela, na busca e no ↺ sem mexer em mais nada. Fora do painel: ocultos (⚪/⛔) e as
  abas `impressora`/`filamento` (⚙, L3). Hoje 177 campos (Qualidade 67, Resistência 15, Velocidade 35, Suporte 16, Multimaterial 37, Outros 7; eram 216 antes da L2).
- **Plano completo**: `pref.plano` (localStorage) = **todas as diferenças** sobre o "0,20 mm Padrão" da impressora; é o que o worker recebe (`perfilDoProjeto()`) e o
  `.wjslc` grava (`perfil`). `pref.ajustes` (9 campos) virou **derivado** (`gravarPlano()` recalcula; orçamento e mesa ainda leem dele). `valoresAtuais()` = valores completos em cache.
  Preferência antiga (sem `plano`) migra por `diferencasDeAjustes`. Funções de edição em `painel.ts`: `definirValor`, `voltarCampos`, `aplicarValoresDoPerfil`
  (trocar perfil: traz os valores e mantém suporte/borda/saia = `FORA_DO_PERFIL`), `diferencasParaPerfil` (perfil do usuário), `alterados` (selo ↺).
- **Nível** (chave Avançado, `pref.nivel`): Simples ⊂ Avançado ⊂ Especialista pelo `nivel` de cada campo; padrão Simples (21 campos; os 9 da L1a estão nele).
  Grupo começa **aberto** se tem campo Simples, senão recolhido (o estado aberto/recolhido é lembrado na sessão da página). **Busca** (sem acento, todas as palavras; rótulo,
  grupo, aba, id, nota e opções) acha em todas as abas e níveis, mostra "Aba › Grupo" e nunca os ocultos. Só a aba aberta é desenhada; `atualizar()` refaz só ↺ e "visível se".
- **Campo por tipo**: número/percentual = `<input type=number>` (percentual em %, limites do esquema, valor fora vira o limite; a calculadora comum liga sozinha),
  inteiro = − campo + , booleano = caixa, lista/padrão = select, texto = campo (Observações = textarea), `preenchimento` = deslizante. `data-campo="<id>"` no controle,
  `#sl-cp-<id>` na linha (ponto vira hífen), `[data-voltar=<id>]` no ↺ — **os roteiros usam esses seletores** (os ids antigos `#sl-altura`, `#sl-paredes`… saíram).
- **Selos** ✅🟡🔶 em todo campo (✅ mais claro); 🔶 guarda o valor no perfil/projeto e **não muda o motor** (nada finge funcionar).
- **Armadilhas**: grupo recolhido deixa o controle invisível (roteiro precisa abrir o grupo: `rolar()` do `roteiro-slicer-painel.cjs`); `.sl-legenda` já é a legenda da
  Prévia (a dos selos é `.sl-legenda-selos`); no Playwright `fill()` em `type=number` não aceita vírgula. Roteiros: `roteiro-slicer-painel.cjs` (por aba) e
  `roteiro-slicer-layout.cjs`, `roteiro-slicer.cjs` adaptados.

## WJSlicer3D — L2: abas Velocidade, Suporte e Outros ligadas ao motor (28/11/2026)

- **Escopo reduzido (Johann, 28/11)**: o WJSlicer3D é só ferramenta de **orçamento** (tempo e massa). Campo que não muda tempo nem massa fica **oculto** (`estado: "oculto"`
  no `esquema.ts`; guarda o valor de fábrica para a importação de perfis, nunca aparece na tela nem na busca). Nenhum arquivo do motor foi tocado na L2.
- **Ocultados** (eram 🔶 ou sem efeito comprovado): Velocidade → suavizar extrusão (3); Suporte → estilo, balanços pequenos, regiões críticas, pontes longas, jangada (5),
  avançado novo (densidade/expansão da 1ª camada, Z do fundo, padrão da base/interface, ângulo, expansão, não apoiar pontes, altura independente, paredes do suporte),
  árvore preenchida e borda automática, **`suporteTipo`** (só migra projeto antigo; o tipo de verdade é `suporte`) e **`interfaceFundo`** (o motor só faz interface sob o
  contato); Outros → voltas/altura/tipo/filamento mínimo da saia, tipo e orelhas da borda, modo especial inteiro (sequência, vaso, pele felpuda). Total: 177 campos na tela.
- **Teste por campo** (`scripts/teste-abas.ts`, ~50 s): para cada campo visível das 3 abas (menos Observações, que é só anotação do perfil) tenta metade, dobro, outro item da
  lista ou o contrário em 7 cenários × P1S/Kobra 3 (cubo; balanço com suporte normal/árvore + borda + saia; base larga para `soNaMesa`; parede inclinada ~42° para a faixa
  de 50–75 % do balanço; placa fina + cubo pequeno para vãos e perímetro pequeno; balanço pintado) e exige tempo ou massa diferente em algum cenário em que o campo está
  visível. Campo novo nessas abas que não mudar o resultado **derruba o teste**: ou o esquema o oculta ou o motor passa a usá-lo.
- **Armadilha**: `vBalanco.2` só aparece no teste com a parede inclinada (balanço de 50–75 % do filete por camada); `jParedeExt` & cia. só mexem no Kobra 3 (jerk por recurso).
- Roteiro `roteiro-slicer-painel.cjs` ganhou o passo L2 (edita aceleração, jerk, deslocamento, ponte, suporte normal/árvore, borda; busca não acha os escondidos).

## Régua em escala real (WJCAD, 30/11/2026)

- `src/ui/regua.ts` (DOM) + `src/ui/reguaCalculo.ts` (contas puras, `scripts/teste-regua.ts`). Botão na barra de vistas da peça
  e na aba **Avaliar** (Escala 1:1 da peça + Régua; comandos `escala3d` e `regua` em `comandoAvaliar`, `src/main.ts`).
- **Sem calibração própria**: lê `jlscad:pxPorMm` (calibração salva, ficha do aparelho ou calibração com o usuário), a mesma
  do Escala real 1:1; o botão "Calibrar" do painel reabre a calibração.
- **"Só o modelo"** (02/12/2026): com a Escala 1:1 da peça ligada (`escala3D && !editor`) aparece um botão no canto superior direito da vista
  (`sincronizarSoModelo`, `src/main.ts`) que põe `body.so-modelo` (CSS: esconde topo, comandos, árvore, alças, vistas, rodapé; **`grid-template-rows: minmax(0,1fr)`
  no body é obrigatório**, senão a vista fica com altura 0 quando as linhas somem). Desligar a escala ou abrir esboço sai do modo; o zoom 1:1 não muda.
  Roteiro: `scripts/roteiro-so-modelo.cjs`.
- Estado (horizontal/vertical, ponteiros, mm inteiro, posição) em `localStorage` `wjcad:regua`; evento `wjcad:regua` avisa a
  barra de vistas (botão pressionado).
- Armadilha: `touch-action: none` precisa estar no CSS (`.regua-faixa`), não em `style.touchAction`, porque `posicionarFaixa`
  reescreve o `style.cssText` e apaga a propriedade; sem ela o navegador cancela o arrasto por toque (`pointercancel`).
- A leitura desconta a borda da faixa (`clientLeft`/`clientTop`) ao converter o clique em mm (senão erra 0,2 mm).

## WJSlicer3D — ferramentas da mesa (T1, 02/12/2026)

- **Matemática pura** em `malha.ts` (`scripts/teste-mesa.ts`): `girarGraus`, `escalarMalha` (fator 1 %–10 000 %), `apoiarNaFace` (Rodrigues, normal do triângulo → −Z), `autoOrientar` (6 posições + normais dos 24 maiores grupos de triângulos; custo = Σ área projetada × altura dos triângulos de balanço > 45°; escolhe a menor altura entre as de suporte ≤ menor + 2 % do volume; 56 ms numa esfera de 14 400 triângulos, no worker), `limitarNaMesa`, `acharLugar` (grade de 2 mm). Toda transformação termina em `centralizar` (Z mínimo 0, caixa centrada): a peça nunca fica abaixo da mesa nem no ar; **Z do Mover é fixo em 0**.
- **Worker** (`worker.ts`): pedidos `girarGraus`, `escala`, `apoiarFace`, `mover`, `desfazerMesa`, `refazerMesa`; o `apoio` antigo passou a chamar `autoOrientar` (e devolve `nota`). **Desfazer/refazer da mesa** = pilha de fotos (50) da lista de peças (as malhas são imutáveis: a foto guarda só referências); a **pintura de agora é mantida** ao desfazer (`restaurar`). `manual` = o usuário mexeu numa cópia: peças novas/cópias vão para o primeiro lugar livre e giros/escala só limitam à borda; **Organizar** (botão, `desfazivel`) volta ao automático. Pedidos do mesmo worker são **sequenciais**: um fatiamento em andamento atrasa mover/desfazer (o roteiro espera a mudança chegar).
- **Vista** (`vista.ts`): `moverAtivo`/`girarAtivo`/`faceAtiva`; arraste só com **caneta ou botão esquerdo** (listener de captura no contêiner, como a pintura); **dedo navega**; a vista move a malha na hora (limitada à mesa) e só avisa o motor ao soltar; anel laranja gira em Z (passo de 1°); cruz X/Y de referência no modo Mover; `paraTela()` (px da página) serve aos roteiros. Cópias sobrepostas ficam vermelhas junto das que passam da borda (`foraDaMesa`).
- **Torre de purga arrastável**: só aparece depois de fatiar com troca de cor e torre ligada (`resultado.trocas.torreOcupa > 0`); arrastar grava `torreAuto=false`, `torreX`, `torreY` (canto, passo de 0,5 mm) no plano do projeto e refaz o orçamento. **Em posição automática o motor não escolhe lugar (só confere o espaço)**: a torre é mostrada, mais clara, no canto de trás à direita. O desfazer da mesa **não** desfaz a torre (volta pelo ↺ do campo).
- **Gancho de teste**: `window.__slicer` só em `import.meta.env.DEV`. Roteiro `scripts/roteiro-slicer-mesa.cjs` (tablet com caneta por CDP e computador com mouse).

## WJSlicer3D — fila 1 das ferramentas da mesa (06/12/2026)

- **Puro** em `transformar.ts` (`scripts/teste-transformar.ts`): `cantosDaCaixa`, `facesCandidatas` (grupos por normal + plano, ≥ 1,5 % da superfície, estáveis, sem a face já na mesa), `planejarOrganizacao` (prateleiras; sem opções = `organizar` de antes; auto-girar por descida de coordenadas em 2 passadas; alinhar ao Y = mesmo algoritmo com X e Y trocados), `alinharNaMesa`, `matrizDeEuler`/`eulerDe`/`giroParaAlvo` (R = Rz·Ry·Rx), `fatoresPorTamanho`. `malha.ts` ganhou exports (`Mat3`, `aplicar`, `matrizEixo`, `matrizEntre`), `girarMatriz`, `matrizDaFace` e `autoOrientar` devolve também `r`.
- **Worker**: cada `Peca` guarda `orient` (matriz 3×3 acumulada, imutável: cada giro cria uma nova; entra nas fotos do desfazer). `PecaInfo.angulos` = `eulerDe(orient)`. Pedidos novos: `girarAbsoluto`, `organizar` (guarda `antesOrganizar` para o `repor`) e `repor`; `mesa` aceita `alinharY`. A reorganização automática (peça nova, troca de impressora) usa o espaçamento e o alinhar ao Y do último Organizar, nunca gira peça sozinha.
- **Vista**: `gizmo` (caixa, setas, anéis, alças) e `facesGrupo` são reconstruídos em `atualizarGizmo()`; o **acerto das alças é em pixels de tela** (`alcaNoPonto`, 24 px) e não por raio 3D; as alças de escala têm tamanho fixo em px (`marcasPx` reescalado a cada quadro). Arraste de anel/alça mexe só na prévia (matriz/escala da malha na cena) e o worker recebe o pedido ao soltar. **Armadilha**: seta de mover e corpo da peça brigam pelo mesmo clique — o corpo vence quando o ponteiro está dentro dele e a mais de 10 px da seta (as setas saem 8 mm da caixa). **Armadilha 2**: o painel das ferramentas ficava em cima da peça no meio da mesa (o roteiro com caneta acertava o painel); no tablet e no computador ele fica no canto de cima à direita.
- **Ganchos de teste (DEV)**: `window.__slicer.faces()` e `.malha(id)`; `vista.alcas`, `vista.gizmo`, `vista.facesGrupo` (privados, lidos pelo roteiro). Roteiro `scripts/roteiro-slicer-transformar.cjs`.

## WJSlicer3D — fatiar só por pedido e pilha do suporte (06/12/2026)

- **Estado único** em `main.ts`: `estado()` = vazio · sem-resultado · fatiando · valido · desatualizado (`ultimo`, `desatualizado`,
  `fatiando`, `seq`); `atualizarEstado()` põe tudo na tela (botões `[data-fatiar]`, resumo, faixa `#sl-fatiar-faixa`, prévia, pilha do
  suporte, Início, `orcamento.estadoMudou()`). Toda mudança chama `mudou()` (não existe mais `recalcular`/debounce); só `fatiar()`
  manda o `estimar`. **Cancelar = `seq++`**: o worker é uma fila síncrona (não recebe mensagem no meio do `fatiarPlaca`), então a conta
  velha termina e é descartada pelo `seq`/`fatiando`; o próximo Fatiar espera ela acabar.
- **Armadilha (suporte "invisível")**: o motor sempre gerou o suporte; a vista só desenhava a camada atual (`LineSegments` de 1 px) e o
  cinza do suporte se confundia com a mesa. Antes de mexer no motor por "não aparece", conferir `r.partes.suporte` e a prévia por camada
  em Node (`teste-slicer.ts`, bloco "suporte na prévia"). A pilha vai pronta do worker (`PilhaSuporte`: x1,y1,z,x2,y2,z + `inicio` por
  camada, transferida) e a vista só troca o `drawRange` (`mostrarSuporte(i | null | false)`); `worker.publicar` zera a prévia por camada,
  por isso a Prévia desatualizada desliga as camadas e mostra o Fatiar.
- **Ganchos de teste (DEV)**: `window.__slicer.fatiar()` e `.estado()` (o `recalcular` saiu); os roteiros antigos chamam `fatiar()` e
  esperam `estado() === "valido"`.

## Padrão de esboço preso à semente (03/12/2026)

- Relações `padraoLinear` / `padraoCircular` em `RestricaoEsboco` (`src/model.ts`), **uma por ponto copiado**
  (`a` semente → `b` cópia; `inst` agrupa a instância para um símbolo só na tela). Criadas em
  `padraoLinearEsboco`/`padraoCircularEsboco` (`operacoes.ts`, `transformar` devolve o mapa semente→cópia);
  círculos ganham também `igual` (raio). Arcos, elipses, splines e textos ficam presos só pelos pontos.
- Solver (`solver.ts`): linear = duas `difference` (Δx, Δy do passo); circular = linhas auxiliares centro→semente e
  centro→cópia com `equal_length` + `l2l_angle_ll` (ângulo normalizado em ±180°); centro solto vira ponto
  auxiliar fixo; semente no próprio centro → `p2p_coincident`.
- Cota do passo (`cota1`/`cota2`): **não entra no solver** (seria redundante); `montar` copia o valor dela para o
  `esp` do padrão a cada resolução. Ids de restrição não estão em `referencias()`, então a relação não some com a cota.
- Armadilha de teste no tablet: depois de usar a caneta o dedo só navega (`dedoDesenha`); e com círculo pequeno o
  raio de toque do dedo (24 px) acha o ponto do centro antes do contorno — o roteiro seleciona com caneta.
- **Padrão editável** (03/12/2026): `FeatureEsboco.padroes` (`GrupoPadraoEsboco` = id, tipo, semente, opções do
  painel com `ref*`/`inv*` só para reabrir). As instâncias **não são guardadas**: saem das relações (`inst` =
  "<grupo>:<i>:<j>" ou "<grupo>:<i>"; curvas da instância = as que só usam pontos `b` dela). `aplicarGrupo`
  (`operacoes.ts`) serve para criar e editar: apaga as chaves que sobram (curvas + relações → `excluir`/`limpar`
  levam cotas e relações delas), reescreve a relação e reposiciona as que ficam (mantém `cota1/cota2`), cria as que
  faltam; `cotasDoPasso` mantém/cria/tira a cota do passo. `opcoesAtuaisPadrao` lê o passo da relação (a cota pode
  tê-lo mudado) e põe nas puladas as instâncias apagadas à mão; `grupoPadrao` refaz o grupo pelas relações para
  padrões presos de antes (sem `padroes`). `limpar` tira grupos sem nenhuma relação.
- Editor: `editandoPadrao` (id do grupo) — duplo toque em `toqueSelecionar` (mesmo lugar < 450 ms) e no `onclick`
  do símbolo; `definirFerramenta`/`cancelarFerramenta` zeram. Armadilha de roteiro: o 2º toque precisa sair em
  < 450 ms (calcular a posição antes dos dois toques).
- **Padrão linear "até a referência"** (03/12/2026): `OpcoesPadraoLinear.ate1` (id da linha do esboço, eixo ou
  externa oculta da aresta) + `offset1`. `padraoAte.ts` (puro): `passoAte` = interseção da reta semente→direção
  `ang1` com a referência (1º ponto da 1ª curva da semente, o mesmo da cota) ± offset, ÷ (N1 − 1); referência
  paralela ou N1 < 2 → null (fica o último passo). **Vínculo vivo:** `SolverEsboco.resolver` chama
  `atualizarPassosAte` antes e resolve de novo enquanto o passo mudar (até 4 voltas; sem padrão "até" não custa
  nada); atualiza `opc.esp1`, `esp1` das relações e o valor da cota do passo, que vira **de referência**
  (`cotasDoPasso`; `alternarReferencia` recusa com `cotaPassoAte`). `podarExternas` não poda a aresta usada por
  `ate1`. Editor: campo `ate1` do `campoPadrao`, `padraoLin.dir1.{usarAte, ate, offset}`, `passoAteCalculado`.


## Definir totalmente e solver por partes (25/12/2026)

- A memória do PlaneGCS (WASM) é fixa: abortava com ~650 linhas ou ~150 arcos. Acima de `TAMANHO_MAX_SOLVER` = 600
  (≈ parâmetros, `tamanhoSolver`), `resolver` e `livres` trabalham por **partes sem ligação** (`uniaoDoEsboco`: geometria,
  relações, cotas e `cota1`/`cota2` dos padrões ligam; origem e eixos não). Abaixo do limite o caminho é o de sempre.
  Relação nova com outro campo de referência → incluir em `citadosPor`. Se uma parte falha, nenhuma posição é gravada.
- `definirTotal.ts`: gerador `definirEmPassos` (o editor roda numa cópia, em etapas) e `definirTotalmente` (síncrono).
- distanciaH/distanciaV: o sinal vem da posição atual; valor negativo troca o lado a cada resolução, gravar sempre positivo.

## Atalhos de teclado do perfil Computador (03/12/2026)

- Decisão do Johann: mesmos atalhos do CAD de referência, **só em `body.disp-computador`**; tablet e celular sem mudança; em conflito vale a referência; extras nossos sem conflito ficam (Ctrl+1…8, Espaço, F, 1, X/V filtro, A/P/M/V no esboço).
- Tabela pura em `src/ui/atalhosCad.ts` (`ATALHOS`, `SUBSTITUIDOS`, `combinacao`, `acharAtalho`, `conflitos`); `src/main.ts` chama `atalhoComputador(e)` no início do `keydown` da Peça e só segue para o tratamento antigo se ele devolver `false`. Comandos reaproveitam `executarComando` (mesmo caminho do botão); relações do esboço usam `editor.relacoesPossiveis()` (sem tocar `editor.ts`).
- Armadilhas: Alt+letra devolve caractere composto (¬) → `combinacao` usa `e.code`; tecla solta/Shift+ **não age com comando aberto** (não confirma sem querer); Ctrl+Alt+S no tablet segue sendo Salvar (código antigo ignora Alt).
- Trocas: S no esboço = barra de atalhos (Spline = K); O solto avisa "cota ordenada não existe" (Offset = Shift+O); E = Flange de aresta (filtro de arestas pelo funil/F5); Ctrl+Shift+Z = Vista anterior (Refazer = Ctrl+Y). Montagem e Desenho ficam como estavam (I, M, H, F, D).
- Testes: `scripts/teste-atalhos.ts` (Node) e `scripts/roteiro-atalhos.cjs` (computador 1440×900 e tablet 1280×800).

## Globo nas cotas ligadas a variável global (11/12/2026)
- `src/globais.ts` (puro): `infoGlobal(expr, vars)` (depende de global? qual? simples ou conta), `usosGlobal`, `avisoMudaTambem`, `planoDeEdicao` (número em cota ligada a variável simples → muda a global; "=…" → só a expressão; conta + número → valor próprio), `definirGlobal`, `GLOBO_SVG` (traço fino, `currentColor`).
- Ligações: esboço (`Hospedeiro.documento/definirGlobal` no `editor.ts`: rótulo com globo + dica, caixa com nome, "Muda também N" e Desvincular), cotas no modelo (`RotuloModelo.global` em `cotasModelo.ts`; `rotulosDoRecurso` e D1/D2 em `main.ts`), campos do painel (`formulario.ts`, ctx `globalDe/definirGlobal`; −/+ e calculadora também mudam a global).
- `propagarGlobal()` (main.ts) roda `aplicarEquacoes` e resolve os esboços alterados; sem isso só o esboço em edição seria resolvido. Ctrl+Z desfaz a global inteira (snapshot do documento).
- Armadilha: com Selecionar/Cota, o 1º toque na cota do esboço já abre a caixa; o 2º toque fecha aplicando (no roteiro, um toque basta). Pendência: o campo "Valor" do painel de seleção da cota ainda não mostra o globo.

## Importar DXF como esboço (WJCAD, 18/12/2026, lacuna 2)
- Motor puro em `src/esboco/importarDxf.ts`: `lerDxf` (ASCII; binário e DWG dão erro claro) → `importarDxfNoEsboco(esb, lido, opções)` (acrescenta ao esboço; em erro desfaz o que pôs). A janela é `src/ui/importarDxf.ts`; `EditorEsboco.importarDxf` resolve, enquadra (`Viewport.enquadrarCaixaDoPlano`) e dá um passo de desfazer.
- Decisão (menor risco): pontas a menos da tolerância **compartilham o ponto** em vez de criar Coincidente (nada redundante); só as pontas de arco de elipse usam Coincidente. `encontrarLacos` liga por posição (1e-4), então o contorno fecha.
- Fluxo sem plano escolhido: `aguardando.dxf` (main.ts) guarda o DXF pronto; `suporteEscolhido` passa para `dxfPendente`, consumido no fim de `editarEsboco` (`aplicarDxfPendente`). Atrelar o pedido ao `aguardando` evita importação "velha" depois de um Esc.
- Armadilha de teste: botão do comando fica fora da tela na faixa rolável (usar `scrollIntoViewIfNeeded`); `button.cmd`, não o item do menu escondido com o mesmo texto. DXF no cofre para o roteiro: `gravarArquivoFixo("cad", nome, blob)`.
- Pendente: DWG, INSERT (blocos), TEXT/hachura/cota; unidades fora da lista (usa mm + aviso).

## Modelagem de peças pelo script (18/12/2026)
- Armadilha: revolução — a face cilíndrica não tem nome persistente; furo e rosca devem ser **corte próprio** (esboço + extrusão de corte), senão a referência se perde ao mudar uma cota. Passo a passo: `docs/global/modelagem-wjcad.md`.
- Armadilha: `send_message` (claude-code-remote) aceita no máximo **64 KB**; o `.wjcad` (9–16 KB) cabe, o STL (100 KB–1 MB) não — usar subagente local (Agent) quando a entrega incluir STL.

## WJSlicer3D — giroide e medição em Node (25/12/2026)

- **Giroide**: curva da marcha dos quadrados → `refinarGiroide` (`caminhos.ts`): pontos na curva exata, divididos pela tolerância. Curva tirada direto da
  grade tem cantos mais vivos na peça grande (célula maior) e o tempo sai alto: qualquer padrão curvo novo precisa do mesmo cuidado.
- **Armadilha ao medir um STL em Node**: `fatiarPlaca`/`estimar` esperam a malha **já apoiada em Z = 0**; sem `centralizar(m)` a parte abaixo de 0 é
  ignorada em silêncio. Conferir sempre camadas × altura de camada = altura da peça.

## Aerofólios — motor (F1, 25/12/2026)

- **Corda publicada primeiro:** o bordo de ataque é o ponto da origem (ou o do nariz na altura da fuga média) quando o arquivo o traz; o ponto mais distante da fuga é só a reserva (arquivo girado). Usar sempre o mais distante gira a corda dos arqueados: o NACA 2412 passaria a ~1,9 % de arqueamento.
- **Estações em cosseno do comprimento, não de x:** nos arqueados o extradorso passa um pouco de x = 0 (a espessura é perpendicular à linha média), então x não é monótono no nariz.
- **Trecho longo colado em trecho curto é reta** (`CurvaSpline`): fundo reto dado só pelas duas pontas; com uma spline só, um perfil de 6 % media 31 %.
- **Raio do ataque por ajuste** da meia espessura em √x (não pela curvatura num ponto), por causa das coordenadas arredondadas em 4 casas.
- **5 dígitos:** constantes publicadas, que são a definição do perfil; no 210 e no 221 o Cl de projeto dá 0,308 e 0,305 (arredondamento da tabela original), não é erro.
- **Família:** "NACA 63012" fica em "outros" (pode ser 63-012, série 6); "S" com 3 dígitos também.
- `importarArquivos` leva ~2 ms por perfil no computador: chamar num Worker (F2).

## Aerofólios — seletor (F2, 25/12/2026)

- **Catálogo importado no IndexedDB `wjaerofolios`** (lojas `indice` e `perfis`), fora do cofre (o motivo está em `aerofolios.md` §5.1). `Armazem.porVarios` grava numa transação só.
- **Avisos do app ficam atrás da janela** (`.fundo-dialogo.perfis-fundo`, z 960): o que precisa ser lido enquanto ela está aberta vai dentro dela.
- **Medir a importação no Playwright pelo caminho do arquivo:** `setInputFiles` com `buffer` monta o arquivo na tela e acusa ~1 s de tarefa longa que não é do app.
- `scripts/roteiro-perfis.cjs` (dev em `:5199`): tablet, computador, celular e Montagem; capturas em `docs/global/capturas/perfis/`.

## Aerofólios — Asa (F3a, 25/12/2026)

- **B-spline com polos próprios** (`Geom_BSplineCurve`), não `makeBSplineApproximation`: os pontos vêm em cosseno do comprimento, então os nós são iguais em todo perfil e o `ThruSections` não precisa compatibilizar nada (`CheckCompatibility(false)`).
- **Face pelo construtor:** `GeneratedFace(aresta)` do `ThruSections` devolve a face de cada aresta; usar as arestas do fio (`fio.edges`), não as avulsas.
- **Nome de face curva** (`src/kernel/nomes.ts`): `registrarFace` guarda a face gerada, e a face da peça é dela se um ponto real está sobre ela (`pontoNaFace`). `ligarFace`, chamado em `topologia()`, liga a assinatura à face. Vale para qualquer recurso novo com face curva.
- **`measureVolume` erra até 2,7 % em face livre** (loft do 0006). Para volume, centro ou inércia de peça usar `propriedadesVolume`/`volumeCentro`/`volumeFino`/`massa` (`src/kernel/avaliar.ts`); detalhes em "Medida única de volume".
- **`src/model.ts` importa `src/aerofolios/asa.ts`** (asa de fábrica); o motor importa de `model.ts` só tipos.

## Aerofólios — Asa por curvas e painel (F3b, 25/12/2026)

- **Curva = função da envergadura** (`CurvaZ`), em pontos a 0,0001 mm; `trechosDoEsboco` lê elipse em passo grosso por padrão: passar `PASSO_ELIPSE`.
- **`marchar` + bissecção da tolerância:** mesmo número de estações com o desvio igual em todos os painéis.
- **Estação gerada chama-se `c<k>`** (conta da raiz); a da tabela mantém o id, então a ponta guarda o nome quando o número de estações muda.
- **Ponta arredondada:** B-spline racional nos nós da seção × cúbica de pesos 1, 1/3, 1/3, 1 (meia elipse exata), costurada (`BRepBuilderAPI_Sewing`) no lugar da face reta.
- **`registrarFace` não mede centro nem área de face curva** (~4 ms cada; a asa por curvas tem ~200).
- **Valores com curvas vêm do kernel** (`ResultadoRegeneracao.asas`): a tela não lê os esboços.
- **Campos por estação** usam caminho com índice (`estacoes.1.corda`); mexer na ordem passa por `mexerNaTabela`, que leva as equações junto.
- **Campo novo em `EstacaoAsa`** (F3c, `eixoTorcao`): `validarDocumento` completa a peça, mas a peça dentro de `.wjasm` e de desenho não passa por ele. O motor lê por `eixoDaTorcao(e)`, que cai em 25. No painel, entrar em `COM_EQUACAO`, `DA_ESTACAO` e `novaEstacao`.
- **Lista redesenhada no meio do toque:** sair de um campo dispara `change` entre o apertar e o soltar; se ele redesenha a lista, o toque se perde. No seletor de perfis, só redesenha se o filtro mudou.
- **1/4 da corda × eixo da torção:** `planta`, `converterModo` e `valoresDaPlanta` usam sempre 1/4 (enflechamento); só `montarAsa` usa o eixo.
- `scripts/roteiro-asa.cjs` (dev em `:5199`): tablet; capturas em `docs/global/capturas/asa/`.

## WJCalcEng — zero e integral imprópria (correções da aferição, 28/12/2026)

- **Zero em sistema linear não se compara com o maior coeficiente:** unidades misturadas (Pa com mm) viravam "impossível". `escalonar` (`src/calceng/calculadoras.ts`) leva em `erro` o limite de arredondamento de cada elemento e só zera o que fica dentro dele; `det3` compara D com as próprias parcelas (`somaLimpa`). Depois disso, zero é `=== 0`; não usar `quase0` ali.
- **`fmt` escreve "0" abaixo de 10⁻¹²:** nos sistemas usar `fmtS`, `pS`, `nfS` e `matrizTextoS`, senão D = 10⁻¹⁵ aparece como 0.
- **Integral (`src/calceng/calculo.ts`):** os pontos delicados saem da expressão, não da amostra; "diverge" só com o expoente medido, senão "não foi possível decidir".

## Aerofólios — perfil no esboço (F5a-1, 26/12/2026)

- **B-spline por polos no `draw()` do replicad:** a pena não tem esse comando; `bsplineNaPena` (`src/kernel/regenerar.ts`) põe uma `Geom2d_BSplineCurve` direto em `pendingCurves` e move o `pointer`.
- **Um perfil = contorno de 2 ou 3 trechos** (`Trecho` `bspline` em `src/esboco/geometria.ts`): quem percorre `trechosDe` precisa passar por todos. O CG do WJCalcEng (`src/calceng/cg2d.ts`) trata como cadeia que fecha em si, um vão de nós por parte; antes integrava só o 1º trecho.
- **Medida única de volume** (`propriedadesVolume`, `src/kernel/avaliar.ts`; 26/12/2026): volume, centro e inércia da reconstrução, dos corpos, do painel e das massas da Montagem. Peça só com plano/cilindro/cone/esfera/toro = medida padrão do kernel, sem mudança. Com face livre, por sólido e por grupo de faces: extrusão = `VolumePropertiesGK` 1e-3; plano e B-spline sem pesos (polinômio) = `VolumeProperties` com eps 1e-3; o resto (B-spline racional, revolução, cilindro…) = eps 1e-5. Erro ≤ 0,003 % (`teste-medida-volume.ts`). Armadilhas:
  - a medida com eps **não divide a face de extrusão nos nós da curva** (`BRepGProp_Face` diz 1 trecho): erra −5 a −8 % com qualquer eps; na revolução, eps 1e-3 para cedo demais (+1,7 %), e na B-spline **racional** da ponta arredondada também (+0,01 a +0,1 % na asa inteira); 1e-5 em toda B-spline acertaria, mas deixa a asa de 40 painéis com ponta 28 % mais lenta;
  - `VolumePropertiesGK` na peça inteira com centro e inércia: > 6 s numa asa de 40 painéis, e não termina em 60 s numa cônica de 40 dentes; só nas faces de extrusão;
  - cada forma é medida a partir da **média dos vértices dela**: medidas de faces soltas não se somam. Cada grupo leva os contornos dos outros (mesmos vértices → mesmo ponto) e aí `GProp_GProps.Add` vale;
  - `BRepBuilderAPI_NurbsConvert` só aparece em comentário do `.d.ts`: **não está ligada** no kernel.
- **Limite da medida única em B-spline aparada** (27/12/2026): o 1e-3 da B-spline sem pesos só é exato na face inteira. Aparada por curva de interseção (carenagem na fuselagem), errou até 91 mm³ por face, −0,007 a −0,01 % da aeronave de 1.000 mm. Para comparar poucos mm³ entre dois corpos, integrar com 1e-7 (≈ 1,5 s por aeronave), como `volumeConvergido` em `scripts/teste-uniao-ligacao.ts`.

## Aerofólios — polares (F6a, 26/12/2026)

- **Pesos fora do git:** sem `public/polares/`, rodar `pnpm pesos`. No CI o cache é da pasta, e o SHA-256 é conferido mesmo quando vem dele.
- **Contas em f64 com pesos f32**, como no original: por isso a paridade é de 10⁻⁸. O laço de `propagar` é onde a varredura gasta o tempo; medir antes de mexer.
- **Não recortar pela confiança para achar o estol:** a confiança cai justamente ali. O `resumirPolar` parte do trecho reto.
- **`roteiro-polares.cjs` com `pnpm dev` já aberto e módulo editado** dá falso erro em `PesosAusentes` (o Vite carrega a classe duas vezes): reiniciar o servidor.

## Aerofólios — F4: desfazer por passo dentro do comando (25/12/2026)

- **`comando.passos`** (`src/main.ts`, hoje só na Asa): fotografia do documento a cada `aoMudar(true)` e a cada referência tocada (`adicionarAoCampo`). `desfazer`/`refazerPasso` andam nessa pilha e, esgotada, caem no histórico global. Mudança do painel por outro caminho precisa chamar `guardarPassoDoComando()`, senão um Ctrl+Z volta dois passos.
- **Recolher/abrir caixa** usa `ContextoFormulario.redesenhar` (`src/ui/formulario.ts`): antes o título chamava `aoMudar(false)`, que não redesenha, e nenhuma caixa de comando abria nem fechava no toque.

- **Corpo aerodinâmico (modo "corpo" do comando, F5b-1):** `ComandoAtivo.corpo` guarda os campos (`ParamCorpo`); o painel
  edita os campos, não o recurso, e `refazerCorpo` troca os recursos no mesmo lugar da árvore (ids de recurso fixos, ids de
  geometria novos a cada vez: o passo do ↶ se mede pelos campos). Erro do painel: `erroDoPainel`, também depois de reconstruir.
- **Toque longo nos roteiros (Playwright sem tela):** o Chromium só converte o 1º toque longo por CDP em menu de contexto; nos seguintes, usar `dispatchEvent("contextmenu")` (`scripts/roteiro-aeronave.cjs`).
- **Malha do kernel:** `angularTolerance` do replicad é em **radianos** (15 e 5, usados no app, = sem limite de ângulo); superfície de
  grau ≥ 2 nas duas direções sai com triângulos quase equiláteros, então a fuselagem usa tolerância de tela própria
  (`toleranciaDaTela` em `src/kernel/partes.ts`). `boundingBox` nessas peles custa até 1,4 s: usar as medidas da tabela.

## Testes e publicação no CI (29/12/2026)

- **Lista única**: o script `teste` do `package.json` (só `tsx scripts/x.ts`, unidos por `&&`). `pnpm teste` local roda
  tudo em fila. Teste novo: acrescentar lá; a duração em `scripts/duracoes-testes.json` é opcional (sem ela vale 20 s).
- **Testes afetados** (31/12/2026): `pnpm teste:afetados` (`scripts/testes-afetados.ts`; `--listar` só mostra) compara o ramo
  com `origin/main` e segue as importações e os caminhos escritos no código de cada teste. `src/kernel/` leva a todos os
  testes que usam o kernel; `package.json` (fora a lista de testes), lock, `tsconfig`, arquivo apagado ou desconhecido rodam
  tudo. Roda em paralelo (núcleos − 1); o que falha repete sozinho, porque há limites de tempo. Quase toda a Aeronave
  chega aos testes de geometria, porque `regenerar.ts` importa tudo: ali o ganho vem do paralelo, não da escolha.
- **Grupos**: `.github/workflows/testes.yml` (matriz; o número de grupos está só na lista `grupo`) chama
  `scripts/testes-grupos.ts`, que reparte pelos tempos medidos. Cada grupo é uma máquina limpa: teste não pode
  depender de arquivo gerado por outro nem da ordem. O teste mais longo limita o ganho.
- **Verificar PR**: `checagem` (check, build) + `testes` + `verificar` (só passa com os dois; o merge depende desse nome).
  No fim grava o artefato `testes-aprovados-<hash da árvore>`.
- **Teste de tela** (31/12/2026): fluxo separado (`tela.yml`), por isso não barra o merge. O Playwright é instalado fora do
  projeto e usa o Chrome da máquina do GitHub (`CANAL=chrome`); o `package.json` não ganha dependência.
- **Publicação**: `prova` (`scripts/ci/prova-testes.mjs`) procura esse artefato para a árvore do commit do `main` e
  confere que a execução é deste repositório (não de fork), do `verificar.yml`, de `pull_request` e com sucesso. Só então
  o `pnpm teste` é pulado; dúvida, erro ou execução manual rodam tudo. check, pesos e build rodam sempre.
- **Armadilha do cache**: cache do Actions gravado numa execução de PR não é visível no `main`; por isso a prova é um
  artefato consultado pela API (permissão `actions: read`).
- **Armadilha do grupo pulado**: no Actions, um trabalho pulado pula em cadeia os seguintes; `build` e `deploy` precisam
  do `if` com `!cancelled()`.
