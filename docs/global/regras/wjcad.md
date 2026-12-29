# Regras — WJCAD

> Parte das regras do WJProMaster. Ler as seções do assunto, pela "Leitura inicial" do núcleo `docs/global/regras.md`.
> Os números das seções são os do conjunto (o que falta aqui está no núcleo ou noutro arquivo de `regras/`).

## 6. WJCAD (Peça, Montagem, Desenho)

- **⚙ Configurações do WJCAD** (10/11/2026): engrenagem no canto direito da barra superior da Peça, da
  Montagem e do Desenho (e "Ferramentas → Configurações…" no menu) abre uma tela à parte, por seções:
  **Dispositivo** (perfil, toque longo, caixa flutuante), **Mouse e zoom**, **Esboço** (escala real 1:1,
  calibrar a tela, **Relações automáticas**), **Exibição** (estilo da vista 3D) e **Cofre**
  (atalho para Cópias do cofre). Vale na hora, guardado por aparelho, e as outras janelas abertas seguem a
  mudança. O item antigo "Ferramentas → Dispositivo" saiu (a janela de dispositivo só aparece na primeira
  vez). A ⚙ da página inicial continua como está.
- **Toolbox e faixa rolável** (27/11/2026, pedido C5): nova aba **Toolbox** depois de Avaliar (Peça e Montagem) com os itens de
  biblioteca (Biblioteca de componentes e Engrenagem; saíram de onde estavam); a faixa de comandos de toda aba e de todas as faces rola
  com barra visível embaixo, roda do mouse, arrastar e setas ‹ › (`src/comum/faixaRolavel.ts`).
- Áreas de comando: **Features, Sketch, Sheet Metal, Avaliar e Toolbox**. Nada de superfícies, soldas,
  moldes, simulação (o WJFlow é app separado).
- Especificação campo a campo e status em `docs/funcional/` (consultar antes de implementar; atualizar
  ✅/🟡/fase ao entregar). Lacunas priorizadas em `docs/funcional/referencia-introducao.md`.
- Referências a faces/arestas por **nome persistente** (15/11/2026, pedido do Johann: "como nos CADs
  profissionais"): face = recurso + entidade do esboço que a gerou (tampas = início/fim da extrusão), aresta = par
  de faces; a **assinatura geométrica** fica só de reserva (STEP importado, faces sem história) e as referências
  antigas migram sozinhas. Referência perdida = **aviso no recurso dizendo qual**, sem derrubar os seguintes.
  Esboço sobre a peça: as referências do modelo acompanham na reconstrução e encaixar ponto/linha na aresta da
  peça cria **Coincidente/Colinear** com ela (Ctrl suprime), também no 2º esboço sobre a face e com o símbolo
  antes de soltar. Corpos continuam por assinatura.
- **Importar**: STEP/STP/STL criam o recurso `importado`. STL com mais de 10 000 triângulos = **corpo de
  malha** (só exibido; janela "STL grande" oferece simplificar para sólido e, até 50 000 triângulos, **sólido na
  forma exata**, sem simplificar — 10/11/2026: simplificar pode abrir a malha e os cortes perderem material).
  Montagem STEP → `.wjasm`.
- **Dividir com corpos resultantes** (10/11/2026, pedido do Johann, como no CAD de referência): o plano corta em
  regiões (várias, se cruzar a peça várias vezes); a lista no painel destaca cada região ao tocar e marca quais viram
  corpos separados (as desmarcadas ficam juntas); a escolha fica no recurso por assinatura. Corpo de malha: o painel
  oferece "Converter em sólido" (forma exata ou simplificado).
- **STEP AP214/AP242 abre com as cores do arquivo** (04/11/2026), na Peça e na Montagem.
- **Cotas do esboço com teclado-calculadora** (09/11/2026; 10/11/2026: **abre pelo botão com símbolo de
  calculadora** na caixa do valor da cota): pequena calculadora ao lado da cota (normal ↔ científica,
  trigonometria em graus), sem subir o teclado do sistema. **15/11/2026 (pedido C4): o mesmo botão em todo campo
  numérico** — painéis de comando, ⚙ Configurações, caixas de valor do WJCAD e os campos das outras faces
  (componente comum); o campo continua aceitando "=expressão". Passo "− campo +" de contagem pequena fica sem
  o botão (não cabe; já tem − e +).
- **Padrão de esboço preso à semente** (03/12/2026, relato do Johann: "as instâncias saem indefinidas"): no Padrão
  linear e no circular de esboço, cada cópia fica ligada à semente pelas relações **Padrão linear (⊞) / Padrão
  circular (⟳)** (e Igual nos círculos): mudar a semente (arrastar, cota, raio) leva todas as cópias, que não deixam
  grau de liberdade; a cota do passo comanda todas as instâncias; centro do circular num ponto do esboço faz o padrão
  acompanhar o centro. Escolha da sessão (regra 1): relações no solver, não regeneração do padrão; padrões antigos
  ficam soltos (refazer para ganhar o vínculo). **Editável (03/12/2026, pedido do Johann):** duplo toque/duplo
  clique numa cópia ou no símbolo ⊞/⟳ reabre o painel com os valores atuais; ✓ regenera as cópias presas (N menor
  apaga as extras com relações/cotas; N maior cria vinculadas), ✕ não muda nada, Ctrl+Z desfaz a edição inteira;
  o grupo fica no esboço (salvar/reabrir mantém editável). **Aplicar padrão até (03/12/2026, decisão do Johann):**
  no linear (direção 1), "Até a referência" (linha do esboço, eixo ou aresta da peça) + Offset com sinal; passo
  calculado só leitura = (distância semente→referência ao longo da direção + offset)/(N−1). **Vínculo vivo:** se a
  referência se mover, as cópias acompanham (a última fica sempre na referência + offset; o passo é recalculado a
  cada resolução) e a cota do passo vira cota de referência (dirigida). `docs/funcional/sketch.md`.
- **Cotas do recurso no modelo** (15/11/2026, pedido C4): duplo clique/duplo toque na face, no **recurso na
  árvore** (como no CAD de referência; esboço continua abrindo para editar) ou no **corpo** mostra as cotas
  (esboços + D1/D2, ângulos…) editáveis no lugar, também depois de Mover corpo/Escala; valor conforme o campo do
  painel (ΔX negativo vale); recurso sem onde mostrar → aviso dizendo qual.
- **Filete de esboço** (10/11/2026): cantos vão para a caixa **"Entidades a filetar"** e são aplicados juntos,
  por padrão **iguais** (uma cota R controla todos); o canto tirado vira **canto virtual** (relações e cotas
  continuam nele: mudar o raio não move o perfil). Vale também para o chanfro de esboço.
- **Relações automáticas no esboço** (10/11/2026): ao desenhar e arrastar, como nos CADs profissionais —
  soltar um ponto sobre outro ponto/curva cria Coincidente; linha nova ganha Colinear, Horizontal/Vertical,
  Paralela ou Perpendicular (com linha ligada), tolerância ±1° e o raio de encaixe; o símbolo aparece antes
  de soltar; **nunca** relação redundante ou que superdefina (o solver confere). **Ligadas por padrão**,
  chave em ⚙ Configurações → Esboço; **segurar Ctrl** suprime no momento. Ctrl+Z tira a linha com as relações
  dela. Filete/chanfro de esboço aceitam canto unido por Coincidente (inclusive preso à origem).
- **Comprimento da linha na barra de status** (03/12/2026, pedido do Johann): com **exatamente uma linha** selecionada no esboço, a barra de status embaixo mostra "Comprimento X mm" (mesma formatação das cotas, até 3 casas, pt-BR) e acompanha o arrasto/alteração; qualquer outra seleção (nada, várias, arco, círculo, ponto) volta ao texto normal. Só linha por ora; arco/círculo dependem de pedido dele. `textoComprimentoSelecao` em `src/esboco/cotas.ts`.
- **Distância entre faces paralelas na barra de status** (03/12/2026, pedido do Johann): na Peça, com **exatamente duas faces planas paralelas** selecionadas (normais com ângulo ≤ 0,01°, mesmo sentido ou oposto; distância = projeção na normal entre os centros das faces, coplanares = 0), a barra mostra "Distância 12,5 mm" (mesma formatação das cotas, até 3 casas, pt-BR); duas faces planas **não paralelas** mostram "Ângulo 35°" (0°–90° entre os planos, `|cos|` das normais — o mesmo critério do Medir; acréscimo da central, 03/12/2026); qualquer outra seleção volta ao texto normal. Conta pura sobre a assinatura da face (sem kernel). Na Montagem não vale: lá a seleção é de componentes, não de faces. `textoDistanciaSelecao` em `src/distanciaFaces.ts`.
- **Convenções do Medir** (27/12/2026; escolha da central pela opção recomendada, na autorização do Johann do mesmo dia):
  - **Ângulo**, sempre 0°–90°: face × face = entre os planos; aresta × aresta = entre as retas; **face × aresta = com a
    face**, não com a normal dela (paralela 0°, perpendicular 90°, rampa de 30° mostra 30°).
  - **Centro a centro** de dois cilindros de eixos paralelos = distância **perpendicular** entre os eixos (coaxiais = 0);
    eixos não paralelos mostram **"Menor distância entre eixos"** (retas sem fim). Bordas circulares: distância no espaço
    entre os centros. Esfera, inteira ou em parte: centro da superfície. **Cilindro com ponto, borda circular, esfera ou
    outro centro = distância ao eixo**; cilindro × cone = eixo com eixo, como cilindro × cilindro.
  - **Propriedades da seção com I1 = I2** (até 1e−6; círculo, tubo, quadrado): ângulo 0, qualquer eixo é principal.
  - **Paralelo** = até **0,01°**, para faces e eixos, o mesmo limite da barra de status.
- **Esboço sobre a peça** (10/11/2026): **cota até aresta/vértice da peça não cria linha no esboço** (referência
  oculta, nunca entra no perfil; esboços antigos ocultam sozinhos a linha usada só por cota); **relação com a peça
  também não cria linha** (03/12/2026, decisão do Johann: "não quero que crie linhas, apenas relações"): encaixe
  na aresta/vértice e relação com a aresta da peça criam só a relação, referência oculta; referência visível só
  com **Converter entidades**; esboços antigos ocultam sozinhos ao abrir, sem perder relação, cota nem perfil; **o esboço vence a
  peça na seleção** (tocar de novo no mesmo lugar alterna para a aresta da peça embaixo); **caixa de seleção** no
  Espelhar, Deslocar e Padrões, com as mesmas regras do Selecionar.
- **Mesclar = um corpo quando se tocam por face** (10/11/2026): sobreposição ou face com face vira um corpo
  em todos os recursos com mesclar. A fusão **cola só ruído numérico (≤ 0,001 mm)**; folga real ou contato só
  por aresta/ponto fica como corpo separado, com **aviso** no recurso dizendo a folga (não esconder folgas).
  **Planos novos** a partir de face têm **origem fixa** (projeção da origem da peça), para o esboço não andar
  quando a face muda; planos antigos ficam como estão. Esboço avisa (sem bloquear) entidade **< 0,5 mm**.
- **✓/✕ de cada ferramenta do esboço** (10/11/2026): lado a lado no canto superior direito do painel
  lateral; ✓ (Enter) conclui/aplica e sai; ✕ sai desfazendo o que foi feito na ferramenta (comandos com
  seleção: cancela sem aplicar). **Esc seguro**: nas ferramentas de desenho o Esc só sai mantendo o desenho
  (como no CAD de referência; só o botão ✕ desfaz); nos comandos com seleção Esc = ✕. O par do canto da vista
  é **Sair do esboço / Descartar** (esboço inteiro), lado a lado e com ícone próprio. Tocar numa cota abre a
  caixa do valor com a Cota ou a Selecionar ativa; duplo clique/toque abre com qualquer ferramenta.
- **✕ num recurso novo** (09/11/2026): cancelar não deixa o recurso (nem recurso com erro) na árvore; o
  esboço volta a ficar solto.
- **Exportar = "Salvar como"** (07/11/2026): botão **Exportar** logo depois do 💾 Salvar (e no menu
  Arquivo); nada de STEP/STL no canto superior. Abre o **mesmo explorador do primeiro salvar**, já **na
  pasta onde a peça está no cofre** (peça ainda não salva: última pasta usada), com nome sugerido,
  **"Salvar como tipo"** (STEP ou STL; lembra o último) e o botão **No dispositivo** (baixa em Downloads).
  No cofre o arquivo exportado entra **publicado, sem GO-OUT**; nome repetido na pasta **substitui** e
  vira a versão seguinte (a anterior fica no histórico).
- **Aparência (cor)** (04/11/2026): painel com Aplicar em **Face / Corpo / Peça** (Peça) ou
  **Componente (nesta montagem) / Peça (documento)** (Montagem); paleta, cor do sistema, RGB ou HSV,
  hexadecimal, Remover aparência, prévia, desfazer. A face vence o corpo, que vence a peça, que vence o
  material. "Usar as cores do arquivo importado" liga/desliga. Estados de exibição: pendente.
- **Multicorpo**: pasta "Corpos sólidos"; menu do corpo pelo botão direito ou toque longo (dedo/caneta).
- **Escala real 1:1 no esboço** (05/11/2026): aba Sketch → Escala 1:1 ▾ (liga/desliga + Calibrar escala da
  tela…). Aparelho conhecido (tablet do Johann: **TCL TAB A1 Plus 9445X, 12,2", 2400×1600**) calibra sozinho pela ficha da tela; senão, calibração uma vez por aparelho pelas **medidas da área acesa da tela** (tela cheia com bordas marcadas, toque longo abre o pop-up dos lados A/B ou diagonal; proporção conferida) ou com régua; no esboço a vista fica de frente para o plano, travada
  em tamanho real (sem zoom nem rotação; dedo/meio arrastam). Traço da caneta = medida real. Detalhes em
  `docs/funcional/sketch.md` §7.
- **Régua em escala real** (30/11/2026, pedido do Johann): botões **Escala 1:1** (ver a peça em tamanho real) e **Régua** na aba **Avaliar** (e na barra de vistas da peça;
  02/12/2026: saíram do grupo Escala 1:1 da aba Sketch, que fica só para desenhar em 1:1). **Sem calibração nova**: usa a do Escala real 1:1. Faixa com traços de 1 mm, 5 mm e cm, dois ponteiros
  (Início I e Fim F) arrastáveis por toque, caneta ou mouse (também tocando/arrastando na faixa), leitura ao vivo em mm
  e cm, ±0,1 mm, "mm inteiro", Girar, Zerar, Calibrar e Esc. Não altera o modelo. Detalhes em `docs/funcional/sketch.md` §7.
- **Escala real 1:1 na vista 3D** (21/11/2026): botão na barra de vistas (atalho **1**), mesma calibração do
  esboço (sem calibração, pede antes). Zoom travado com aviso na roda/pinça; giro e pan livres; **F centraliza o
  ponto tocado sem mudar a escala**; desligar volta ao zoom anterior; estado lembrado por janela.
  **Botão "Só o modelo"** (02/12/2026) no canto superior direito da vista, só com a escala ligada: recolhe todas as barras e deixa só o modelo em 1:1; tocar de novo (ícone recolher) ou desligar a escala devolve tudo.
  `docs/funcional/sketch.md` §7.1.
- **Montagem** (04/11/2026): fora de comando, **mouse (esquerdo) ou caneta arrastam o componente
  flutuante**; clique sem arrastar seleciona; caneta parada abre o menu; **o dedo gira a vista** (mover com
  o dedo = comando Mover componente). Componente fixo não se move por arraste. Componentes de malha (STL)
  são selecionáveis e arrastáveis.
- **Biblioteca de componentes de fixação** (21/11/2026, pedido C2): na Montagem, comando "Biblioteca de componentes" (nome nosso)
  com busca e árvore (Parafusos, Porcas, Arruelas, Rebites, Pinos; ISO/DIN métricos M2–M30, passo grosso e fino, tabelas em
  `src/biblioteca/dados.ts`). Escolher tipo + tamanho + comprimento (lista do padrão, valor ou "sugerido pela espessura") gera a peça
  paramétrica no kernel (rosca cosmética por padrão, real opcional nos parafusos), **salva em CAD › Biblioteca com nome padronizado**
  ("Parafuso ISO 4762 M6x20") e **reaproveita se já existir**. Arrastar até um furo (ou armar e tocar) encaixa **concêntrico +
  coincidente** e oferece **"repetir em todos os furos iguais"**; arruelas/porcas empilham sozinhas. Propriedades (norma, descrição,
  material, massa) vão para a lista de materiais. Famílias de forma/cotas aproximadas ficam marcadas "≈" até o Johann conferir.
  `docs/funcional/biblioteca.md`.
- **Gerador de engrenagens** (25/11/2026, pedido C3): mesma Biblioteca, aba **Engrenagens** (e Features → Engrenagem na Peça). Tipos:
  retas, helicoidais, cremalheira, cônicas retas, sem-fim e coroa, internas. Entrada só do necessário (módulo, dentes, α 20°, largura,
  β e sentido, furo/cubo/chaveta DIN 6885, deslocamento x); diâmetros, distância entre centros e razão calculados e mostrados.
  **Perfil evolvente exato no kernel**; valores **no recurso "Engrenagem"** (editável); peça em **CAD › Biblioteca › Engrenagens**,
  reaproveitada. Par: distância e posição com o dente no vão; sem posicionamento de relação de engrenagem no solver (o par fica
  **travado**). **Cotas de diâmetro no modelo** (27/11/2026, pedido C6): caixas "Diâmetro externo", "Diâmetro primitivo" (e "interno" na interna) no painel; marcadas mostram a cota na vista, sem regenerar; guardadas nas preferências (padrão desmarcadas). Decisões técnicas (registradas no PR, pela opção mais simples/segura): cônica por Tredgold com face maior plana; sem-fim
  ZA; coroa sem garganta. `docs/funcional/biblioteca.md` §Engrenagens.
- Medir e propriedades de massa funcionam em corpos importados (STEP e malha STL).
- Arquivo `.wjcad` (abre `.jlscad`/`.cadt`). Chaves internas `jlscad:` ficam como estão.

- **Modelar/remodelar peça do Johann a partir de STL, foto ou anúncio** (18/12/2026): seguir `docs/global/modelagem-wjcad.md` (perguntas prévias, Opus, esboços 0 GL com variáveis globais, ordem filete × casca, conferência em Node, entrega em WJPDM_ENTRADA / IMPRESSOES_3D; nunca arquivo do Johann no repositório).

### Perfis aerodinâmicos e Asa (decisões do Johann, 25/12/2026)
- Catálogo: NACA de 4 e 5 dígitos por fórmula no app + **Importar catálogo** (`.zip` baixado por ele, guardado no aparelho/cofre); nada da UIUC no repositório; não raspar sites de perfis.
- Polares calculadas no app pela rede NeuralFoil (MIT), em Worker; **pesos gerados no build** (versão fixa + SHA-256, cache no CI, sem pesos o app publica sem polares e com aviso, offline depois do 1º uso, comando local para `pnpm dev`/`pnpm teste`); nunca no git. Também importar polar de texto do XFOIL/XFLR5. XFOIL não é portado.
- Primeiro veículo do assistente: aeromodelo convencional. Espessura mínima do bordo de fuga: 0,8 mm, editável (0 = original). Rótulo "Pré-dimensionamento"; nada de aeronave tripulada.
- Fatias F1–F8 em sequência (`docs/funcional/aerofolios.md` §11); sem pausa para teste depois da F4 (25/12/2026): a ordem é F4 → lacuna 1 (Definir totalmente) → F5; a F5 só depois da lacuna 1 publicada.
- **Torção da Asa** (25/12/2026): washout/wash-in por estação, com o **eixo escolhido em cada uma** (% da corda, padrão 25; positivo = nariz para cima), e **vários perfis na mesma asa**, um por estação (F3c); atalho **"Distribuir torção"** (raiz e ponta, meio pela posição na envergadura, editável depois) na F4.
- **Aeronave** (26/12/2026, Johann: "Usar as recomendadas"; `docs/funcional/aeronave.md` §8): partes em corpos separados na edição, unidas ao exportar e na massa; o Assistente fica dentro da Aeronave, na Peça; publica primeiro fuselagem, posição e carenagem, depois caudas, superfícies e winglets; fuselagem por tabela de seções com modelos prontos, curvas do esboço depois.
- **Botão Aeronave** (27/12/2026, Johann: "Quero que a partir do botão de aeronave venha as funções de asa e corpo aerodinâmico, ou seja tire estes botões que estão hoje de fora"): na Toolbox, Asa e Corpo aerodinâmico ficam só no menu ▾ do botão Aeronave, que executa sempre Aeronave.
- **Fuselagem por revolução na proporção do perfil** (28/12/2026, Johann: "quando eu edito um, deveria automaticamente alterar a proporção do outro para o equivalente ao perfil, por exemplo, se eu tenho um perfil de 10% ele com 1000 de comprimento, terá 100 mm de diâmetro, e vice-versa"): comprimento e diâmetro andam juntos. Escolhas da sessão: caixa "Manter a proporção do perfil" ligada por padrão; arquivo antigo abre igual até um dos dois ser editado; campo com fórmula não é mexido, e o painel diz por quê.
- **Excluir partes da Aeronave** (28/12/2026, Johann: "não estou conseguindo deletar as partes que eu não quero"): lixeira na lista, toque longo ou botão direito, e Delete. Escolhas da sessão: pergunta sempre e diz o que sai junto; carenagem excluída sai de verdade e não volta sozinha ("Recriar as excluídas" traz de volta); depois da última parte a Aeronave fica vazia, sem erro. Ocultar (olho) continua diferente de excluir.
- **Aeromodelo completo para STL** (28/12/2026, Johann: "QUERO A PARTIR DO WJCAD, OBTER UM AEROMODELO COMPLETAMENTE PROJETADO PARA EU SALVAR EM STL E IMPRIMIR"; "ARQUITETE ATÉ OS ENCAIXES DE UMA PEÇA COM A OUTRA, QUE ISSO SEJA EDITÁVEL TAMBÉM"): servo em pé com 4 parafusos direto na asa ou deitado, e o conjunto servo + braço + haste + horn fundido ao aileron arrastado junto; motor com suporte, furação e parede de fogo reforçada; um componente de cada tipo já pronto para ele testar. Caso de prova: a asa voadora dele.
- **CG, CP e trem de pouso na Aeronave** (28/12/2026, Johann: "quero também um recurso dentro de Aeronave de Criar o CG e o CP da aeronave, isto é muito importante"; e trens de pouso "fixos ou retráteis, aerodinâmicos, com mecanismos ou não, o seu design, amparo estrutural e posição"): na fila, ainda sem código. Escolhas da central: CG e CP primeiro, porque a posição do trem depende do CG; junto do CP sempre o ponto neutro e a margem estática. Partes em `docs/global/passagem-central-55.md`.
- **Respostas de 27/12/2026** (Johann: "Para todas as perguntas que você tiver a respeito deste projeto, use a resposta recomendada"): avanço e descida valem na posição estendida; Fowler sai todo até 10° e depois só gira; slat positivo = nariz para baixo. Assistente: margem pelo ponto neutro mais à frente entre a fórmula e a malha de vórtices; alongamento 6 e afilamento 0,6 de fábrica, recusa abaixo de 3 e aviso abaixo de 4,5; sem centro de massa, mostra onde ele deve ficar para margem de 10 %; volume da deriva 0,04 no assistente e 0,035 no resto; incidência da asa 0, sem ajustar o estabilizador. Estrutura: semimonocoque aceito na cauda, com alma inteira e aviso; margem de 10 mm na altura e na mesa, pontas arredondadas ou finas maciças com aviso; asa com móveis ou winglet recusada por enquanto. Fuselagem de fábrica do convencional (também a do assistente) alongada em 0,25 da corda do estabilizador. Luva com parede de 0,9 mm e base de 12.
- **Estrutura no app** (E6b-2, 27/12/2026; escolhas da sessão, pela opção recomendada): entrada no menu ▾ do botão Aeronave; ✓ de estrutura nova ou mudada já gera; a forma externa sai da frente da casca e volta sozinha; peças em dois tons; peça da estrutura não aceita Mover, Combinar nem Excluir corpo.
- **Perfil pela missão** (26/12/2026, mesma resposta; `docs/funcional/perfil-por-missao.md` §14): ângulo do nariz na velocidade de estol, descontada a incidência; três conjuntos de pesos editáveis; sem área, calcula pelo estol ou pela envergadura; "Usar este perfil" pela Toolbox cria a asa com as medidas da missão.
- **Escolhas da central** (não são frase do Johann; mudam se ele pedir): a F3 foi dividida em F3a (Asa por tabela) e F3b (curvas da §7.4, painel mínimo e tablet; painel das curvas na F4). F5b-1b (26/12/2026): Corpo com Forma Revolução (só simétricos) ou Extrusão plano médio (largura total, altura travada ou livre, fuga 0,8 mm; arqueado abre em Extrusão) e diedro da Asa na 1ª caixa do painel, em mm, em graus desde a raiz ou pelo ângulo do painel. Ordem das fatias: F6a → F6b → F6c → F5b-2 → F7 → F8. Fuselagem da Aeronave (A3, 26/12/2026): dois lados partidos em Z = 0 (esquerda = +Z); canto 0 = elipse exata; entre seções a forma não passa das medidas da tabela; extrusão com comprimento na perpendicular do esboço e um contorno só; quatro modelos prontos (Aeromodelo, Caixote de treino, Planador, Boom). Carenagem (A6, 26/12/2026; escolhas da sessão): automática = raio de 8 % e cauda de 15 % da corda, diminuindo até caber; com tamanho digitado, encolhe só onde não cabe e avisa quanto; nunca passa do meio da fuselagem; fuselagem por extrusão e asa suave de três ou mais estações são recusadas por enquanto.

### Cotas e campos ligados a variável global (decisão do Johann, 11/12/2026)
- Tudo que depende de variável global (cota do esboço, cota do recurso no modelo, campo numérico de painel, caixa de valor) mostra um **globo SVG nosso** (traço fino, cor do texto) antes do número; dica "Variável global Vao = 14,5". Expressão com conta também ganha o globo (a dica mostra a expressão).
- Editar o número de algo ligado a **uma variável** muda a **global** (leva todas as cotas/campos; a caixa avisa "Muda também N"); ligado a **expressão com conta**: a caixa mostra a expressão editável. **Desvincular** (caixa/painel) tira o vínculo só dali. Ctrl+Z desfaz a mudança da global inteira.
