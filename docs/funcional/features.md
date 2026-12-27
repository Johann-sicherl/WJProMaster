# Features — recursos de peça

Formato de cada comando: **Nosso nome** (referência) → caixas do painel → campos e opções.
Status: ✅ existe · 🟡 parcial · F3/F4/F5 fase · ⏸ fora do escopo.

---

## 0. Referências a faces e arestas — nome persistente ✅ (15/11/2026)

Como nos CADs profissionais, cada face da peça tem um **nome pela história** (`src/kernel/nomes.ts`):
- **Face lateral** de extrusão/corte extrudado = recurso + **entidade do esboço** que a varreu (linha → plano,
  arco/círculo → cilindro); **tampas** = recurso + **início** (no plano de partida), **fim** (fim da direção 1) ou
  **fim 2** (direção 2, outro lado do plano médio, passante nos dois sentidos).
- **Aresta** = o par de faces que se encontram nela.
- Na reconstrução a referência é achada **pelo nome** (a superfície que o nome gerou com as cotas novas); a
  **assinatura geométrica** (centro, área, comprimento) fica **de reserva** (faces sem história — STEP/STL
  importado, faces de filete, padrões — e para desempatar entre pedaços da mesma face).
- **Arquivo antigo migra sozinho**: a referência que só tinha assinatura ganha o nome na primeira reconstrução
  (gravado no documento, sem passo de desfazer).
- **Referência perdida** (nem nome nem assinatura): o recurso diz **qual** ("item 5 de 5: a aresta entre a face
  final da Extrusão1 e uma face lateral da Extrusão1 não existe mais"). Filete e chanfro **são feitos nos itens
  achados**, com aviso; sem nenhum, erro. Os recursos seguintes continuam.
- **Esboço sobre a peça**: a face de apoio também vai pelo nome; as **referências do modelo** do esboço (arestas e
  vértices usados em relações e cotas) passam para a peça **daquele ponto da árvore** e o esboço é **resolvido na
  própria reconstrução**, antes dos recursos que o usam (a referência anda em passos de ~2 mm para a cota sem sinal
  não "espelhar" o perfil). Um rasgo cotado (ou Colinear) a partir da borda continua rasgo ao mudar a altura.
- Sem nome ainda: revolução, varredura, loft, filete, padrões e espelho (usam a assinatura).
- **Caixa de seleção ativa** ✅ (15/11/2026, todos os comandos): ao abrir, a **primeira caixa vazia** já fica
  ativa (rosa) para tocar na geometria; com **pré-seleção**, cada item entra na caixa certa e a próxima vazia fica
  ativa; sem caixa vazia, fica ativa a que recebeu o **valor de fábrica** (plano Superior do Plano, plano Direito
  do Espelhar, plano neutro da Inclinação) e o primeiro toque o troca. **Ao encher uma caixa de um item só, a vez
  passa para a próxima vazia** (depois dela; sem nenhuma, volta ao começo; todas cheias = nenhuma ativa). Caixas
  de vários itens continuam ativas até tocar outra. Aba fechada, caixa escondida e opcional desmarcada (Direção 2
  desligada) não recebem a vez.
- Teste: `scripts/teste-nomes.ts` (filete 80 → 120 e 100 → 60, rasgo subindo e descendo a altura, migração,
  aviso, STEP pela assinatura).

## 1. Extrusão (Boss-Extrude / Ressalto-Base extrudado) — 🟡

✅ De, Direção 1/2, todas as condições finais (exceto as marcadas ⏸), inclinação, recurso fino e contornos selecionados.

Seleção inicial: se nada estiver selecionado, pede um **esboço** (ou plano/face para criar um).

**Caixa "De" (From)** — onde a extrusão começa
- Plano do esboço *(padrão)*
- Superfície/Face/Plano → campo de seleção da face/plano de início
- Vértice → campo de seleção do vértice
- Deslocamento (Offset) → distância + inverter

**Caixa "Direção 1"**
- Botão **Inverter direção**
- **Condição final**:
  - Cego (Blind) → profundidade D1
  - Até o próximo (Up To Next) → até a próxima face que fecha o perfil
  - Até o vértice (Up To Vertex) → vértice
  - Até a superfície (Up To Surface) → face/plano; opção "Inverter sentido da face"
  - Até o vértice / até a superfície / deslocamento da superfície: **o sentido vem da referência**
    (vai sozinho para o lado onde ela está; o botão Inverter direção some) ✅
  - Deslocamento da superfície (Offset From Surface) → face + distância + "Inverter deslocamento"
    + "Transladar superfície" (paralela) ou equidistante
  - Até o corpo (Up To Body) → corpo
  - Plano médio (Mid Plane) → profundidade total, simétrica ao plano do esboço
- **Direção da extrusão**: campo opcional (aresta/linha/eixo) — extrudar fora da normal
- Profundidade D1 (com seta de arrasto no viewport)
- **Mesclar resultado** (Merge result) — só ressalto, com mais de um corpo. Sólidos que se tocam por
  face ou se sobrepõem viram **um corpo** (vale para Extrusão, Revolução, Varredura, Loft, Nervura,
  Espelhar, Padrões e Inserir peça com mesclar). A fusão cola sozinha só o **ruído numérico (≤ 0,001 mm)**;
  folga real ou contato só por aresta/ponto deixa corpo separado e o recurso ganha **aviso** (amarelo na
  árvore e no painel, sem erro) com a folga medida: "Um corpo ficou separado… folga de 0,0328 mm até a
  peça" (decisão do Johann, 10/11/2026: não esconder folgas). ✅
- **Inclinação** liga/desliga → ângulo + "Inclinação para fora"

**Caixa "Direção 2"** (caixa de seleção no título)
- Mesmas condições finais da Direção 1 (exceto Plano médio)
- Profundidade D2, inclinação própria

**Caixa "Recurso fino"** (Thin Feature) (caixa de seleção no título)
- Tipo: Uma direção · Plano médio · Duas direções (T1, T2)
- Inverter lado da espessura
- Espessura T1 (e T2)
- **Filete nos cantos** (contorno aberto) → raio
- **Tampar extremidades** (contorno fechado) → espessura da tampa
- Perfil **aberto** (linhas, arcos, splines): a faixa é montada pelos deslocamentos da cadeia; laços
  pequenos do deslocamento são cortados e, se a faixa se sobrepõe (canto agudo em "V", spline voltando
  sobre a linha, perfil encostando em si mesmo), ela é feita por pedaços unidos pelo kernel — sem isso o
  sólido saía com faces viradas, que sumiam na tela (corrigido em 06/11/2026; `faixaAberta` em
  `src/kernel/regenerar.ts`, teste em `teste-recursos.ts`).

**Caixa "Contornos selecionados"** (Selected Contours)
- Lista de regiões/contornos do esboço a usar (clicar nas regiões no viewport)

**Caixa "Escopo do recurso"** (multicorpo)
- Todos os corpos · Corpos selecionados (lista) · Seleção automática

## 2. Corte extrudado (Cut-Extrude) — 🟡

Igual à Extrusão, mais:
- Condições finais extras: **Passante (Through All)**, **Passante nos dois sentidos**
- **Inverter lado do corte** (Flip side to cut) — remove o material de fora do perfil
- **Corte normal** (chapa metálica) e **Vincular à espessura** (chapa) — ver chapa.md
- Recurso fino vira "corte fino" (ranhura com espessura)
- Sem "Mesclar resultado"; com "Escopo do recurso"

## 3. Revolução / Corte por revolução (Revolved Boss/Cut) — 🟡

✅ eixo (linha, aresta, eixo de referência), ângulo, plano médio, Direção 2 e recurso fino.

**Caixa "Eixo de revolução"**: linha de centro do esboço, aresta, eixo de referência
**Caixa "Direção 1"**
- Inverter direção
- Condição: Cego (ângulo) · Até o vértice · Até a superfície · Deslocamento da superfície · Plano médio
- Ângulo (padrão 360°)
- Mesclar resultado (ressalto)
**Caixa "Direção 2"**: condição + ângulo
**Caixa "Recurso fino"**: Uma direção / Plano médio / Duas direções, espessura(s)
**Caixa "Contornos selecionados"**, **Escopo do recurso**

## 4. Varredura / Corte por varredura (Swept Boss/Base · Swept Cut) — 🟡

✅ Escopo definido pelo Johann: perfil de esboço / circular (diâmetro), trajetória (esboço ou
arestas), curvas-guia com ↑↓ e mesclar faces suaves, tangência inicial/final (Nenhuma / Tangente à
trajetória), recurso fino (uma direção, plano médio, duas direções). Orientação fixa em "seguir
trajetória" (torção mínima). Demais opções abaixo: não previstas por enquanto.

Leva um **perfil** ao longo de uma **trajetória**. Usos: tubos e mangueiras, cabos, molas e roscas
(com hélice), canais e rasgos curvos, perfis de vedação, corrimãos.

Seleção inicial: esboço fechado + esboço aberto/aresta já selecionados → vão para Perfil e
Trajetória (nessa ordem). Sem seleção, o primeiro campo rosa (Perfil) fica ativo.
Regra: o perfil deve estar **no início da trajetória**, de preferência num plano normal a ela
(aviso amarelo se não estiver; a varredura parte de onde o perfil está).

**Caixa "Perfil e trajetória"**
- **Tipo de perfil** (lista): Perfil de esboço *(padrão)* · Perfil circular
  - Perfil de esboço → campo rosa **Perfil**: esboço fechado, região/contorno de esboço ou face plana
    (perfil aberto só com Recurso fino)
  - Perfil circular → campo **Diâmetro** (mm) — o círculo é criado sozinho, normal à trajetória
- Campo azul **Trajetória**: linha/arco/spline de esboço (aberto ou fechado), aresta(s) do modelo,
  hélice/espiral, curva composta ou curva 3D
  - **Selecionar cadeia**: toque numa aresta pega as arestas tangentes encadeadas
- Corte: **Tipo** (lista) Perfil · **Corpo sólido** (ferramenta = sólido de revolução varrido;
  simula fresa/rebolo) — corpo sólido: ⏸

**Caixa "Opções"**
- **Orientação/torção do perfil** (lista):
  - Seguir trajetória *(padrão)* — perfil mantém o mesmo ângulo em relação à trajetória
  - Manter normal constante — perfil sempre paralelo ao plano inicial
  - Seguir trajetória e 1ª curva-guia *(com curvas-guia)*
  - Seguir 1ª e 2ª curvas-guia *(com 2 curvas-guia)*
- **Tipo de torção** (lista, trajetória 3D):
  - Nenhuma · **Minimizar torção** · Natural
  - **Especificar valor de torção** → unidade (lista: Graus · Radianos · Voltas) + valor + **Inverter**
  - **Especificar vetor de direção** → campo azul (plano, face plana, aresta reta, eixo): o perfil
    mantém o alinhamento com o vetor
  - **Tangente às faces adjacentes** — quando a trajetória corre sobre arestas do modelo
- **Mesclar faces tangentes** (caixa) — junta faces que ficariam tangentes em várias faces
- **Mostrar pré-visualização** (caixa)
- **Mesclar resultado** (caixa, ressalto) — une ao corpo existente
- **Alinhar com faces finais** (caixa) — estende/ajusta a varredura até as faces que ela encontra

**Caixa "Curvas-guia"** (caixa de seleção no título)
- Lista rosa de **curvas-guia** (esboços ou arestas que tocam o perfil) com **↑ ↓** (ordem) e remover
- O perfil **escala/deforma** para seguir as guias ao longo da trajetória
- **Mesclar faces suaves** (caixa) — desligado: faces separadas em cada segmento da guia
- **Mostrar seções** (olho + nº da seção) — inspeciona o perfil intermediário

**Caixa "Tangência de início/fim"**
- **Tangência inicial** (lista): Nenhuma · Tangente à trajetória
- **Tangência final** (lista): Nenhuma · Tangente à trajetória

**Caixa "Recurso fino"** (caixa no título) — como na extrusão: Uma direção · Plano médio ·
Duas direções; espessura T1 (T2); inverter lado. Perfil aberto exige recurso fino.

**Caixa "Exibição de curvatura"** — Pré-visualização de malha (densidade) · Listras zebra ·
Pentes de curvatura (direção 1/2, escala, densidade)

**Caixa "Escopo do recurso"** (corte/multicorpo) — Todos os corpos · Corpos selecionados ·
Seleção automática

Kernel: `BRepOffsetAPI_MakePipeShell` — Seguir trajetória (Frenet), Minimizar torção (Frenet
corrigido), Manter normal / Vetor de direção (direção fixa), Seguir 1ª guia (espinha auxiliar),
lei de escala; valor de torção = perfil girado em seções intermediárias; 2 guias e tangência
com faces adjacentes = seções calculadas por nós (mais trabalho).

## 5. Loft / Corte por loft (Lofted Boss/Base · Lofted Cut) — ✅ entregue

Transição suave entre **dois ou mais perfis** em planos diferentes. Usos: dutos e funis de
transição (quadrado → redondo), bicos, alças, cascos, peças de chapa grossa conformada.

Seleção inicial: perfis já selecionados (esboços/faces) entram na lista **na ordem de seleção**.

**Caixa "Perfis"**
- Lista rosa ordenada com **↑ ↓** e remover: esboços fechados, regiões de esboço, faces planas;
  **vértice/ponto** aceito como **primeiro ou último** perfil (loft até um ponto — bico)
- Tocar o perfil **perto do vértice** que deve se ligar ao vértice correspondente do outro perfil
  (define a sincronização)
- **Conectores** (linhas entre perfis com alças arrastáveis no viewport):
  - Mostrar conectores · arrastar alça ao longo do contorno · Adicionar conector · Excluir conector
  - Perfis com nº diferente de vértices: divisão automática das arestas

**Caixa "Restrição de início/fim"** (uma lista para o início e outra para o fim)
- Restrição (lista):
  - **Padrão** — aproxima uma parábola usando o 1º e o último perfil
  - **Nenhuma** — sem restrição de tangência
  - **Vetor de direção** → campo azul (plano, aresta, eixo) + Ângulo de inclinação + Comprimento da
    tangente + Inverter
  - **Normal ao perfil** → Ângulo de inclinação + Comprimento da tangente + Inverter
  - **Tangente à face** (perfil sobre face existente) → Comprimento da tangente
  - **Curvatura com a face** (continuidade de curvatura) → Comprimento da tangente
- **Aplicar a todos** (caixa) — desligado: uma alça de comprimento por segmento do perfil
- **Próxima face** (botão) — alterna a face de referência quando há mais de uma

**Caixa "Curvas-guia"** (caixa no título)
- Lista rosa de **curvas-guia** com **↑ ↓** — devem tocar todos os perfis (relação perfurar)
- **Influência da curva-guia** (lista): Até a próxima guia · Até a próxima aresta viva ·
  Até a próxima aresta · Global (linear)
- **Tangência** por guia (lista): Nenhuma · Normal ao perfil · Vetor de direção · Tangente à face +
  Ângulo de inclinação + Inverter

**Caixa "Parâmetros de linha de centro"** (alternativa às guias)
- Campo azul **Curva de linha de centro** (esboço/aresta) — os perfis seguem essa espinha
- **Número de seções** (deslizante) + Mostrar seções

**Caixa "Ferramentas de esboço"** — **Arrastar esboço** (move um perfil 3D e vê o loft mudar) ·
Desfazer arrasto

**Caixa "Opções"**
- **Mesclar faces tangentes** (caixa)
- **Fechar loft** (caixa) — liga o último perfil ao primeiro (anel; mín. 3 perfis)
- **Mostrar pré-visualização** (caixa)
- **Mesclar resultado** (caixa, ressalto)
- **Microtolerância** (caixa) — para perfis com arestas muito pequenas
- **Faces regradas** (caixa, nossa) — retas entre perfis em vez de transição suave

**Caixa "Recurso fino"** · **Caixa "Exibição de curvatura"** · **Caixa "Escopo do recurso"** —
como na varredura.

Kernel: `BRepOffsetAPI_ThruSections` — perfis, ponto inicial/final, faces regradas, suavização,
continuidade, fechar loft (repete o 1º perfil); conectores = escolhemos o vértice inicial e o
sentido de cada contorno. Restrições de início/fim, curvas-guia e linha de centro não existem
prontas: geramos seções intermediárias (amostrando guias/linha de centro) — mais trabalho.

## 6. Ressalto por contorno / Corte por contorno (Boundary Boss/Base · Boundary Cut) — ⏸ (fora do roteiro, decisão do Johann)

Sólido definido por uma **rede de curvas em duas direções**, com as duas direções de mesmo
peso e controle fino de tangência/curvatura nas bordas. Mais preciso e suave que o loft:
carcaças ergonômicas, cabos de ferramenta, carenagens, bocais. (Recurso **sólido**: entra em
Features; as superfícies continuam fora do escopo.)

Seleção inicial: curvas/esboços/arestas selecionados entram na **Direção 1**, em ordem.

**Caixa "Direção 1"**
- Lista rosa de **curvas** (esboços, arestas, bordas de face) com **↑ ↓** e remover; ponto aceito
  no início/fim
- Por curva selecionada na lista — **Tipo de tangência** (lista):
  - Padrão · Nenhuma
  - **Direção de tangência** → Alinhar com a próxima seção · Alinhar normal ao perfil · Vetor de
    direção (campo azul)
  - **Tangência com a face** · **Curvatura com a face** (curva sobre aresta de face existente)
  - Campos: **Comprimento da tangente** · **Ângulo de inclinação** · **Inverter** · **Aplicar a todos**
- **Conectores** — Mostrar · arrastar alças · Adicionar · Excluir (como no loft)

**Caixa "Direção 2"** (caixa no título)
- Lista azul de **curvas cruzando** as da Direção 1 (formam a rede)
- Mesmo **Tipo de tangência** por curva da Direção 1
- **Influência da curva** (lista, para curvas que não fecham a rede): Global · Até a próxima curva ·
  Até a próxima aresta viva · Até a próxima aresta · Linear

**Caixa "Opções e visualização"**
- **Mesclar faces tangentes** (caixa)
- **Fechar superfície** (caixa) — fecha a Direção 1 em anel
- **Mostrar pré-visualização** (caixa)
- **Aparar pela direção 1** (caixa) — corta o que as curvas da Direção 2 passarem além
- **Mesclar resultado** (caixa, ressalto)
- **Mostrar conectores** (caixa)

**Caixa "Recurso fino"** · **Caixa "Exibição de curvatura"** (malha, zebra, pentes por direção,
escala e densidade) · **Caixa "Escopo do recurso"** — como na varredura.

Kernel: `BRepOffsetAPI_MakeFilling` (preenchimento com restrições de borda C0/G1/G2 e curvas
internas = Direção 2) gera as faces; tampas planas + `Sewing` + `MakeSolid` fecham o sólido.
É o mais complexo dos três: implementar por último.

### Pré-requisitos para os três

- **Curvas** (seção 16): hélice/espiral, curva composta, curva por pontos XYZ, curva projetada —
  trajetórias e guias 3D
- **Esboço 3D** ou relação **Perfurar** no esboço (perfil tocando a trajetória/guia fora do plano)
- Seleção de **regiões** de esboço e **cadeias de arestas** (já existem em parte)

### Ordem
1. Varredura ✅ (escopo acima)
2. Loft (escopo definido pelo Johann)
3. Ressalto por contorno: fora do roteiro

## 7. Filete (Fillet) — 🟡

✅ arestas/faces/recursos selecionados, propagação tangente, múltiplos raios, **tamanho variável** (raio no início → raio no fim de cada aresta, inverter sentido; 08/11/2026 — o antigo "assimétrico" já era isto no OpenCascade e foi renomeado). Filete assimétrico (duas distâncias) e filete de face: ⏸ (o núcleo não oferece).

Abas do painel: **Manual** · **Assistente** (sugere/organiza filetes — ⏸)

**Caixa "Tipo de filete"**: Tamanho constante · Tamanho variável · Filete de face · Arredondamento completo

**Tamanho constante**
- **Itens a filetar**: lista de arestas, faces, recursos, loops; **propagação tangente**;
  pré-visualização completa / parcial / nenhuma
- **Barra de seleção rápida** ✅ (15/11/2026, Filete e Chanfro): tocar uma aresta com a caixa ativa a põe na lista
  e abre, ao lado do toque, a barra com a quantidade de cada opção: **Arestas da face …** (uma para cada face da
  aresta), **Arestas do <recurso>** (as do recurso que criou a aresta, ex.: o Corte), **Todas as côncavas** e
  **Todas as convexas** (do corpo da aresta; bordas tangentes, como as de um filete, não são nenhuma das duas).
  Mouse/caneta sobre a opção destaca as arestas antes; tocar soma à lista (sem repetir) e refaz a **prévia**; a
  barra passa a oferecer **Desfazer** (volta a lista de antes). Nada é confirmado antes do ✓. Arestas das faces do
  próprio filete em edição ficam de fora (só existem na prévia). Do loop: pendente.
- **Desempenho** ✅ (24/11/2026): toque → prévia sem espera, o ✓ reaproveita a prévia (§17 "Prévia e ✓ rápidos").
- **Parâmetros**: Simétrico · Assimétrico (distância 1 e 2) · Raio / Comprimento de corda ·
  **Filete de múltiplos raios** (raio por aresta, editável no rótulo)
- **Perfil**: Circular · Cônico Rho · Cônico Raio · Curvatura contínua
- **Recuo** (Setback): distância, vértices de recuo, recuo por aresta
- **Opções**: selecionar através das faces · manter recursos · cantos arredondados ·
  transbordamento: Padrão / Manter superfície / Manter aresta

**Tamanho variável**: raios por vértice, nº de instâncias intermediárias, transição suave/reta
**Filete de face**: conjunto de faces 1 e 2, ponto de ajuda, linha de retenção, largura constante,
  curvatura contínua
**Arredondamento completo**: faces laterais 1, face central, faces laterais 2

## 8. Chanfro (Chamfer) — 🟡

✅ distância-distância, ângulo-distância, assimétrico, inverter, só nas arestas escolhidas, **vértice** (D1/D2/D3 ou iguais, canto com três arestas retas; 08/11/2026). Deslocamento de face e face-face: ⏸.

**Caixa "Tipo de chanfro"**: Ângulo-distância · Distância-distância · Vértice · Deslocamento de face · Face-face
**Itens a chanfrar**: arestas/faces/vértices, propagação tangente, pré-visualização, **barra de seleção rápida**
(a mesma do Filete, §7) ✅
**Parâmetros**
- Ângulo-distância: distância, ângulo, **inverter direção**
- Distância-distância: Simétrico (D) · Assimétrico (D1, D2)
- Vértice: D1, D2, D3, distâncias iguais
- Deslocamento de face: distância(s), inverter
- Face-face: conjuntos de faces, linha de retenção / largura de corda
**Opções**: selecionar através das faces, manter recursos

## 9. Furo assistido (Hole Wizard) — ✅ (simples, rebaixado, escareado, roscado ISO; avançado pendente)

Abas: **Tipo** · **Posições**

**Aba Tipo**
- **Tipo de furo**: Rebaixado (counterbore) · Escareado (countersink) · Furo simples (broca) ·
  Furo roscado reto · Furo roscado cônico (tubo) · Rasgo rebaixado · Rasgo escareado · Rasgo
- **Norma**: ISO, DIN (fase 3: **ISO métrico**; demais ⏸)
- **Tipo de fixador**: cabeça cilíndrica (ISO 4762), cabeça chata (ISO 10642), sextavado (ISO 4017)…
- **Especificações do furo**
  - Tamanho: M1,6 … M64
  - Ajuste: Apertado · Normal · Folgado (diâmetros de passagem conforme norma)
  - **Mostrar dimensionamento personalizado**: Ø passagem, Ø e profundidade do rebaixo,
    Ø e ângulo do escareado, ângulo da ponta
- **Condição final**: Cego (profundidade, ângulo da ponta da broca) · Passante · Até o próximo ·
  Até o vértice · Até a superfície · Deslocamento da superfície
- **Rosca** (furos roscados): Ø broca de rosca e profundidade · profundidade da rosca
  (2×D, 1,5×D… ou valor) · **Rosca cosmética** (com/sem nota) · Remover rosca (furo do Ø nominal) ·
  classe de rosca
- **Opções**: folga de cabeça · escareado no lado próximo (Ø, ângulo) · escareado sob a cabeça ·
  escareado no lado distante · nota de rosca cosmética
- **Favoritos**: adicionar/atualizar/excluir/salvar/carregar
- **Escopo do recurso**

**Aba Posições**
- Selecionar face/plano → modo **ponto de esboço**: cada clique é um furo
- Posicionar com cotas e relações (é um esboço comum)

**Furo avançado** (pilha de elementos no lado próximo e distante) — ⏸
**Rosca modelada** (Thread): aresta de início, face de início, deslocamento; condição final
  (cego, nº de voltas, até a seleção); especificação (tipo, tamanho, Ø, passo, cortar/extrudar,
  espelhar perfil, girar); rosca à direita/esquerda, múltiplas entradas — F3 (final)

## 10. Casca (Shell) — ✅

**Parâmetros**: espessura · **faces a remover** (lista) · Casca para fora · mostrar pré-visualização
- Sem faces selecionadas = **casca fechada**: peça oca por dentro, parede de espessura constante
  (ver com Vista de seção) ✅. Para fora: a parede cresce para fora e o volume original vira o vazio ✅.
- **Parede que não cabe** ✅ (26/12/2026): o kernel às vezes devolve a peça cheia, válida e sem erro; quando o volume
  não muda, o recurso dá erro com o motivo provável e a peça fica como estava.
- **Conferência do resultado** ✅ (27/12/2026, `src/kernel/casca.ts`): além do volume, confere a validade e mede a parede
  em até 48 pontos (folga de 1 %, mínimo 0,002 mm); fora disso o recurso dá erro com o motivo (e o raio, se ele não passa da
  parede). Filete encostado na face removida (plana): a boca é refeita a partir do oco fechado. **Vários corpos**: com
  faces, só o corpo delas; sem faces, todos, cada um continua separado. Raio menor ou igual à parede: recusado (o kernel não faz).
**Configurações de múltiplas espessuras**: espessura por face (lista de faces + valor)

## 11. Nervura (Rib) — ✅

Perfil: esboço aberto (linha/arcos)
**Parâmetros**
- Espessura: Primeiro lado · Ambos os lados · Segundo lado; valor
- Direção da extrusão: **Paralela ao esboço** · **Normal ao esboço**
- Inverter lado do material
- Inclinação liga/desliga → ângulo, para fora
- Tipo (normal ao esboço): Linear · Natural
**Contornos selecionados**

## 12. Inclinação (Draft) — ✅ (plano neutro)

Abas: Manual · Assistente (⏸)
**Tipo**: Plano neutro · Linha de partição · Inclinação em degrau (degraus cônicos / perpendiculares)
**Ângulo de inclinação**
**Plano neutro** (face/plano), inverter
**Faces a inclinar** (lista)
**Propagação**: Nenhuma · Ao longo da tangente · Todas as faces · Faces internas · Faces externas
**Permitir ângulo reduzido**

## 13. Outros recursos de corpo

| Comando | Campos principais | Fase |
|---|---|---|
| Engrenagem | ✅ (25/11/2026, pedido C3) **Toolbox → Engrenagem** (27/11/2026: saiu de Features; recurso e arquivos antigos iguais): retas, helicoidais, cremalheira, cônicas retas, sem-fim, coroa, internas; perfil evolvente exato gerado no kernel, valores no recurso (duplo toque → painel). Detalhes em [biblioteca.md](biblioteca.md) §Engrenagens | ✅ |
| Domo (Dome) | ✅ (04/11/2026) faces planas, altura, inverter (côncavo): calota esférica que sobe a altura no centro e encosta no ponto mais afastado do contorno (face circular: calota exata; termina 0,01% do raio para dentro da borda, senão a booleana do kernel falha). Ponto/esboço de restrição, elíptico e contínuo ⏸ | ✅ |
| Envolver (Wrap) | tipo: gravar/em relevo/riscar; método analítico/spline; esboço, face, espessura | ⏸ |
| Combinar (Combine) | ✅ (04/11/2026) Adicionar · Subtrair (do corpo principal) · Comum; corpos tocados na peça ou na pasta Corpos sólidos | ✅ |
| Dividir (Split) | ✅ (04/11/2026) planos/faces planas de corte. **Corpos resultantes** (10/11/2026): o plano corta a peça em **regiões** (num "S" ele cruza várias vezes = uma região por trecho); o painel lista cada região (nº e volume) com uma marca: **marcada = vira corpo separado**, **desmarcada = fica junta** (as desmarcadas do mesmo corpo voltam a se unir entre si); **tocar no nome destaca a região** no modelo (azul); "Separar todas" / "Juntar todas". A escolha fica no recurso e é **reaplicada ao reconstruir** pela assinatura de cada região (centro e volume mais parecidos; região nova que não estava na lista = separada). **STL**: sólido (até 10 000 triângulos) divide normalmente; **corpo de malha** não se corta: o painel oferece **"Converter … em sólido"** (simplifica para até 10 000 triângulos, a mesma conta da janela "STL grande"; referências ao corpo de malha seguem para o sólido). Fluxo completo conferido em Node (`scripts/teste-dividir.ts`): dividir → mover um corpo → esboço na face do corte com Converter entidades (face) → Extrusão "Até a superfície" na face do corte do outro corpo com Mesclar → 1 corpo. Esboço como ferramenta, "consumir corpos" e salvar corpos em arquivos ⏸ (use "Inserir em nova peça" no menu do corpo) | ✅ |
| Mover/Copiar corpos | ✅ (04/11/2026) **Mover/Copiar corpo**: ΔX/ΔY/ΔZ, girar em X, Y, Z (graus, em torno da origem ou do centroide), copiar N vezes. Move a peça inteira, **inclusive corpos de malha (STL)**, ou só os corpos escolhidos (campo Corpos). Até vértice e modo restrições ⏸ | ✅ |
| Excluir/Manter corpo | ✅ (04/11/2026) excluir os corpos escolhidos ou manter só eles (sólidos e malhas STL) | ✅ |
| Escala (Scale) | ✅ (04/11/2026) em torno do centroide / origem / sistema de coordenadas; **só uniforme** (o OpenCascade do navegador não exporta a transformação não uniforme). Vale para corpos de malha | ✅ |
| **Multicorpo** | ✅ (04/11/2026) **Mesclar resultado** (caixa Opções de Extrusão, Revolução, Varredura e Loft; desmarcado = corpo separado). Pasta **Corpos sólidos (N)** no alto da árvore: cada corpo com o nome do último recurso que mexeu nele; toque seleciona (destaca as faces) ou entra no campo de corpos do comando; **botão direito / toque longo (dedo ou caneta)** abre o menu do corpo: ícones Ocultar/Mostrar · Isolar · Transparência · Enquadrar, e Mover/Copiar · Combinar · Excluir corpo · Manter só este corpo · **Inserir em nova peça** (peça derivada numa aba nova: mesma árvore + Manter corpo) · Editar recurso · Mostrar na árvore. Corpo oculto também não é tocado. Referência de corpo = centro e volume (malha: recurso + cópia). Aparência por corpo ✅ (menu do corpo); material por corpo ⏸ | ✅ |
| Interseção, Recuo, Flexionar, Deformar, Forma livre | — | ⏸ |
| **Rosca** (modelada) | ✅ (04/11/2026) face cilíndrica (pino = externa, furo = interna, detectado pela normal), tamanho ISO métrico grosso (sugerido pelo Ø da face; preenche o passo) ou personalizado, passo, comprimento (para na ponta da face), rosca esquerda, começar na outra ponta. Perfil em V de 60° varrido numa hélice (externa 0,6134 P; interna 0,5413 P). Antes do corte a peça tem as faces do mesmo cilindro unificadas (a lateral de cilindro extrudado vem em duas metades e a booleana falhava na costura). **Qualquer comprimento até a altura da face corta** (16/12/2026): a hélice é feita em trechos de uma volta (a varredura inteira às vezes não cortava nada, sem aviso); rosca até a borda sai limpa pela borda livre e é aparada onde há ressalto/cabeça; comprimento maior que a face é limitado com aviso. **Nunca falha em silêncio**: conferida pelo volume — se o kernel não tirar o volume esperado do sulco, a peça fica sem a rosca e o recurso mostra o aviso "A rosca não cortou o material: …", sem derrubar os seguintes. Vale também para a rosca real da Biblioteca de fixação. Rosca cosmética com nota no desenho ⏸ | ✅ |
| **Inserir peça** | ✅ (04/11/2026) outra peça (.wjcad) do cofre entra como corpo: cópia da árvore dela (até a barra de retrocesso) calculada à parte, botão **Atualizar do cofre**; **Espelhar** (Lateral/Frontal/Superior: lado esquerdo/direito), ΔX/ΔY/ΔZ, mesclar ou corpo separado | ✅ |

## 14. Padrões

### Padrão linear (Linear Pattern) — ✅
**Direção 1**
- Referência de direção (aresta, cota, eixo, linha), **inverter**
- Modo: **Espaçamento e instâncias** · **Até a referência** (geometria de referência,
  deslocamento, centroide do recurso ou referência selecionada)
- Espaçamento, nº de instâncias
**Direção 2** (caixa no título): igual + **Padronizar somente a semente**
**Recursos e faces**: lista de recursos · lista de faces
**Corpos**: lista de corpos
**Instâncias a pular**: clicar nos pontos rosa no viewport
**Opções**: variar esboço · padrão de geometria · propagar propriedades visuais ·
  pré-visualização completa/parcial
**Instâncias a variar**: incremento de cotas por direção; modificar instância individual

### Padrão circular (Circular Pattern) — ✅
**Direção 1**: eixo (eixo, aresta circular, face cilíndrica, cota angular), inverter ·
  **Espaçamento das instâncias** (ângulo entre elas) ou **Espaçamento igual** (ângulo total) ·
  nº de instâncias
**Direção 2**: simétrica
**Recursos e faces · Corpos · Instâncias a pular · Opções · Instâncias a variar** (como no linear)

**Pré-seleção (padrões e espelhar)** ✅: recursos selecionados na árvore antes do comando (vários
com Ctrl/Shift) entram direto na lista; plano/face, eixo ou aresta pré-selecionados vão para o
plano de espelho / direção / eixo. Com o comando aberto, tocar um recurso na árvore o põe ou tira
da lista sem ativar a caixa. A barra de contexto do recurso tem Espelhar / Padrão linear / circular.
Também usam pré-seleção: revolução (eixo), inclinação (plano neutro), plano (2 planos → médio;
plano + aresta → ângulo), eixo (2 planos, 2 vértices) e Medir.

### Espelhar (Mirror) — ✅
**Face/plano de espelho**
**Recursos a espelhar** · **Faces a espelhar** · **Corpos a espelhar** (mesclar sólidos, costurar superfícies)
**Opções**: padrão de geometria, propagar propriedades visuais, pré-visualização completa/parcial

### Outros padrões — ⏸ (registrados)
- Orientado por curva: curva, nº, espaçamento/igual, método (transformar/deslocar curva),
  alinhamento (tangente/ao original), normal à face
- Orientado por esboço: esboço de referência, ponto de referência (centroide/ponto)
- Orientado por tabela: tabela X/Y, sistema de coordenadas, ponto de referência
- Padrão de preenchimento: limite, layout (perfuração/concêntrico/quadrado/polígono),
  espaçamento, ângulo de escalonamento, margens, semente (círculo, quadrado, losango, polígono)
- Padrão variável: tabela de variações

## 15. Geometria de referência — ✅ plano, eixo, ponto e sistema de coordenadas

- Planos e eixos são **selecionáveis no viewport** ✅: borda de qualquer plano (prioridade sobre a
  peça); área de plano criado pelo usuário quando está na frente da peça; planos principais pela
  área só onde não há peça. Mostra a barra de contexto (Esboço, Normal a, Ocultar…), serve para
  "Novo esboço" e para campos de comando que aceitam plano/eixo.

### Plano
- **Primeira / Segunda / Terceira referência**: cada uma com seleção + restrição:
  Coincidente · Paralelo · Perpendicular · Projetar · Paralelo à tela · Tangente ·
  **Distância** (valor, inverter) · **Ângulo** (valor, inverter) · Plano médio
- Nº de planos (para distância/ângulo repetidos)
- Status: "Totalmente definido" quando as referências bastam
- **Origem do esboço no plano** (10/11/2026): planos novos têm **origem fixa** = projeção da origem da
  peça no plano (`origemFixa`); se a face de referência mudar, o esboço sem cotas não anda junto. Planos
  criados antes continuam com a origem no centro da face (nada muda nos arquivos existentes). ✅

### Eixo
Uma linha/aresta/eixo · Dois planos · Dois pontos/vértices · Face cilíndrica/cônica · Ponto e face/plano

### Sistema de coordenadas — ✅ (04/11/2026)
Origem (vértice/ponto/centro de aresta; vazio = origem da peça), eixo X e eixo Y (aresta, eixo ou
face/plano pela normal), inverter X e Y; Z = X × Y; sem Y, Y fica perpendicular a X. Tríade
colorida no modelo. Usado como centro da Escala. Posição/rotação numéricas ⏸

### Ponto — ✅ (04/11/2026)
Centro de arco · Centro da face · Interseção (aresta × plano/face ou aresta × aresta) · Projeção
(vértice/ponto em plano/face) · Ao longo da aresta (distância ou porcentagem) · Coordenadas X, Y, Z.
Marca no modelo, tocável onde um vértice é aceito (eixo por dois pontos, Até o vértice, origem de
sistema). Distribuir N pontos ⏸

### Centro de massa · Caixa delimitadora — 🟡 (mostrados em Avaliar → Massa)

## 16. Curvas (menu Curvas ▾) — ✅ (linha de partição ⏸)

Recurso **Curva** na árvore; aparece em laranja no modelo e pode ser tocada no viewport ou na
árvore para entrar na **trajetória**, nas **curvas-guia** da varredura/loft e na **linha de
centro** do loft (também nos cortes). Esboços usados ficam aninhados na curva.

- **Hélice e espiral** ✅: círculo de base = esboço com um círculo (centro, diâmetro e plano;
  pré-selecionado); definido por **passo e revolução · altura e revolução · altura e passo ·
  espiral**; passo, altura, revoluções, **inverter direção**, **ângulo inicial**, sentido
  **horário/anti-horário**; caixa **Hélice cônica** (ângulo, para fora). Passo variável ⏸.
- **Curva por pontos XYZ** ✅: tabela "x; y; z" (um ponto por linha; aceita colar de planilha,
  vírgula decimal); passa por todos os pontos; **curva fechada**. Importar arquivo de pontos ⏸.
- **Curva por pontos de referência** ✅: vértices em ordem (↑ ↓); curva fechada.
- **Curva composta** ✅: esboços, arestas e curvas ligados pelas pontas numa cadeia única
  (erro claro se houver vão ou ramificação).
- **Curva projetada** ✅: **esboço em faces** (normal do esboço, inverter, bidirecional) e
  **esboço em esboço** (dois esboços em planos que se cruzam).
- **Linha de partição** ✅ (04/11/2026), menu Curvas ▾: esboço projetado nos dois sentidos da normal divide as faces escolhidas (BRepAlgoAPI_Splitter com as curvas sobre as faces); volume igual, faces separadas para inclinar/filetar/pintar. Silhueta e interseção como ferramenta ⏸

## 18. Edição direta (corpos sem árvore) — ✅ (03/11/2026)

Para corpos importados (STEP/STL), mas vale para qualquer sólido. Faixa Features → **Edição direta ▾**.
Kernel em `src/kernel/edicaoDireta.ts`. O OpenCascade do navegador **não tem** o "defeaturing"
(`BRepAlgoAPI_Defeaturing`): cada caso é resolvido com sólidos simples e booleanas, só onde o
resultado é garantido; fora disso o recurso para com mensagem clara (nunca geometria errada).
Depois da edição as faces coplanares são unidas (`simplify`).

| Comando | Campos | Comportamento |
|---|---|---|
| **Mover face** | Faces (várias) · Distância (mm) · Inverter | Face **plana**: anda ao longo da normal (fora = põe material; Inverter = tira). As faces vizinhas precisam ser perpendiculares ao movimento (planas) ou cilindros com eixo nessa direção — peças prismáticas; senão: recusa. **Furo/pino** (cilindro de 360°, pontas retas): muda o raio (fora do material: furo fecha, pino engrossa). Distância aparece como cota "D" no modelo |
| **Excluir face** | Faces | **Furo**: preenche (inclui ponta cônica de broca). **Pino**: sai. **Filete de raio constante** entre duas faces com tangências retas (convexo ou côncavo): a quina viva volta. Face plana: recusa ("use Mover face"). Saída de furo inclinada: recusa |
| **Substituir face** | Faces a substituir · Face substituta (azul) | Faces planas vão até o plano da face substituta (paralela); mesmas regras de vizinhas do Mover face |

Pendentes: mover com translação/rotação livre, vizinhas inclinadas (estender a vizinha),
excluir face genérica (precisa do defeaturing), filete variável.

## 17. Gerais da peça

| Função | Campos / comportamento | Fase |
|---|---|---|
| **Barra de retrocesso** | arrastar na árvore; inserir recursos no meio; rolar para frente/trás | ✅ |
| Reordenar recursos | arrastar na árvore (✅ hoje com ▲▼) | 🟡 |
| Suprimir / Reativar | por recurso e **por configuração** (cada configuração guarda o que fica suprimido) | ✅ |
| **Destaque do recurso** | selecionar um recurso na árvore pinta as faces dele na peça (outro tom); esboço selecionado destaca o recurso que o consome | ✅ |
| Pai/filho | lista de referências do recurso; **excluir o pai** abre "Confirmar exclusão" com os filhos (excluídos junto, padrão) e os absorvidos (esboço, opcional) | 🟡 (exclusão ✅) |
| Editar recurso / Editar esboço | menu de contexto ✅; **duplo clique/duplo toque numa face** mostra as cotas do esboço e os valores do recurso (D1, R, espessura…) sobre o modelo, editáveis no lugar (aceita "=expressão") ✅. **Pedido C4 (15/11/2026)**: **duplo clique no recurso na árvore** mostra as cotas dele no modelo, como no CAD de referência (recurso sem cotas abre o painel; esboço continua abrindo para editar; o painel inteiro: "Editar recurso" na barra); **duplo clique no corpo** (pasta Corpos sólidos) mostra as cotas de todos os recursos que o fizeram. Depois de **Mover corpo/Escala** as faces continuam da extrusão que as criou (o D1 aparece). Recurso sem faces próprias (plano, Mover corpo…) mostra os valores num lugar de reserva (esboço, referência, itens usados, meio da peça); se não houver nenhum, o aviso diz qual recurso ficou de fora. O valor digitado segue o **campo do painel** (ΔX = −20 no Mover corpo vale; profundidade 0 ou negativa, não). A caixa de valor tem o **botão calculadora** ✅ | ✅ |
| **Alças de arrasto** | seta na ponta da extrusão/corte (D1 e D2, cego/plano médio) arrastável durante o comando ✅; ângulo da revolução ⏸ | 🟡 |
| **Instant3D** | arrastar faces/cotas com alças fora do comando | ⏸ |
| **Filtro de seleção** | barra de vistas → funil ▾: Faces · Arestas · Vértices · Planos · Eixos · Curvas 3D (vários juntos) e Limpar; vale para seleção na peça, campos dos comandos, Medir, realce e Selecionar outro (escolher o plano de um esboço não é filtrado); aviso "Filtro: …" na barra de status (toque desliga); **F5** liga/desliga lembrando a escolha; **X / E / V** só faces / arestas / vértices | ✅ |
| **Selecionar outro** | botão direito → lista das entidades sob o cursor (faces de trás, arestas, vértices), com realce ao passar; também dentro de comandos para o campo ativo | ✅ |
| Esboço como filho do recurso | árvore aninhada (Extrusão1 ▸ Esboço1); **seta ▸/▾** mostra os elementos usados: esboço absorvido, recursos (padrões/espelho), faces/arestas/vértices/planos/eixos escolhidos e o plano do esboço; toque destaca/seleciona; recolhido por padrão | ✅ |
| **Equações e variáveis globais** | nome = valor/expressão; usar em cotas; funções (if, sin, sqrt) | ✅ |
| **Configurações** | variações da peça no mesmo arquivo. Na árvore, "Configuração: <nome>" → trocar, **Nova configuração** (copia a ativa), **Tabela de configurações**: colunas = configurações (ativar, renomear, excluir), linhas = parâmetros que variam (cotas dos esboços `Dn@Esboço` e valores dos recursos `D1@Extrusão`, R, espessura, instâncias…; aceita expressões) e "Suprimido em" por recurso. Valores ao vivo = configuração ativa; trocar guarda e aplica. Parâmetro que não varia vale para todas | ✅ |
| Tabela de projeto (planilha externa) | importar/exportar a tabela como CSV | ⏸ |
| **Prévia e ✓ rápidos** | (24/11/2026, relato do Johann: filete lento na Caixa 60×60) cada toque refaz a prévia **sem espera** e cancela a anterior (só a mais nova vai ao kernel); a peça com o recurso aparece primeiro e o material removido (vermelho) logo depois; **o ✓ reaproveita a prévia** (nada é reconstruído de novo) em todos os comandos; destaques e prévia sem recompilar shaders a cada toque (compilados ao abrir a peça). Medido no tablet simulado: ✓ → peça na tela 20–60 ms, toque → prévia 50–170 ms; roteiro `scripts/roteiro-desempenho.cjs` | ✅ |
| **Material** | biblioteca (aço, alumínio, inox…), densidade → massa | ✅ |
| Aparência | ✅ (04/11/2026) painel **Aparência** (barra de contexto da face, menu do corpo, Material ▸ "Aparência (cor) da peça…"): Aplicar em **Face / Corpo / Peça**, paleta, cor do sistema, **RGB ou HSV** (barras e números), código hexadecimal, **Remover aparência**, prévia no modelo antes do OK, desfazer. A face vence o corpo, que vence a peça, que vence o material. Faces/corpos guardados por assinatura (acompanham recursos). **STEP AP214/AP242 abre com as cores do arquivo** (sólido e face; lidas do texto do STEP em `src/kernel/coresStep.ts`, ligadas às faces pela caixa dos vértices); "Usar as cores do arquivo importado" desliga. Estados de exibição ⏸ | ✅ |
| Propriedades personalizadas | código, descrição, material, massa | ⏸ |
| Erros de reconstrução | ✕ vermelho / ⚠ amarelo na árvore, "O que está errado" | 🟡 |
| Importar / exportar | exportar STEP ✅, STL ✅ — botão **Exportar** ao lado do Salvar, como "Salvar como": explorador do cofre aberto na pasta da peça, tipo STEP/STL, ou **No dispositivo** (`exportarComo` em `src/comum/cofre.ts`, 07/11/2026). **Importar STEP (.step/.stp) e STL** ✅ (01/11/2026): Arquivo → Abrir arquivo do aparelho; vira peça nova com o recurso **Corpo importado** (sólido sem a árvore de origem; o arquivo fica dentro do .wjcad) e dá para modelar por cima (cortes, furos, filetes…). STL é malha: até 10 000 triângulos eles são costurados num sólido e os coplanares viram uma face só (curvas ficam facetadas); **acima disso (escaneamentos 3D) entra como corpo de malha** (`src/kernel/stl.ts`, leitura em JS sem o OpenCascade, ✅ 01/11/2026): só exibição, volume se a malha for fechada, sem cortes/filetes nem seleção de faces — costurar 30 mil triângulos já leva ~20 s e 400 mil não termina. **Simplificar ao abrir** ✅ (03/11/2026): STL acima de 10 000 triângulos abre a janela "STL grande" — simplificar para 5 mil / 10 mil (vira sólido editável), 50 mil / 200 mil (malha leve), outro número, ou abrir como está. Algoritmo em `src/kernel/stl.ts` (`simplificarStl`: agrupamento de vértices em grade com posição de erro quadrático mínimo; bisseção no tamanho da célula; mantém a malha fechada; roda no worker). Ex.: 1,46 milhão → 9,7 mil em ~3 s, volume −0,2%. **Triângulos ao contrário** ✅ (03/11/2026): a leitura do STL reorienta a malha (`orientar` em `src/kernel/stl.ts`: percorre os vizinhos pela aresta e deixa cada parte coerente, pela maioria do arquivo; malha fechada inteira do avesso é virada), então partes gravadas ao contrário pelo exportador não aparecem mais como furos e o volume fecha. Corpos de malha também são desenhados dos dois lados (o que sobrar invertido, ou malha aberta, não vira furo) e sombreados pela face (normal tirada da geometria na GPU, atributo `plano` em `src/viewport.ts`): em STL de CAD as normais de vértice se anulam onde corpos se encostam ou há triângulos degenerados e viravam manchas brancas no tablet. **Arestas suaves** ✅ (04/11/2026): arestas entre faces planas quase tangentes (até 20°) não são desenhadas — num sólido vindo de STL cada triângulo vira face e as partes curvas ficavam listradas de preto; continuam tocáveis (`arestasSuaves` em `src/main.ts`). **Triângulos vazios** ✅ (03/11/2026): registros do STL binário com os três vértices em (0, 0, 0) (exportador que reserva o número de triângulos e não preenche parte deles) ficam fora da malha e são avisados ao abrir (janela "STL grande" e aviso na tela): a peça mostra falhas onde eles deveriam estar e o arquivo precisa ser exportado de novo (`triangulosVaziosStl`). Arquivo de CAD comercial: exportar STEP AP214 no CAD de origem. Importar montagem STEP, 3MF, DXF de face ⏸ | 🟡 |

### Campos ligados a variável global (11/12/2026) — ✅
Campo numérico com equação mostra o globo; editar o número (digitando, −/+ ou calculadora) muda a **variável global** (aviso "Muda também N" e botão Desvincular sob o campo). Igual nas cotas do recurso no modelo. Ver `sketch.md` §4.
