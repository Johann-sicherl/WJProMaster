# Aeronave no WJCAD (função-mãe do Toolbox)

> Especificação da fatia **A0** (26/12/2026). Entregue: A1 (contrato, grupo e pose). Base: `main` 6f9e27f e medições no kernel do projeto (§3).
> Só a forma, para aeromodelo, drone e estudo. Nada de aeronave tripulada, estrutura ou desempenho nesta etapa.
> Asa, perfis e Corpo aerodinâmico: [aerofolios.md](aerofolios.md).

## 1. Pedido do Johann (26/12/2026, textual)

> "Insira a função asa dentro de uma outra função do toolbox, esta nova função será a "Mãe" de todas, quero poder contruir um aviao/aeromodelo completo com ela, pelo menos a parte de design por enquanto. Primeiro, função, Asa, já está em desenvolviemento mais avançado, quero outra, Fuselagem, abre as opções de desenvolver a fuselagem, sendo completamente editável a quantidade de fuselagens e onde elas irão ficar em relação a asa, e emprenagens, como ailerons, flaps, flap fouler, slots, airbrakes, e também a cauda, se é cauda em V, cauda em T, cauda tradicional, formato paralelo, eliptico, entre outros, acredito que as cauda é semelhante a funçao da asa só que menor, e também de maneira prática, quero arrastar livremente, ou por coodenadas a posição dos corpos, quero que já tenha entre os corpos, os dispositivos de alívio de arrasto, como se fosse um filete entre a asa e a fuselagem, ou entre a fuselagem e a cauda, adicione a função de Winglet, e todas as variações de winglet que existem."

**Empenagem** é a cauda (estabilizador e deriva); ailerons, flaps, slots e freios aerodinâmicos são **superfícies** da asa.

## 2. O que a proposta da central vira depois das medições

| Proposta | Situação | Por quê |
|---|---|---|
| Aeronave é um grupo na Peça, com painel próprio e cada parte um recurso com erro isolado | **Confirmada** | A carenagem precisa das partes no mesmo modelo, e o erro de uma não derruba as outras |
| Separar em recursos evita refazer o avião inteiro | **Refutada como está hoje** | `regenerar` refaz a árvore toda a cada mudança: 5,2 s com a asa separada da fuselagem, 7,5 s com tudo mesclado. É preciso **guardar o sólido e a malha de cada parte**; com isso, 0,06–1,8 s (§3.4) |
| Fuselagem por revolução, extrusão ou seções | **Confirmada** | Por seções: 39 ms, sólido válido. Revolução aceita qualquer perfil: do arqueado, gira a espessura, sem a curvatura |
| Caudas pelo motor da Asa | **Confirmada, com um acréscimo** | A forma serve, mas falta **posição e giro** no recurso. Mover corpo solta os nomes das faces |
| Superfícies móveis | **Confirmada** | Todos os tipos medidos saíram válidos; o encaixe exige conferir a interferência (§3.3) |
| Winglet como estação da Asa | **Refutada** | A Asa aceita até 85°, mas afina o winglet: 10,8 mm viram 0,9 mm. O winglet precisa de motor próprio (§3.2) |
| Junção asa/fuselagem por filete | **Refutada** | O filete do kernel falha na maioria dos casos com a asa fora do centro. A carenagem por loft passou em todos em que o perfil cabe na altura da fuselagem (§3.1) |
| Prévia leve no arraste | **Confirmada** | Refazer a junção custa ≈ 0,6 s: durante o arraste só a malha se move, a carenagem volta ao soltar |

## 3. Medições

**Como:** Node 22 e o kernel do projeto (uma thread) num Xeon de 2,3 GHz, 4 núcleos, com até 3 medições ao mesmo tempo. Tempos de execução única: servem de ordem de grandeza. **No tablet não foi medido.** Scripts fora do repositório.
**Modelo:** asa NACA 2412, corda 200 → 120, meia envergadura 600, recuo 20; fuselagem de 900 mm por 7 seções, 100 × 120 mm na maior; caudas em 0009; bordo de fuga de 0,8 mm.

### 3.1 Junção asa/fuselagem

"Altura" é a posição da asa em relação ao centro da fuselagem.

| Filete do kernel | Passou | Falhou ("kernel não concluiu") |
|---|---|---|
| Asa no centro, fuselagem por seções | R0,3 · R2 · R5 · R10 (0,2–1,2 s) | R15 · R20 |
| Asa no centro, fuselagem cilíndrica | R0,3 a R20 | nenhum |
| Fuga de 0 ou 2 mm, no centro | R2 · R5 · R10 | R20 |
| Asa a ±15 mm | nenhum | R5 · R10 |
| Asa a +30 mm | R2 | R5 (com e sem as arestas da fuga) · R10 · R20 |
| Asa a −30 mm | R1 · R5 só sem as arestas da fuga | R2 · R5 · R10 · R20 |
| Cilindro, asa a ±30 mm | nenhum | R5 · R10 |

**O bordo de fuga de 0,8 mm não é o que quebra o filete**: no centro ele passa com fuga de 0, 0,8 e 2 mm. O que quebra é a asa alta ou baixa.

| Carenagem por loft (as duas junto com asa e fuselagem) | Resultado |
|---|---|
| Raio 5, 10, 20 e 30, asa no centro | Válida, um corpo |
| Raio 10 e 20 a +30 mm; 2, 5, 10 e 20 a −30 mm; 10 a ±45 mm | Válida, um corpo |
| Raio 10 a +55 mm | Recusada: o perfil sai da altura da fuselagem |
| Deriva, cauda em V (35°), V invertido, cruciforme e T | Válida, um corpo, com a **mesma conta** girada em torno do eixo da fuselagem |

- **Criar as duas carenagens:** 0,09–0,19 s. **Unir tudo:** 4,3–6,0 s numa operação só, 7–13 s uma a uma.
- **O que não funcionou:** unir a carenagem por cima da asa inteira (tangente a ela): 12,9 s e sólido inválido. Funciona tirando o trecho da asa junto à fuselagem e pondo a carenagem no lugar.
- **Mudar o ângulo de encontro** com a fuselagem (0° a 30°) não alterou o tempo da união.
- **Forma conferida em uma captura** (asa no centro e estabilizador): contorna o bordo de ataque e termina em cauda atrás da fuga. Nas outras alturas e caudas só foram conferidos validade, corpo único e volume.

### 3.2 Winglet

Altura 80 mm, corda 120 → 60, NACA 0012 (10,8 mm de espessura a meia altura).

| Winglet como 3ª estação da Asa de hoje | 45° | 60° | 75° | 80° | 85° | 86° | 90° |
|---|---|---|---|---|---|---|---|
| Espessura real (mm) | 7,6 | 5,3 | 2,7 | 1,8 | 0,9 | recusa | recusa |

A Asa corta sempre em planos paralelos à raiz; quanto mais em pé o painel, mais fino ele fica. O bordo de fuga afina junto.

| Seções perpendiculares ao caminho da envergadura | Resultado |
|---|---|
| Inclinação de 15°, 60°, 90°, 105°, 120° e −90°, raio 25; 90° com raio 0, 5, 8 e 60 | Válido, volume a ≤ 0,06 % do teórico, 0,04–0,25 s |
| Curva em **uma superfície só** | 11 faces em vez de 26 a 62, mesmo tempo |
| Curva pelo loft suave do kernel | **Errado**: volume absurdo ou negativo, com o kernel dizendo "válido" |
| Ponta enflechada · placa de ponta · três penas | Válidas: 0,04 · 0,6 · 1,9 s |
| Duplo, cima e baixo | Válido: 0,8 s com a lâmina de baixo separada; 6,2 s unindo duas asas inteiras |
| Anel de 330° | Válido: 0,3 s |

**Conferir sempre o volume.** "Válido" no kernel não acusa volume absurdo nem superfície que se cruza: com raio de 5 mm, menor que a meia espessura (7,2 mm), ele também diz válido. O motor precisa recusar raio menor que a meia espessura.

### 3.3 Superfícies com folga e deflexão

O perfil é cortado em 2D; cada parte vira um sólido entre as duas pontas do trecho.

| Superfície | Corte na asa | Parte móvel | Resultado |
|---|---|---|---|
| Simples (aileron, flap, profundor, leme), eixo a 70, 75 e 85 %, folga 0,3 · 0,5 · 1 mm | 0,34–0,45 s | ≈ 0,03 s | Válida. Folga pedida mantida a ±20°; a 40° cai de 0,5 para 0,2–0,4 mm, e a de 0,3 mm já encosta |
| Simples a 60° | — | — | **Interfere** com folga 0,3 e 0,5; livre com 1 mm |
| Com fenda, 28 % da corda | 1,0–1,3 s | ≈ 0,05 s | Válida; fresta de 0,5 mm fechada, 2,2 mm a 20° e 2,8 mm a 40° |
| Fowler, 30 % da corda | 1,2–1,5 s | ≈ 0,05 s | Válida; fresta de 0,5 · 3,9 · 4,4 mm (0°, 10°, 35°) |
| Bipartido, chapa de 1,2 mm | 1,0–1,3 s | ≈ 0,06 s | Válida, folga mantida até 60° |
| Freio aerodinâmico no extradorso | 0,9 s | ≈ 0,06 s | Válida, sem interferência até 60° |
| Slat, 15 % da corda | 0,5 s | ≈ 0,03 s | Válida; **interfere** na posição intermediária que escolhi e fica a 0,1 mm na estendida |

Slat e Fowler precisam de posição calculada e de conferência de interferência; não basta um deslocamento fixo. A fenda fixa no bordo de ataque (slot) usa o mesmo corte do slat e **não foi medida**.

### 3.4 Aeronave completa

Fuselagem, asa, 2 flaps a 20°, 2 ailerons, estabilizador, deriva e 4 carenagens (asa e estabilizador): 14 corpos.

| Etapa | Tempo |
|---|---|
| Calcular os 14 corpos soltos | 1,2 s |
| Malha e topologia dos 14 | 2,4 s |
| Unir asa, cauda, fuselagem e carenagens de uma vez | 8,0 s |
| Unir metade, espelhar e juntar no plano de simetria | 5,0 s (mesmo volume) |

| Refazer uma parte, com as outras guardadas | Cálculo | Malha e topologia |
|---|---|---|
| Deflexão do flap | 0,03–0,05 s | 0,03–0,04 s |
| Tamanho do flap | 0,8–0,9 s | 0,4 s |
| Mover a asa, com a carenagem | 0,26 s | 0,37 s |
| Engordar a fuselagem, com a carenagem | 0,25–0,31 s | 1,5 s |

Estes tempos são de um lado; o outro é espelho.

**Com os recursos de hoje** (Asa, Corpo aerodinâmico e Mover corpo; sem superfícies nem carenagem), cada mudança custa **5,2 s** com a asa em corpo separado e **7,5 s** com tudo mesclado. A malha sozinha leva ≈ 3 s, e só 8 das 22 faces ficam com nome.

### 3.5 Exportação

| | STEP | STL na tolerância atual (0,01 mm) |
|---|---|---|
| 14 corpos soltos | 0,1 s, 1,9 MB; reabre com 14 sólidos válidos | 16 s, 66 MB, 1,33 milhão de triângulos; 4 arestas fora de par |
| Unida (corpo + 4 móveis) | 0,1 s, 2,4 MB; reabre com 5 sólidos válidos | 17 s, 64 MB, 1,28 milhão; malha fechada |

- **STL mais leve:** 0,02 mm → 6,4 s e 29 MB; 0,05 mm → 2,6 s e 9,6 MB.
- **Massa:** nos corpos soltos a sobreposição conta duas vezes (+2,1 % de volume). Massa e exportação precisam da versão unida.

### 3.6 Simulação da aeronave completa (CFD)

Pedido do Johann (26/12/2026): "quero poder também simular a aeronave completa no melhor CFD". O plano aprovado está em
[wjflow.md](../global/wjflow.md) §9: malha de vórtices e WJFlow no app, OpenFOAM no computador só para conferência. O que a
Aeronave precisa entregar a cada um:

| Destino | Precisa de | Situação |
|---|---|---|
| Malha de vórtices | Por estação: bordo de ataque (x, y, z), corda, torção, perfil; mais área, corda média, envergadura e a deflexão de cada superfície | `planta` e `valoresAsa` (`src/aerofolios/asa.ts`) já dão parte; falta a posição da asa na aeronave (A1) e a deflexão (A5a) |
| WJFlow e OpenFOAM | Um volume fechado, sem faces internas | **Medido:** asa, cauda, fuselagem e carenagens unidas = 1 sólido válido em 8,0 s; com 4 superfícies soltas, STL sem aresta fora de par (§3.5) |
| OpenFOAM | STL com uma região nomeada por parte | **Não medido** |

- **Folgas das superfícies móveis (proposta, a confirmar na A12):** fechadas de fábrica ao exportar para simulação, com a
  móvel unida à asa na deflexão atual; opção de manter a folga. Folga de 0,3 a 0,5 mm exigiria malha muito fina e não cabe
  no notebook dele. **Não medido:** o volume único com as móveis unidas e as folgas fechadas.

### 3.7 Armadilhas do kernel encontradas

- "Válido" não basta: o loft suave (ThruSections) deu volume absurdo ou negativo e passou como válido. Conferir sempre o volume.
- `makeCompound` do replicad apaga as formas de entrada: passar clones.
- **A triangulação fica presa no kernel mesmo com a forma apagada** (≈ 2 MB por asa a cada malha). As partes a limpam com `BRepTools.Clean` depois de extrair a malha; o resto do app ainda não.
- `delete` de `NCollection_Array1` não devolve a memória, e as referências de `Current()`, `Moved()` e `Located()` precisam ser apagadas à mão.
- Unir tudo em **uma** operação (`BRepAlgoAPI_Fuse` com listas): uma parte de cada vez custa de 2 a 3 vezes mais.
- **Volume e massa são integrados entre os nós da superfície** (A3): com um vão só na seção, o número sai errado e a forma está certa (a malha bate). Medido: 13 a 44 % com canto 60 a 100, e 0,47 % na elipse de duas seções. Com nós na seção, no máximo 0,002 %. Pôr nós não muda a forma.
- **Booleana apagada continua na memória** (A12): ≈ 13 MB por união de fuselagem e asa. `mk.Clear()` antes do `delete` solta tudo.
- **Parâmetro muito desigual faz o kernel perder o corte sem acusar** (A3): com canto acima de ~80, a cúbica percorria o topo até 700 vezes mais depressa que o lado. O corte por plano saía vazio, e meia fuselagem saiu com 127 % a mais de volume. A mesma curva com parâmetro mais uniforme (grau 6) corta e une certo em todos os cantos. Superfície nova: provar corte **e** união, não só "válido" e volume.

## 4. Proposta

### 4.1 Estrutura

- **Toolbox → Aeronave** cria o grupo na árvore da Peça e abre o painel dele. Asa e Corpo aerodinâmico sozinhos ficam no menu **▾ do botão Aeronave** (27/12/2026, pedido do Johann: "tire estes botões que estão hoje de fora"); o botão continua sempre Aeronave, e arquivos antigos não mudam.
- **As partes são recursos** ligados ao grupo: fuselagens, asas (inclusive caudas) e carenagens. **Winglets e superfícies ficam dentro da asa a que pertencem** e aparecem na árvore como itens dela.
- **Erro isolado:** superfície, winglet ou carenagem que falha vira aviso com o motivo; a asa fica sem ela e o resto continua.
- **Corpos separados enquanto edita**, com a união feita ao exportar e ao medir a massa (decisão 1 do §8).
- **Assistente (F7/F8 de aerofolios.md):** estava previsto na Montagem, com peças separadas. Passa a ficar dentro da Aeronave, na Peça, e as contas editam as mesmas partes (decisão 2 do §8).

### 4.2 Modelo de dados (contrato da A1)

Fonte: `src/aeronave/tipos.ts`; o bloco abaixo é o resumo. **Ajustes feitos na A1 sobre o código real:**
- **Pose é corpo rígido** (gira em X, depois desloca), aplicada à parte pronta em `src/kernel/pose.ts`, antes de nomear. Winglet e superfícies são calculados no sistema local da asa, sem pose. Giro 90 = a opção "vertical" da Asa; com pose, deixar `vertical` desligado.
- **`espelhar` na Asa (campo novo):** girar 35° uma asa inteira só a inclina de lado. A cauda em V é meia asa com giro 35 repetida do outro lado; serve também para derivas gêmeas. Geometria pronta na A9a (`src/kernel/asa.ts`).
- **Supressão pelo grupo é derivada** (`estaSuprimida`): o `suprimida` de cada parte não muda, e reativar o grupo devolve cada uma como estava.
- A fuselagem (A7a) e a carenagem (A7b) já entraram na união `Feature`.

```ts
/** Posição no sistema da aeronave: X para trás, Y para cima, Z envergadura. Aplicada antes de nomear as faces. */
interface Pose { x: number; y: number; z: number; giro: number } // giro em torno de X: 90 = deriva, 35 = cauda em V

interface FeatureAeronave extends FeatureBase { tipo: "aeronave"; carenagemAutomatica: boolean; unir: "aoExportar" | "sempre"; semCarenagem?: string[] } // junções "asa+fuselagem" com a carenagem excluída

interface FeatureFuselagem extends FeatureBase {
  tipo: "fuselagem"; aeronave: string; pose: Pose; espelhar: boolean; // espelhar = dois booms
  modo: "secoes" | "extrusao" | "revolucao";
  secoes: { id: number; x: number; altura: number; largura: number; centroY: number; canto: number }[]; // canto: 0 = elipse, 100 = quase retangular
  perfil?: PerfilEsboco; comprimento?: number; diametro?: number; // revolução, qualquer perfil
  diametroLivre?: boolean; // ausente = comprimento e diâmetro na proporção do perfil
  esboco?: string; // extrusão
}

// ParamAsa ganha campos opcionais: sem eles, a asa sai igual à de hoje
interface ParamAsa {
  aeronave?: string; papel?: "asa" | "estabilizador" | "deriva" | "v"; pose?: Pose; espelhar?: boolean; // com meia asa: repete do outro lado de Z = 0
  winglet?: { forma: FormaWinglet; altura: number; inclinacao: number; raio: number; enflechamento: number; cordaPonta: number; torcao: number; perfil: number; baixo?: { altura: number; inclinacao: number } };
  superficies?: { id: number; tipo: TipoSuperficie; de: number; ate: number; corda: number; posicao?: number; folga: number; deflexao: number; avanco?: number; descida?: number; ladoOposto: "igual" | "contrario" }[];
}

interface FeatureCarenagem extends FeatureBase { tipo: "carenagem"; aeronave: string; asa: string; fuselagem: string; raio: number; cauda: number; automatica: boolean }
```

- **Nomes de faces** nascem na parte, já posicionada (`asa:extradorso2`, `flap1:nariz`, `carenagem:cima`), sem Mover corpo.
- **Partes guardadas:** o Worker guarda sólido, malha e topologia pela chave "parâmetros + partes de que depende". Mudou a asa: refaz a asa e as carenagens dela. A memória é liberada quando a parte sai do documento.
- **Seções da fuselagem:** cada lado é uma superfície só, lisa do nariz à cauda, calculada em `src/aeronave/`. A carenagem usa a mesma conta para saber onde a asa sai da fuselagem.
  - **Lados** partidos em Z = 0: "esquerda" = +Z, "direita" = −Z. Meia seção é uma cúbica racional: canto 0 = elipse exata, canto 100 = 98,8 % da área do retângulo.
  - **Ao longo de X** as medidas passam por cúbicas monótonas: a seção é exata no X da tabela e nada passa das medidas dela. A tangente é contínua; a curvatura pode mudar em cada seção.
  - **Revolução:** qualquer perfil, nariz na origem; do arqueado gira a espessura, sem a curvatura (`perfilDaRevolucao`; pedido do Johann: "Quero poder escolher qualquer perfil"). **Extrusão:** um contorno só, `comprimento` na perpendicular do esboço: esboço no plano YZ sai para trás; nos outros planos, metade para cada lado.
  - **Faces:** seções = `esquerda`, `direita`, `nariz`, `cauda` (as duas últimas só com a ponta aberta); revolução = `casco`, `cauda`; extrusão = `inicio`, `fim` e o id da entidade do esboço. A cópia de `espelhar` leva `E` no fim.
  - **Limite:** o nariz em ponto (altura e largura 0) sai pontudo, porque o contrato não tem campo de arredondamento. Contorno: somar seções pequenas perto do nariz.

### 4.3 Opções

| Grupo | Opções |
|---|---|
| Ponto de partida | Convencional · cauda em T · cauda em V · dois booms · asa voadora · vazio. Só preenchem as partes; tudo continua editável |
| Fuselagem | Por seções · extrusão · revolução, em qualquer quantidade |
| Cauda | Convencional · T · V · V invertido · cruciforme · H · sobre booms |
| Contorno da cauda e da asa | Retangular (paralelo) · trapezoidal · elíptico · enflechado · delta (atalhos que a Asa já tem) |
| Superfícies | Aileron · flap simples, bipartido, com fenda e Fowler · slot e slat · freio aerodinâmico · profundor · leme · móveis da cauda em V |
| Winglet | Vertical · inclinado · curvo · para baixo · duplo · placa de ponta · ponta enflechada · ponta curvada · penas · anel |
| Carenagem | Automática · tamanho editável · desligada, por junção |

Nomes sempre genéricos, em português; nunca nomes comerciais. **H, dois booms e ponta curvada não foram medidos.**

### 4.4 Painel e fluxo no tablet

1. **Toolbox → Aeronave**, escolher o ponto de partida: a aeronave aparece montada.
2. **Painel da Aeronave:** lista das partes com ícone, olho e aviso; **+ Fuselagem**, **+ Asa**, **+ Cauda**; vistas de cima, de lado e de frente em desenho leve. Alvos de 44 px.
3. **Tocar numa parte**, na lista ou na vista, abre o painel dela. O da asa é o de hoje, com as caixas novas Posição, Winglet e Superfícies.
4. **Mover:** caneta ou mouse arrastam a parte; o dedo gira a vista. Vistas de frente, de lado e de cima movem nos dois eixos da tela; na vista inclinada, as setas de cada eixo. A caixa Posição mostra X, Y e Z na hora, com calculadora e variável.
5. **Durante o arraste** só a malha da parte e do que é dela se move, e a carenagem some. **Ao soltar**, a junção é refeita.
6. **Deflexão** por número; as posições intermediárias conferem interferência e avisam qual parte toca.
7. **✓, ✕ e ↶** como na Asa: cada passo se desfaz dentro do painel; depois do ✓, o comando todo é um passo.

## 5. Critérios de aceite

**Motor (Node, no `pnpm teste`)**
1. Peça antiga com Asa ou Corpo aerodinâmico abre e dá o mesmo sólido.
2. Fuselagem por seções: sólido válido, seção na posição pedida a < 0,05 mm, volume a < 0,2 % da integral.
3. Winglet de −90° a 120°: espessura perpendicular a < 1 % da nominal, volume a < 0,2 % do teórico; raio menor que a meia espessura é recusado com o motivo.
4. Carenagem válida com a asa no centro, a ±25 % e a ±40 % da altura da fuselagem, e em deriva, V, V invertido, cruciforme e T; tangente à asa a < 1°. Fora da altura: recusa que diz isso.
5. Cada superfície: sólidos válidos, folga pedida a ± 0,05 mm fechada, interferência medida em toda a faixa de deflexão.
6. Mudar uma parte não recalcula as outras (contador de partes refeitas), e o resultado é igual ao da reconstrução completa.
7. Falha forçada em cada tipo de parte: as outras continuam.
8. STEP reabre com sólidos válidos; STL da versão unida tem toda aresta em dois triângulos.
9. Filete feito numa face da asa continua no lugar depois de mover a asa.

**Interface (tablet 1280×800, caneta e dedo; computador com mouse)**
10. Do Toolbox à aeronave convencional pronta sem teclado físico.
11. Arrastar com caneta e mouse; o dedo só gira. Coordenada digitada e arrastada dão a mesma posição.
12. Trocar o tipo de cauda e somar uma segunda fuselagem sem perder as outras edições.
13. Desfazer e refazer cada passo. Medir no **tablet real** o arraste e a volta da carenagem, e registrar no PR.

## 6. Fatias

Motores em arquivos novos, sem tocar nos ligados. `src/model.ts`, `src/main.ts` e `src/kernel/regenerar.ts` só em sequência.

| Fatia | Conteúdo | Arquivos | Modelo | Depende de |
|---|---|---|---|---|
| **A1** ✅ | Contrato de tipos, grupo na árvore, pose na Asa, leitura de arquivo antigo | `src/aeronave/tipos.ts`, `src/model.ts`, `src/kernel/asa.ts`, `src/kernel/regenerar.ts` | Opus | decisões do §8 (tomadas) |
| **A2** ✅ | Partes guardadas (sólido, malha e topologia) | `src/kernel/partes.ts`, `src/kernel/regenerar.ts` | Opus | A1 |
| **A3** ✅ | Motor da fuselagem | `src/aeronave/fuselagem.ts`, `src/kernel/fuselagem.ts`, teste | Opus | A1 |
| **A4** ✅ (A4a e A4b) | Motor do winglet | `src/aeronave/winglet.ts`, `src/kernel/winglet.ts`, teste | Opus | A1 |
| **A5a** ✅ | Superfícies simples: aileron, flap, profundor, leme, bipartido, freio | `src/aeronave/superficies.ts`, `src/kernel/superficies.ts`, teste | Opus | A1 |
| **A5b** ✅ | Com fenda, Fowler, slot e slat, com posição calculada (motor e tela) | os da A5a e `src/aeronave/fenda.ts` | Opus | A5a |
| **A6** ✅ | Motor da carenagem | `src/aeronave/carenagem.ts`, `src/kernel/carenagem.ts`, teste | Opus | A3 |
| **A7** (A7a: fuselagem no modelo, no kernel e no painel ✅; carenagem: motor ✅, falta a tela) | Ligação: fuselagem e carenagem na árvore e no painel | `src/model.ts`, `src/main.ts`, `src/kernel/regenerar.ts`, `src/ui/painelFuselagem.ts` | Opus | A2, A3, A6 |
| **A8** | Painel da Aeronave, arraste e coordenadas | `src/ui/painelAeronave.ts`, `src/viewport.ts`, `src/main.ts` | Opus | A7 |
| **A9** | Caudas e pontos de partida | `src/aeronave/modelos.ts`, `src/ui/painelAeronave.ts`, `src/main.ts` | Sonnet | A8 |
| **A10** ✅ | Ligação das superfícies na Asa | `src/ui/painelAsa.ts`, `src/kernel/asa.ts`, `src/kernel/regenerar.ts` | Opus | A5a, A8 (A5b entra depois) |
| **A11** ✅ | Ligação dos winglets na Asa | os mesmos da A10 | Opus | A4, A10 |
| **A12** | União, massa, exportação (com a de simulação, §3.6) e roteiro final | `src/kernel/partes.ts`, `src/kernel/regenerar.ts`, roteiro no tablet | Opus | A9, A11 |

**Como ficou a A1 (26/12/2026):** árvore conferida no tablet simulado (`scripts/roteiro-aeronave.cjs`): partes só dentro do grupo, recolher e abrir, suprimir, reativar, excluir (leva as partes, com confirmação), desfazer e refazer. Ainda não há comando para criar a Aeronave (vem na A8). Limites conhecidos: STEP/STL de asa com pose não testado; as setas ▲▼ podem pôr o grupo depois das partes, e com a barra de retrocesso no meio aparece o aviso de grupo sumido.

**Como ficou a A2 (26/12/2026):** `src/kernel/partes.ts`, ligada só às asas de uma Aeronave; Asa solta e peça antiga seguem o caminho de antes.
- **Chave:** o JSON de todos os campos do recurso, menos nome, supressão, mesclar e grupo, mais os pontos das curvas da asa guiada e a chave das partes de que ela depende. Campo novo entra sozinho. A tolerância refaz só a malha.
- **O que fica guardado:** o sólido em texto BREP, fora da memória do kernel, com malha, topologia, medidas e nomes. Cada reconstrução lê uma cópia; a ida e volta deu a mesma malha, bit a bit, nas formas medidas (2 a 4 ms).
- **Parte intacta** na peça final entra pronta. Se um filete, corte ou união mexeu numa parte, só ela e os corpos comuns são calculados; se nenhuma ficou intacta, a peça inteira.
- **Liberação:** ao sair do documento, ao mudar a chave e quando o kernel reinicia. Suprimida continua guardada. Limite de 64 partes; as que passam são refeitas a cada vez.
- **Falha** não é guardada, e as outras partes continuam.
- **Tempos** (execução única, mesma máquina do §3; tablet não medido):

| Asa, estabilizador e deriva | Antes | Depois |
|---|---|---|
| Nada mudou nas partes | 0,84 s | 0,08 s |
| Incidência da deriva | 0,84 s | 0,15 s |
| Mover o estabilizador | 0,84 s | 0,27 s |
| Incidência da asa | 0,84 s | 0,63 s |
| 12 partes, muda um estabilizador | 3,5 s | 0,61 s |

- **O que sobra** (0,43 s com 12 partes e nada mudado) é nomear e atribuir as faces: `pontoNaFace` é refeito três vezes por face. Guardar esse ponto por parte é o próximo ganho.
- **A7 e A10:** `ctx.partes.obter({ recurso, item?, dados, depende?, calcular })`. Fuselagem: `dados: dadosDoRecurso(f)` com os pontos dos esboços. Carenagem: `depende: [asa, fuselagem]`, e `calcular(forma)` recebe cópias delas, que o motor apaga. Superfície ou winglet que não deva refazer a asa: `item: "flap1"`, com os dados dela fora dos `dados` da asa.
- **A12:** a união pode ser uma parte com `depende` de todas; só é refeita quando alguma muda.

**Adiantado da A7 (26/12/2026):** o painel da fuselagem foi feito primeiro como módulo isolado (`src/ui/painelFuselagem.ts`; `scripts/roteiro-painel-fuselagem.cjs`) e ligado ao app na A7a-2.

**Como ficou a A7a-2 (26/12/2026):** o painel da fuselagem abre por duplo toque na árvore ou na face; ✓/✕ e ↶ funcionam com ele aberto, as vistas acompanham a digitação, a recusa do motor aparece uma vez, no lugar dela, e o − e o + de todos os painéis têm 44 px no tablet e no celular. Provado em `scripts/roteiro-fuselagem.cjs` (tablet 1280×800 e celular 390×844).
- **Escolhas da sessão (não são decisão do Johann):** o esboço da extrusão é escolhido numa lista; o ✓ recusa extrusão sem esboço e revolução sem perfil.

**Como ficou a A5a (26/12/2026):** motor pronto, sem ligação na Asa (A10) nem tela. `cortarAsa(p, asa)` devolve a asa com as aberturas, as móveis fechadas, as recusas com o motivo e os avisos; `defletir` gira a móvel.
- **Eixo real:** tudo nasce no sistema da articulação. Nariz e berço são cones do mesmo eixo e as paredes são perpendiculares a ele: a folga pedida vale em toda a faixa do tipo, não só fechada (a perda a 40° do §3.3 acabou).
- **Faixa com folga garantida:** aileron ±30°, flap ±45°, profundor e leme ±35°, bipartido e freio 0–60°. Deflexão maior (até 60°; freio 90°) faz o nariz crescer. `livre` traz o curso até encostar, calculado nos cortes e a menos de 1° do contato no kernel.
- **Trecho:** `de` e `ate` são a abertura; a móvel recua a folga em cada lado. Em 0 ou na ponta não há parede. Vizinhas encostadas dividem um plano comum, sem lasca de asa entre elas.
- **Recusas:** trecho fora da envergadura, sobreposto (fica a primeira da lista), curto, perfil fino, articulação que sai do perfil numa quebra da asa. A outra superfície e a asa continuam.
- **Escolhas desta fatia (não são do Johann):** chapa do bipartido e do freio com 1,2 mm; atrás dela sobram pelo menos 0,8 mm de asa, então a chapa pode terminar antes da fuga; freio articulado em `posicao` (campo novo, padrão 60 % da corda: só a corda não diz onde ele fica); freio e bipartido em "contrário" = o outro lado fechado. O `movelV` já funciona, igual ao profundor.
- **Medido no Node (os dois lados):** corte com 1 superfície 0,6–0,7 s, com 2, 1,1 s, com 3 na asa enflechada 2,7 s; mudar só a deflexão ≈ 1 ms. Volume asa + móveis + folga = asa inteira a menos de 0,02 %. **No tablet não foi medido.**
- **Limites:** uma superfície é reta; por cima de uma quebra forte de diedro ou enflechamento ela é recusada e pede duas. Asa por curvas e winglet junto não foram testados.

**Como ficou a A5b, motor (27/12/2026):** `src/aeronave/fenda.ts` faz a conta e `cortarAsa`/`defletir` são os mesmos da A5a. A tela está no fim deste bloco. Provado em Node: asa simples, flecha para os dois lados, torção, diedro, ponta arredondada, suave, espelho, vizinhas (`scripts/teste-fenda.ts`) e união da Aeronave (`scripts/teste-uniao-ligacao.ts`, grupos 7 e 8).

| Tipo | Corda | Deflexão | Movimento |
|---|---|---|---|
| Flap com fenda | 15–45 % | 0–40° | Gira e recua; posição calculada |
| Flap Fowler | 15–45 % | 0–40° | Sai para trás e desce; avanço e descida calculados ou digitados |
| Slat | 10–30 % | 0–25° | Sai para a frente e desce; avanço e descida calculados ou digitados |
| Slot | 10–30 % | não tem | Fenda fixa, sem móvel |

- **Folga:** a pedida vale fechada (± 0,05 mm) e nunca diminui no curso; a fresta só abre.
- **União:** a asa cortada une com a fuselagem e as móveis ficam corpos à parte. No convencional de 1.000 mm, a aeronave perde o mesmo volume que a asa sozinha: diferença de 0,2 a 0,3 mm³ com o volume convergido (1e-7), e as seções dos dois têm a mesma perda em toda a envergadura. **Pela massa do app a diferença parece 111 a 135 mm³:** a medida integra com 1e-3 as faces da carenagem aparadas pela fuselagem e erra −0,007 a −0,01 % da aeronave (−458 mm³ lisa, −594 com fenda e slot). Não falta material; o teste compara pelo volume convergido. Começando na raiz, a união sai e cada móvel avisa que invade a fuselagem.
- **Avisos novos:** a móvel, ao sair, passa da raiz ou da ponta (com quanto passa e onde começar ou terminar). **Recusas novas:** perfil fino para a fenda, estação que muda a forma no meio do trecho, slot de ponta a ponta, slot com deflexão, deflexão fora da faixa, avanço ou descida fora do limite (diz o limite), trechos sobrepostos.
- **Medidas aceitas pelo Johann (27/12/2026):** avanço e descida são os da posição **estendida**; o Fowler já está **todo para fora a 10°** e daí só gira; slat **positivo = nariz para baixo**.
- **Correção que alcança a A5a publicada:** flap e aileron simples encostados, com cordas diferentes em asa com flecha, deixavam uma lasca de asa entre eles. Folga pedida de 0,5 mm; pior distância móvel–asa em todo o curso:

| Cordas flap/aileron | Recuo da ponta | Antes: flap · aileron · vão | Depois: flap · aileron · vão |
|---|---|---|---|
| 30/20 % | 220 mm | 0,29 · 0,13 mm · 3.497 mm³ | 0,50 · 0,50 mm · 3.581 mm³ |
| 20/35 % | −120 mm | **0 · 0 mm** · 3.387 mm³ | 0,50 · 0,50 mm · 3.761 mm³ |

  Iguais antes e depois: 25/25 % nos dois recuos, 30/20 % em −120 e 20/35 % em 220.
- **Memória:** 20 cortes seguidos prendiam 32 MB por corte (um aileron) e 52 MB (Fowler e slat); com `Clear` nas booleanas, 0 e 1,8 MB (cresceu uma vez e parou). O winglet ganhou o mesmo `Clear`, sem medição própria.
- **Limites:** asa por curvas não testada; tempo no tablet não medido.
- **Tela (27/12/2026):** o "+" oferece os quatro tipos, cada caixa só com os campos do tipo e a faixa de deflexão dele; o slot não tem deflexão nem outro lado; no Fowler e no slat, "Avanço" e "Descida" (mm) vazios mostram o valor calculado em cinza, o − e o + partem dele e apagar volta a ele; fresta fechada, no meio e estendida; no slat, positivo = nariz para baixo; recusas e avisos com o texto do motor. Testes: `scripts/teste-tela-superficies.ts` e `scripts/roteiro-asa-superficies.cjs` (`SO=fendas`: tablet, celular e computador). Não medido no tablet real.

**Como ficou a A3 (26/12/2026):** só o motor, provado em Node (`scripts/teste-fuselagem.ts`); aparece no app na A7. Sete seções: 35 ms para gerar, na máquina de teste; não medido no tablet. **Malha pesada:** na tolerância do app (0,05 mm), 118 a 158 mil triângulos e 1,3 a 3 s nessa peça de 900 mm; resolvido na A7a (abaixo).
- **A6 chama** `superficieFuselagem(f)` (null na extrusão: ali o encontro com a asa sai do sólido): `ponto(x, t, lado)` e `secaoEm(x)` dão a pele, e `meiaLarguraEm(s, x, y)` diz a que |Z| a asa sai (null = fora da fuselagem). Tudo no sistema local; `aplicarPose` e `desfazerPose` levam para a aeronave e de volta. A cópia de `espelhar` é a mesma pele com Z trocado de sinal depois da pose.
- **A7 chama** `solidoFuselagem(f, esboco?)`, que devolve `solidos` (um, ou dois com `espelhar`), `faces` com nome e rótulo, já na posição, e `avisos`; recusa é `Error` com o motivo. Na extrusão, a árvore acha o esboço e passa junto com o plano. `MODELOS_FUSELAGEM` e `secoesDoModelo(id)` preenchem a tabela: Aeromodelo, Caixote de treino, Planador e Boom.

**Como ficou a A7a (modelo e kernel, 26/12/2026):** a fuselagem é um recurso da árvore (tipo `fuselagem` em `src/model.ts`); o painel veio na A7a-2. Testes: `scripts/teste-fuselagem-arvore.ts`.
- **Sempre corpo separado**, nunca mesclado, e pelas partes guardadas da A2. A chave são os campos da fuselagem mais os pontos, as geometrias e o plano do esboço da extrusão: mudar a asa não a refaz, e vice-versa.
- **Espelhar** = dois corpos na mesma parte, juntados por **cópias** (`juntar`), porque `makeCompound` apaga as formas que recebe.
- **Medida errada fica no documento:** a leitura só neutraliza campo de tipo inválido; quem recusa é o motor, dizendo a seção. As outras partes continuam.
- **Corrigido em `traduzirErro`:** a regra `/fuse/` pegava qualquer erro com a palavra "fuselagem" e o trocava por "Falha na operação booleana".
- **Malha da tela, causa:** numa superfície de grau 2 ou mais nas duas direções, o malhador do kernel refina com triângulos quase equiláteros. Prova: um tubo reto de 900 mm em grau 3 dá 44 mil triângulos por lado; a mesma forma em grau 1 em X, 106. Não vem do canto nem do número de seções, e não melhorou com mais nós, com os eixos trocados nem com limite de ângulo. O desvio real é o pedido, então não há malha errada, só cara.
- **Malha da tela, solução:** tolerância de 1/4500 da maior medida (0,2 mm em 900 mm), nunca menor que a do app (0,05 mm, que vale até 225 mm), só na fuselagem por seções ou revolução. Sólido, volume, massa, STEP, STL e a malha da Asa não mudam. Tempos só da malha, em execução única na máquina de teste (**tablet não medido**):

| Fuselagem de 900 mm | Antes (0,05 mm) | Depois (0,2 mm) | Desvio medido |
|---|---|---|---|
| Tabela do Aeromodelo | 180 mil triângulos, 3,8 s | 43 mil, 0,65 s | 0,200 mm |
| Canto 0 | 167 mil, 2,8 s | 39 mil, 0,4 s | 0,200 mm |
| Canto 60 | 140 mil, 2,5 s | 34 mil, 0,5 s | 0,199 mm |
| Canto 100 | 124 mil, 2,2 s | 31 mil, 0,5 s | 0,197 mm |
| Revolução | 164 mil, 2,7 s | 40 mil, 0,9 s | não medido (volume da malha −0,29 %) |

- **Onde a malha leve não vale:** se um filete, corte ou união mexe na fuselagem, ela deixa de ser parte intacta e volta a 0,05 mm, com o peso antigo. A união da A12 vai cair nisso.
- **"Estimar impressão 3D" manda a malha da tela** ao WJSlicer3D: a fuselagem grande chega lá com até 0,2 mm de desvio. Para imprimir, usar o STL exportado.
- **STEP:** 15 a 66 kB (128 kB com `espelhar`), 0,1 a 0,2 s; reabre válido, na posição e com o mesmo volume (diferença < 1e-9), com pose, espelhada, canto 100 e revolução.
- **STL (0,01 mm):** fechado nos mesmos casos, com até 2 triângulos sem área por corpo, na ponta do nariz. Pesado: 900 mm dão 900 mil triângulos, 45 MB e cerca de 30 s; revolução, 40 MB; espelhada, 90 MB e o dobro do tempo. O teste usa 72 mm; o tamanho real foi medido uma vez, à parte. O tamanho real espelhado, com canto 100 e em revolução teve as arestas contadas com os triângulos sem área dentro, sem repetir a conta sem eles.
- **Caixa envolvente do kernel** (`boundingBox`) leva 0,1 a 1,4 s nessa pele (o pior é canto 100). A reconstrução a chama uma vez mesmo sem nada mudado (`caixa(ctx)` em `src/kernel/regenerar.ts`) e a nomeação, uma por face.

**Como ficou a A6 (26/12/2026):** só o motor, provado em Node (`scripts/teste-carenagem.ts`); aparece no app na A7.
- **Forma:** nasce tangente à asa num plano de envergadura constante, a 1,25 raio do ponto da asa mais longe da fuselagem; faz a curva do raio; entra na pele com 15° (até 45° se preciso) e fecha lá dentro. Nos últimos 35 % da corda o raio dá lugar à cauda.
- **Provado:** asa no centro, a ±25 % e a ±40 %; deriva, V, V invertido, cruciforme e T; canto 100; revolução; quebra de planta dentro da carenagem com torção, incidência e fuga fechada. Tudo válido, um corpo, tangente à asa a 0,00° (limite 1°). A união bate a menos de 2 % da própria carenagem com uma conta por retas, sem booleana.
- **Tempos na máquina de teste** (não medidos no tablet): 0,2 a 0,5 s por asa para gerar e conferir (0,7 s na revolução; eram 12 s antes de acelerar `raioEm`, da A3); 2 a 5 s para unir fuselagem, asa e carenagem, 8 a 9 s no cruciforme.
- **Encolhe onde não cabe, com aviso:** canto vivo, ponta da fuselagem ou meio dela. Com a asa a +40 % e perfil de 150 mm, a aba de cima cai a 10 % do raio de 12 mm, porque o perfil chega a 0,2 mm do topo. A automática (raio de 8 % e cauda de 15 % da corda) diminui o tamanho todo até caber.
- **Asa que termina na ponta da fuselagem (27/12/2026):** nos modelos convencionais a fuselagem acaba na fuga da raiz do estabilizador, e sobra menos de 1 mm atrás dele. Causa das recusas nos aeromodelos do assistente (3 de 5): a folga fixa de 0,5 mm comia esse espaço nos pequenos e não bastava para a aba entrar nos grandes. Agora a folga cresce com a aba e, quando a ponta é o limite, a automática encurta **só a cauda**, com aviso; o raio fica com 8 % da corda (55 % disso com ponta muito fina). Antes ele caía a 20 %, sem aviso. Com menos de 0,3 mm atrás da fuga (convencional de 250 mm) continua recusada. Alongar a fuselagem 0,25 da corda do estabilizador dá o tamanho cheio e tira o aviso (com ponta muito fina, raio e cauda de 75 %).
- **Armadilha nova:** com a asa alta, as duas carenagens se cruzavam no topo, e o kernel devolvia 10,7 % a menos de volume como válido. Por isso cada uma para antes do meio da fuselagem.
- **Volume do kernel depois da união** erra até 0,02 % do total na face recortada da fuselagem (deriva para baixo: +905 mm³), com a forma certa pela malha. Para a massa não pesa; para medir a carenagem por diferença, usar a malha.
- **Recusa com motivo:** perfil fora da altura ou da ponta da fuselagem, raiz que não encosta, asa curta para o raio, raio maior que a curva do perfil.
- **Pendências:** fuselagem por extrusão (não tem pele calculada: o encontro teria de sair do sólido) e asa de transição suave com três ou mais estações; as duas são recusadas. Junção asa com asa (estabilizador no alto da deriva em T) não tem carenagem. Com `espelhar` na asa, a carenagem já sai dos dois lados; tirar o trecho da cópia foi provado na A9a, um corpo por vez.
- **A7 chama** (`src/kernel/carenagem.ts`):
  - `solidoCarenagem(c, asa, f, guiada?)`: `c` = `FeatureCarenagem` (usa `raio`, `cauda` e `automatica`), `asa` = parâmetros da Asa com a pose, `f` = `FeatureFuselagem`, `guiada` = a mesma `AsaGuiada` passada a `solidoAsa`. Devolve `solidos` (um por lado em que a asa sai da fuselagem), `faces` com nome e rótulo já na posição, `trechos`, `raio` e `cauda` usados e `avisos`; recusa é `Error`.
  - `tirarTrecho(solido, faces, trechos)`: a asa pronta sem o que a carenagem substitui, com os nomes das faces que sobram. **Usar antes de unir**: unir por cima da asa inteira dá sólido errado. Enquanto as partes ficam separadas, a carenagem cobre a asa e não é preciso tirar nada. Asa com mais de uma carenagem: juntar os `trechos` de todas.
  - Unir tudo numa operação só: fuselagem como argumento, asas sem o trecho e carenagens como ferramentas.
  - **Nomes:** `cima`, `baixo`, `fuga` (só com fuga aberta), `encosto` (plano comum com a asa) e `dentro`, `dentroCima`, `dentroBaixo`, `dentroFuga` (dentro da fuselagem, somem na união). Sufixos nesta ordem: `E` = lado −Z da asa, `2` = segunda fuselagem, `M` = asa espelhada.

**Como ficou a A7b (26/12/2026):** carenagem na árvore e automática do grupo, só motor (`scripts/teste-carenagem-arvore.ts`, `scripts/teste-juncoes.ts`); a tela é outra etapa.
- **Criar à mão:** `novaFeature("carenagem")` mais `aeronave`, `asa` e `fuselagem` (ids), depois das duas na árvore. `filhosDe` já a traz como dependente das duas. Ícone provisório: o da aeronave.
- **Ler:** o que impede a carenagem vem em `avisos`, não em `erros`; `carenagens[id]` traz o raio e a cauda usados.
- **Automática (escolha da central, não do Johann):** recurso de verdade na árvore, um por par asa + fuselagem que se encostam. `inserirCarenagens(doc)` (`src/aeronave/juncoes.ts`) põe as que faltam e ajusta a barra de retrocesso. Chamar ao criar, mover ou mudar parte, no mesmo passo de desfazer, **nunca ao abrir**.
- **Excluir (mudou em 28/12/2026):** `excluirDaAeronave(doc, ids)` (`src/aeronave/edicao.ts`) tira de verdade e anota a junção em `semCarenagem`, para a automática não criar de novo. Desligar `carenagemAutomatica` não apaga nenhuma. Asa que se afasta: a carenagem fica, com aviso e sem corpo.
- **Teste leve de encosto** (`encosta`): igual ao motor em 29 posições; 6 ms por par em média, 17 ms no pior, no Node; tablet não medido.
- **Não cria** com extrusão, asa suave de três ou mais estações, estabilizador no T e asa guiada por curvas (a forma dela só existe no kernel: criar à mão).
- **Limites:** asa com `espelhar` só ganha a cópia na A9, e até lá a carenagem do outro lado fica sem asa; suprimir a asa solta a carenagem da memória; o volume total soma as sobreposições até a união (A12). Carenagem com asa por curvas testada no kernel: curvas retas dão o volume da asa por tabela (≤ 0,1 %) e a planta elíptica por spline sai válida, encostada na asa e na fuselagem.

**Parte pura da A9 (26/12/2026, `src/aeronave/modelos.ts`, sem tela e sem geometria):** `partesDoModelo(ponto, {envergadura, cordaRaiz, cordaPonta})`, `trocarCauda(partes, tipo)` → `{partes, avisos}` e `volumesDeCauda(partes)`. As partes saem sem `id` nem `aeronave` (quem liga dá).

- **Cauda pelo volume:** Vh = Sh·lh/(S·c) = **0,50** e Vv = Sv·lv/(S·b) = **0,035**, dentro de Vh 0,30–0,60 e Vv 0,02–0,05 das notas *Basic Aircraft Design Rules* (MIT, Unified Engineering 16.01, para aeromodelos; [PDF](https://web.mit.edu/16.unified/www/SPRING/systems/Lab_Notes/desrules.pdf)). Os números foram conferidos só pelo resumo da busca: o PDF não abriu na sessão (rede bloqueada). Os braços vão do 1/4 da corda média da asa ao da cauda; a deriva conta desde a linha central.
- **Cauda em V:** área Sh + Sv, mesmo braço, giro atan(√(Sv/Sh)) (teoria simplificada de Purser e Campbell, [NACA TR 823](https://ntrs.nasa.gov/citations/19930091901); a fórmula não foi conferida no texto do relatório).
- **Escolhas nossas, sem fonte:** braço de 3 cordas médias; alongamento 4 e afilamento 0,7 no estabilizador, 1,5 e 0,6 na deriva (enflechada 30°); perfil 0009 na cauda, 2412 na asa e 23112 (reflexo, 25°, −3° na ponta) na asa voadora; booms a 20 % da envergadura de cada lado; fuselagem de 7 seções na proporção do modelo do §3, nariz uma corda à frente da asa. A estabilidade não é calculada.
- **Troca de cauda:** asa e fuselagens não mudam; a cauda nova é dimensionada pela asa como está. Peça de mesmo papel mantém `id`, nome dado, perfil, ponta, transição e superfícies; a forma (cordas, envergadura, posição) é recalculada. Booms são a fuselagem repetida chamada "Booms": renomeada, a troca não a remove. Fuselagem curta demais para a cauda nova, ou fuga da raiz além da ponta dela: aviso, sem alongar.
- **No kernel:** todas as partes, com H e dois booms, foram geradas na A9a (abaixo).

**Como ficou a A9a (26/12/2026):** geometria de `espelhar` e primeira prova dos modelos prontos no kernel (`scripts/teste-asa-espelhada.ts`); só motor, sem tela.
- **A ligação não muda:** `solidoAsa(p, guiada?)` tem a mesma chamada. Com `espelhar`, `solido` é um conjunto de dois corpos separados; `corposDaAsa(r)` devolve cada um com as faces dele e `copia`. Sem `espelhar`, sai o mesmo BREP de antes. Pela árvore de hoje, a cauda em V já dá dois corpos, com as partes guardadas.
- **Nomes:** os da asa com `M` no fim (`extradorso2M`, `raizM`), como na carenagem; o `E` da asa inteira vem antes do número.
- **Winglet e superfícies (A10, A11):** entram na asa sem pose; depois chamar `naAeronave(p, asa)`, que posiciona e espelha tudo.
- **Recusas:** `espelhar` com asa inteira (já tem os dois lados; a tela deve desligar um ao ligar o outro) e meia asa no plano de simetria (deriva central: a cópia cairia em cima dela).
- **Raiz em Z = 0:** sem giro, as raízes se encostam; com giro, os corpos se cruzam na linha de centro (0,48 % da soma dos volumes no V de fábrica, 33,21°). A massa por soma conta esse pedaço duas vezes.
- **Armadilha para a A12:** a união direta das duas metades sai errada sem erro do kernel: dois corpos a 20°, 40° e 50°, sólido inválido a 60°, volume 0,03 % menor no V invertido de fábrica. **Aparar cada corpo no lado dele de Z = 0 e só então unir** deu um corpo só, com o volume certo, em todos os ângulos medidos (5° a 75°, −20° e −33,21°).
- **`tirarTrecho` na cópia:** certo a 35°, −35° e 60° com um corpo por vez: `trechos.filter((t) => t.espelhado === copia)`. Com os dois corpos e todos os trechos juntos, passa a errar com giro acima de 45° (a 60° sobram 40 150 de 67 177 mm³), porque a faixa do corte alcança o outro lado.
- **Modelos prontos:** todas as partes dos pontos de partida e das caudas saem válidas, volume a menos de 0,2 % da conta, caixa a menos de 0,1 mm do esperado e simétricas em Z. Tempos na máquina de teste: 10 a 20 ms por asa, 0,1 a 0,3 s por fuselagem. **Corrigido em `modelos.ts`:** as asas saíam com `mesclar` ligado e se fundiriam à fuselagem (§8, decisão 1).
- **Fuselagem alongada atrás da cauda** (escolha da central para o V; no convencional, resposta de 27/12/2026; não é frase textual do Johann): a fuselagem é dimensionada pela cauda convencional. Nos pontos de partida **Convencional** (também o do assistente) e **Cauda em V** ela vai até **0,25 corda da raiz** da cauda além da fuga (seções esticadas, mesmo nariz); no modelo médio, 636,07 mm no convencional (antes 612,05) e 654,81 mm no V. A cauda em T continua acabando na fuga. A carenagem automática sai cheia no convencional (no assistente com alongamento 12, a 75 %, pela ponta fina, sem aviso) e a 75 % nos dois lados do V de fábrica (raio 6,9 mm, cauda 12,9 mm; igual a 250 e 2 000 mm de envergadura); cheia no V só com cerca de uma corda inteira de folga. `trocarCauda` continua sem alongar e avisa quantos milímetros a fuga passa da ponta: os 14,1 mm (V e V invertido) só aparecem com a fuselagem curta, que acaba na fuga do estabilizador (612,05 mm), não com a de fábrica.

**Como ficou a A8a (26/12/2026):** painel do grupo pronto e isolado (`src/ui/painelAeronave.ts`), ainda sem botão no app (A8b). Ponto de partida com envergadura e cordas; lista com ícone, abrir, posição, olho e aviso; + Fuselagem, + Asa e troca de cauda; vistas de cima, de lado e de frente em SVG (casco por trecho, sem kernel; extrusão só a linha do comprimento; carenagem sem desenho); posição e giro da parte escolhida; carenagem, união e volumes de cauda.
- **Ligação:** `formAeronave(grupo, o)` + `esquemaAeronave` no `renderizarFormulario`. `OpcoesAeronave`: `partes`, `aviso?`, `abrirParte`, `suprimir`, `criarPartes`, `aplicarModelo` (o app **confirma** se o grupo já tem partes), `trocarPartes` (`partes` = lista nova, sem `id` = nova; o app confirma se houver `removidas`). O painel não apaga nem cria nada sozinho.
- **Campos:** `grupo.carenagemAutomatica`, `grupo.unir` e `parte.pose.*` gravam no documento (a equação é da parte escolhida, `forma.parte.id`); `modelo.*` e `cauda` são só da tela. Com `aoMudar(false)`, basta `preencherVistasAeronave`.
- **Escolhas da sessão** (mudam se o Johann pedir): a segunda fuselagem nasce afastada em Z (20 % da envergadura) e a segunda asa uma corda acima; arrastar a parte na vista não entrou.
- **Provado** no tablet simulado, no celular e no computador com um app de mentira; falta o aparelho de verdade e a ligação.

**Como ficou a A8c (26/12/2026):** arraste na vista 3D (`src/ui/arrasteAeronave.ts`); a ligação ao app está no bloco da tela, abaixo.
- Caneta e mouse (esquerdo) arrastam a parte escolhida; o dedo só navega; toque longo e botão direito seguem como antes. De frente, de lado e de cima, nos dois eixos da tela; na vista inclinada, setas X, Y e Z de 46 px.
- Durante o arraste só a malha muda (o corpo da parte, a cópia no espelho) e as carenagens ligadas somem; X, Y e Z aparecem junto do ponteiro. Ao soltar, um aviso; Esc ou um segundo toque cancela.
- O arraste grava a mesma `pose.x|y|z` do campo digitado, nos eixos da peça (o giro da parte não muda a direção).
- **Escolhas nossas** (mudam se o Johann pedir): encaixe no zero do eixo a até 10 px; passo de 1, 2 ou 5 (mínimo 0,1 mm) equivalente a pelo menos 3 px; Shift solta os dois no computador; menos de meio passo não arredonda o que foi digitado; caneta parada pelo tempo do toque longo abre o menu e não arrasta mais; a vista vale como de frente, lado ou cima a até 2°; eixo preso por equação mostra o motivo e os outros continuam.
- **Provado** no tablet simulado (caneta e dedo) e no computador, com Viewport e kernel próprios do roteiro. **Não medido no tablet real** (critério 13).

**Como ficou o arraste na tela (27/12/2026):** ligado no app (`atualizarArraste` em `src/main.ts`), na parte escolhida no painel.
- Os campos X, Y e Z do painel acompanham o arraste; soltar é um passo só do ↶ (depois do ✓, o comando inteiro continua um Ctrl+Z). Coordenada ligada a variável ou expressão não se arrasta: aparece o motivo e os outros eixos andam. Carenagem e parte suprimida não se arrastam.
- **Escolhas da sessão** (não são do Johann; mudam se ele pedir): só caneta ou mouse arrasta, o dedo gira a vista; só com o painel da Aeronave aberto; encaixe no zero do eixo a até 10 px; passo mínimo de 0,1 mm; Shift solta o passo e o encaixe (os dois); caneta parada pelo tempo do toque longo abre o menu; segundo toque cancela.
- **Provado** em `scripts/roteiro-aeronave-uniao.cjs` (tablet, celular, computador); não medido no tablet real.

**Como ficou o painel da Carenagem (26/12/2026):** pronto e isolado (`src/ui/painelCarenagem.ts`), ainda sem ligação ao app (A8b).
- **Ligação:** `renderizarFormulario(painel, c, esquemaCarenagem(c, {partes, avisos, usado}), ctx)`, redesenhando depois de cada reconstrução: `partes` = `partesDe(c.aeronave, features)`, `avisos` = textos dos avisos da carenagem, `usado` = `carenagens[c.id]`.
- **Campos:** asa (ou cauda), fuselagem, tamanho automático, raio e cauda. Com o automático ligado, raio e cauda não aparecem: o painel mostra os usados.
- **Antes do OK** (sem kernel): asa ou fuselagem faltando ou suprimida, fuselagem por extrusão, asa suave de três ou mais estações (guiada por curvas fica com o kernel) e raio zero. Com um desses, os avisos do motor ficam ocultos, para não repetir o motivo.
- **Provado** no tablet simulado, no celular e no computador com um app de mentira; falta o aparelho de verdade.

**Como ficou a A8b (26/12/2026):** a Aeronave está no app. Botão **Aeronave** na aba Toolbox da Peça abre o painel com o ponto de partida; cria o grupo e as partes. Tocar duas vezes no grupo, numa parte ou numa carenagem (na árvore; parte e carenagem também na face) abre o painel. Parte aberta pela lista volta à aeronave no ✓ ou ✕. Dentro do painel o ↶ desfaz passo a passo; depois do ✓ o comando é um passo; ✕ devolve tudo. A carenagem automática entra no mesmo passo da mudança (nunca ao abrir); **Excluir** nela tira de verdade e ela não volta (desde 28/12/2026; antes só suprimia). Partes novas de `edicao.ts` entram logo depois das do grupo. **Unir as partes** saiu do painel: o motor ainda não fazia nada com `unir` (a opção voltou com a tela da A12). Limite: posição mudada só pela janela de variáveis globais (fora do painel) não cria carenagem nova até a próxima edição de uma parte. Provado em `scripts/roteiro-aeronave-toolbox.cjs` (tablet, celular, computador).

**Como ficou a A4a (26/12/2026):** lâmina única (vertical, inclinado, para baixo e curvo), de −90° a 120°, nos dois lados da asa. Só o motor: nada na tela até a A11.
- **Uso:** `comWinglet(asa, p, w, guiada?)` em `src/kernel/winglet.ts` recebe o `SolidoAsa` antes da pose e devolve outro com as faces trocadas. Falhou: devolve a asa que entrou, com o aviso "A asa ficou sem o winglet: motivo". Falha fatal do kernel continua subindo.
- **Medido** (Node, asa de 2 × 500 mm, 200 → 120): espessura perpendicular a ≤ 0,08 % da nominal; volume a ≤ 0,05 % do teórico pelo kernel e ≤ 0,12 % pela malha (tolerância 0,03 mm), sem aresta solta; 0,05 a 0,25 s com os dois lados. O volume de referência usa o contorno em retas entre os pontos do perfil, o que explica os 0,05 % (a Asa tem a mesma diferença).
- **Costura em vez de fusão:** a lâmina nasce exatamente no contorno da ponta e entra no lugar da face reta, os dois lados numa costura só. Deu o mesmo volume e as mesmas 20 faces do `BRepAlgoAPI_Fuse` com listas, em 0,1 s contra 1,4 s. A fusão fica para a A4b, onde há volume enterrado (duplo, penas e anel).
- **Caminho:** sai da ponta em +z, arco de raio R, depois reta. `altura` é medida ao longo da lâmina a partir do canto vivo: reta = altura − R·tan(|φ|/2). Abaixo de 1° segue reto. **Curvo:** só a curva, R = altura/tan(|φ|/2), ignora `raio`.
- **Forma:** corda, 1/4 da corda, torção e perfil mudam em linha reta pelo comprimento do caminho. `torcao` é absoluta, como nas estações (não soma com a da ponta), em torno de 25 % da corda. Curva: spline cúbica C² em v, passo ≤ 7,5°, tangentes exatas nas pontas.
- **Raio mínimo:** o maior entre a meia espessura e o alcance do perfil para dentro da curva; a mensagem diz o valor. Raio 0 (canto vivo) também é recusado.
- **Outras recusas:** ponta arredondada, altura menor que a curva, perfil que saiu da asa, fuga fechada na asa e aberta no winglet, lâmina que volta e encosta na asa ou na do outro lado (vista de frente, a favor da segurança).
- **Nomes:** `wingletCurvaExtradorso`, `wingletCurvaFuga`, `wingletCurvaIntradorso`, `wingletExtradorso`, `wingletFuga`, `wingletIntradorso`, `wingletPonta`, mais `E` no lado espelhado. Os da asa continuam; `ponta` e `pontaE` somem.
- **Escolhas da central** (não são frase do Johann; mudam se ele pedir): altura a partir do canto vivo; `espessura?` no contrato, só para a placa; penas sempre três, em leque; lâmina de baixo reta com canto vivo; ponta curvada fora, com recusa.

**Como ficou a A4b (26/12/2026):** ponta enflechada, duplo, placa, penas e anel, só no motor. Ponta curvada continua recusada.
- **Medido** (Node, asa de 2 × 500 mm, 200 → 120, dois lados): volume a ≤ 0,11 % do teórico. Ponta enflechada 0,04 a 0,08 s · placa 0,05 s · duplo 1,2 a 2,1 s · penas 2,5 a 3,6 s · anel 2,8 a 3,9 s.
- **Kernel:** a lâmina de cima do duplo e a placa são costuradas na ponta. Lâmina de raiz enterrada vira sólido próprio, e todas entram num `BRepAlgoAPI_Fuse` só. Face partida em pedaços repete o nome.
- **Conferência:** volume = asa + Σ(lâmina − parte enterrada), com a parte enterrada somada por fatias no motor puro (`volumeEnterrado`), sólido válido, um corpo e nenhuma tampa de raiz à mostra.
- **Malha:** nenhuma aresta solta em nenhuma forma. Descontado o erro que a asa sozinha já tem (tolerância 0,03 mm), as formas ficam a ≤ 0,15 % do volume do winglet; as penas, a −0,45 e −0,79 %.
  - **Por que as penas passam:** o malhador do kernel divide menos a face da asa recortada pela união. A 0,01 mm, o extradorso inteiro ganha 57 mil triângulos e o recortado, 25 mil: falta 3,9 µm em média, contra 1,3 µm. Refinar encolhe o erro de todas as faces das penas, mas o do extradorso estaciona perto de −340 mm³ por lado; por isso o desvio relativo às penas subia de −0,68 para −1,57 %.
  - **A geometria está certa:** todo vértice dessa malha está a ≤ 0,08 µm da superfície teórica, o desvio se espalha por toda a envergadura, o corte da asa a 100, 400 e 470 mm tem a mesma área com e sem penas, e o corte das três penas perto da ponta bate com o perfil a 0,001 %.
  - **Limite no teste:** 1 % do volume do winglet, no lugar de 0,2 % da peça toda (que deixaria passar uns 15 % das penas).
- **Também conferido:** pose aplicada depois do winglet, STEP de ida e volta do duplo, e ponta enflechada, duplo, placa, penas e anel na deriva e na asa suave de três estações. Nada falhou.
- **Teste:** `scripts/teste-winglet-formas.ts` leva 22 s. As repetições lentas (outros ângulos, dois lados da arqueada, malha dos dois lados, penas e anel na deriva e na asa suave) ficam **fora do `pnpm teste`**: `pnpm exec tsx scripts/teste-winglet-formas.ts completo`, 69 s.
- **Nomes:** `wingletBaixo…`, `wingletPena1…3…`, `wingletAnel…` (com `Curva`), `wingletPlacaDentro`, `wingletPlacaFora`, `wingletPlacaLado1…10`, mais `E` no lado espelhado. Nas penas a face `ponta` da asa continua.
- **Escolhas da sessão** (não são frase do Johann): a corda da ponta encolhe junto com a raiz (80 % na lâmina de baixo, 28 % em cada pena); `baixo.altura` não vale nas penas; a raiz enterrada segue a linha média da ponta; placa de 2 mm quando `espessura` vem vazia, com margem de 5 % da corda (mínimo 3 mm).

**Para a A11:**
- `usarPerfil` (`src/aerofolios/asa.ts`) apaga de `perfis` o que nenhuma estação usa e apagaria o perfil do winglet.
- O winglet exige a asa com `ponta: "reta"` e entra antes de `posicionar` (hoje `solidoAsa` já posiciona: chamar com a asa sem pose e posicionar depois).
- `CAMPOS_WINGLET` (`src/aeronave/winglet.ts`) diz os campos que cada forma usa, para esconder os outros.

**Como ficou o motor da A10 e da A11 (26/12/2026):** `superficies` e `winglet` da Asa passam a valer (`src/kernel/asaCompleta.ts`, `scripts/teste-asa-completa.ts`); a tela está abaixo. Asa sem os campos sai igual, com a mesma chave.
- **Ordem:** asa sem pose → aberturas → winglet → pose e cópia de `espelhar`. Cada móvel é um corpo separado, mesmo com `mesclar`, com faces `asa:flap1:nariz` (`flap1E` no lado espelhado; na cópia, `M` no fim).
- **Partes:** a móvel fechada fica guardada com a asa, e cada móvel girada é uma parte (`flap1`, `flap1E`, `flap1M`). Mudar a deflexão refaz só ela. Passando da faixa garantida do tipo (aileron ±30°, flap ±45°), o nariz cresce e a asa é refeita.
- **Asa com `espelhar`:** a cópia segue `ladoOposto`, como o outro lado da asa inteira.
- **Avisos, nunca erro:** superfície recusada, deflexão além do curso livre, móvel que encosta no winglet, superfície que entra no trecho da carenagem (diz onde começar ou terminar). `resultado.superficies[asa]` traz o curso livre das que foram cortadas.
- **Superfície até a ponta e winglet não cabem juntos:** a lâmina se apoia no contorno da ponta. Fica a superfície, e o winglet sai com aviso (escolha da sessão).
- **Medido no teste:** volume da asa a menos de 0,03 % da conta sem booleanas; folga pedida a ±5 % com pose, giro, cópia, curvas nos dois lados e deflexão de ±60°; STEP e malha fechada em todos os corpos.
- **Tempos** (Node na nuvem, execução única; tablet não medido): asa inteira com flap e aileron 3,0 a 3,5 s; com winglet também, 3,0 s; mudar uma deflexão 0,2 s; mover a asa 0,9 s, porque a asa cortada fica guardada em texto antes da pose (as 8 últimas); nada mudado 0,1 s.
- **Filete e casca (experiência única):** filete de 0,4 mm na ponta do winglet saiu. Casca de 0,5 mm: com flap, recusada; com winglet, a peça volta igual **sem aviso**. A asa sozinha com fuga de 0,8 mm já fazia isso: é defeito da Casca, não desta fatia.
- **Limites:** a interferência é medida na deflexão pedida, não nas intermediárias; trocar a cauda (`trocarCauda`) refaz `perfis` e não conhece o perfil de um winglet na cauda; não medido no tablet.

**Como ficou a tela da A10 e da A11 (26/12/2026):** caixas **Superfícies móveis** e **Winglet** no painel da Asa (solta ou de uma Aeronave), recolhidas enquanto a asa não tem. `scripts/roteiro-asa-superficies.cjs` (tablet, celular, computador, sólidos, Aeronave) e `scripts/teste-tela-superficies.ts`.
- **Superfícies:** lista com tipo, trecho, lados e aviso; um botão por tipo cria com medidas que o motor aceita; uma caixa por superfície só com os campos do tipo. **Winglet:** nove formas com desenho, só os campos da forma, botão para pôr a ponta reta. Desenho em planta (e de frente) com as superfícies e a ponta, a cada número.
- **Antes do ✓:** a tela usa o próprio motor puro (30 a 300 ms por item, com memória; cada superfície só com as que dividem o trecho) e mostra a recusa ao lado do campo. Na asa guiada por curvas, só a reconstrução confere.
- **Escolhas da sessão** (não são frase do Johann): o campo de deflexão aceita o limite do motor (±60°; freio 90°) e o texto diz a faixa da folga garantida; trocar de forma do winglet aproveita as medidas quando cabem.
- **Junto:** trocar a cauda leva o winglet e o perfil dele; a carenagem tem o mesmo ícone na árvore e no painel; as recusas por campo da Asa (inclusive as dos atalhos) não são mais apagadas pela reconstrução. Não medido no tablet real.

**Em paralelo depois da A1:** A2, A3, A4 e A5a (arquivos diferentes); depois A5b e A6. **Em sequência:** A1 → A2, e A7 → A8 → A9 → A10 → A11 → A12.
A A1 edita os mesmos arquivos ligados que a F5b e a F6 de aerofolios.md: começar com elas publicadas ou combinar a ordem na central.

**Como ficou a A12, motor (26/12/2026):** `src/kernel/uniao-aeronave.ts`, provado em Node (`scripts/teste-uniao-aeronave.ts`); ligado no kernel e na tela (blocos seguintes).
- **Todos os modelos prontos unem** num sólido válido, em 1.000 e 250 mm: convencional, T, V, V invertido, cruciforme, H, sobre booms e dois booms. A asa voadora é uma parte só. Volume a menos de 0,05 % da conta por retas, sem booleana. Fora do teste, 51 variações sorteadas (200 a 3.000 mm; posição, incidência, canto, ponta e carenagem ao acaso): 42 uniram e 9 foram recusadas por falta de contato.
- **Ordem:** tirar de cada asa os trechos das carenagens dela, aparar o par espelhado em Z = 0 e unir tudo numa operação. Se o par passa da linha de centro e aparar perderia material, a união é refeita sem aparar.
- **Conferência:** além de válido e corpo único, a união é comparada com as partes por retas em duas direções (≈ 0,2 s, mais a malha). Pega a união errada que o kernel chama de válida e diz a que parte falta material.
- **Recusa** é `ErroUniao`, com o motivo e `partes` (ids). As partes que entram não são alteradas.
- **Tempos** (máquina de teste, execução única; tablet não medido): 4 a 8 s por aeronave, dos quais 3 a 7 s são a booleana e a validação.
- **STL:** a pele da fuselagem é o que pesa. Proposta adotada no motor: tolerância = maior medida ÷ 20 000, nunca abaixo de 0,01 mm. Convencional de 1.000 mm sem superfícies:

| Tolerância | Triângulos | Arquivo | Tempo |
|---|---|---|---|
| 0,01 mm (a do app) | 936 mil | 46,8 MB | 15,6 s |
| 0,02 mm | 443 mil | 22,1 MB | 6,3 s |
| **0,05 mm (÷ 20 000)** | 166 mil | 8,3 MB | 2,0 s |
| 0,1 mm | 79 mil | 3,9 MB | 0,9 s |

- **Simulação (§3.6):** `stlDeSimulacao` grava texto com uma região por parte; juntas, fecham o volume. Móvel com `unir: true` entra na união. **Com a folga aberta ela não encosta e é recusada.** O caminho que funcionou, medido numa cópia do código: `cortarAsa` com folga 0 (nariz e berço são cones do mesmo eixo, então se tocam em qualquer ângulo). Convencional com flap a 20° e aileron a 10° deu um sólido válido, STL fechado e STEP reaberto. **Falta:** `cortarAsa` aceitar folga 0 só para isso (hoje o mínimo é 0,1 mm). Bipartido, freio e V nessa versão não foram provados com a aeronave inteira, e nenhum arquivo foi aberto num programa de escoamento.
- **Nomes:** `faces` traz a parte e o nome original de cada face. Sem os nomes na entrada (partes guardadas), o registro da árvore reconhece todas pela posição, com os mesmos nomes. Filete na ponta da asa continua no lugar depois de mover a asa.
- **Massa** com uma densidade só para a aeronave toda, maciça; as móveis entram na conta.
- **Ligação:** `partes.obter({ recurso: <grupo>, item: "uniao", dados, depende: [todas], calcular })`. `calcular` recebe as cópias por `forma(id)` e chama `unirAeronave`. A carenagem precisa guardar `trechos` no `extra` dela (hoje só `raio` e `cauda`). Devolver `faces: []`: os nomes das partes já estão no registro. Com a fuselagem primeiro em `dados`, a malha da tela fica leve (`toleranciaDaTela`).
- **Memória:** `tirarTrecho` (A6) ainda prende ≈ 5 a 7 MB por corte (único crescimento que sobrou: ≈ 7 MB por união; sem o `Clear` da booleana seriam ≈ 45) e altera as tolerâncias da asa que recebe; a união lhe passa uma cópia. A correção é nele: `mk.Clear()` e `SetNonDestructive`.

**Como ficou a A12, ligação (26/12/2026):** `src/kernel/ligacao-uniao.ts`, provado em Node (`scripts/teste-uniao-ligacao.ts`); a tela está no bloco seguinte.
- **"aoExportar":** a reconstrução não une; a união sai ao exportar ou medir e é reaproveitada enquanto nada mudar.
- **"sempre":** une depois da última parte do grupo; os recursos seguintes valem no corpo unido; as móveis continuam separadas.
- **Recusa:** aviso no grupo com o motivo e `partes`.
- **STL com a união recusada (27/12/2026):** as partes saem separadas na mesma regra da unida (÷ 20 000, pela maior parte); os outros corpos seguem em 0,01 mm. Convencional de 1.000 mm com a asa 700 mm acima: 48,1 → 8,5 MB, 19,1 → 2,5 s. Parte cortada, filetada ou movida também; se houver outro corpo de volume igual ao movido, os dois ficam em 0,01 mm.
- **Invasão:** superfície móvel que entra em outra parte (não a própria asa) une assim mesmo, com um aviso por superfície (a cópia espelhada junto). Medido: zero nas medidas normais (convencional, T e V); com o flap começando na raiz, invade fuselagem e carenagem. A conta só é feita quando as caixas se cruzam e fica guardada (≈ 7 s a mais nesse caso; tablet não medido).
- **Para a tela:** `cliente.exportarComAvisos(formato)` → `{ arquivo, avisos }` (o `cliente.exportar` antigo não mostra avisos); `cliente.massa()` → o de antes + `{ aeronaveUnida, avisos }`.
- **Escolhas** (não são frase do Johann): outros corpos da Peça saem junto, separados, STL a 0,01 mm (aeronave: maior medida ÷ 20 000); corte ou filete sobre uma parte com "aoExportar" não une, saem os corpos da tela com aviso e a massa conta o material comum duas vezes; mudar a deflexão não refaz a união; o volume da barra de status em "aoExportar" segue sendo a soma das partes.
- **Limites:** peça com Aeronave inserida em outra (`inserirPeca`) ou em Montagem/Desenho segue com corpos separados; `inserirPeca` ignora também "sempre". Se a união derrubar o kernel, a reconstrução volta com as partes separadas e aviso (escrito, não testado).

**Como ficou a tela da A12 (27/12/2026):** `scripts/roteiro-aeronave-uniao.cjs` (tablet 1280×800, celular 390×844, computador).
- **Painel da Aeronave, caixa "União":** "Unir as partes" com **Ao exportar e medir** (padrão) ou **Sempre**, uma linha dizendo o efeito e, se a união foi recusada, o motivo. A escolha é guardada no arquivo.
- **Exportar** e **Propriedades de massa** avisam que a união leva alguns segundos. Se sair sem unir, a exportação abre "Exportado com aviso" e a massa mostra o aviso no alto (e o copia junto); unida, a massa diz que o material comum conta uma vez.
- **Asa guiada por curvas:** o painel da Asa mostra o curso livre das superfícies depois da reconstrução.
- Limites: os do bloco da ligação; tempos não medidos no tablet real.

**Como ficou a proporção da revolução (28/12/2026, pedido do Johann):** comprimento e diâmetro andam juntos (`src/aeronave/proporcao.ts`; `scripts/roteiro-excluir-proporcao.cjs`).
- **Uso:** mudar um dos dois, por número, − e +, calculadora ou variável, leva o outro à proporção do perfil (10 %: 1000 → 800 dá 80; 100 → 80 dá 800). Trocar o perfil mantém o comprimento. A caixa "Manter a proporção do perfil" vem ligada; desligada, os dois são livres (`diametroLivre`).
- **Arquivo antigo** fora da proporção (800 × 64 num perfil de 9 %) abre igual, e o painel diz em quanto está. Só muda quando um dos dois é editado; trocar de configuração não o corrige.
- **Campo com fórmula ou variável** não é mexido pelo outro: a fórmula fica, e o painel diz por que a proporção não fecha.
- **Proporção usada:** a da curva do perfil, no décimo de % quando está a menos de 0,01 ponto dele (10,003 % vale 10 %).

**Como ficou excluir partes (28/12/2026, pedido do Johann):** lixeira em cada linha da lista, toque longo ou botão direito na linha, e Delete com a parte escolhida.
- **Pergunta sempre** e diz o que sai junto (`textoDaExclusao`): as carenagens presas à parte, os recursos feitos nas faces ou arestas dela e o que depende deles. ↶ devolve tudo; ✕ do painel cancela. Excluir pela árvore segue a mesma regra.
- **Carenagem** excluída não volta sozinha; "Recriar as excluídas", na caixa Carenagem, traz de volta.
- **Estrutura para impressão:** esquece a parte e continua; sai junto com a última asa ou fuselagem.
- **Última parte:** a Aeronave fica vazia na árvore, sem erro, com o ponto de partida no painel.
- **Limite:** recurso que aponta para um corpo inteiro (Mover corpo, Combinar) não entra na lista do que sai junto; se perder o corpo, avisa na árvore.

**CG1: massas e centro de gravidade (28/12/2026), só o motor, ainda sem tela.** `src/aeronave/massas.ts`, `src/aeronave/cg.ts`, `scripts/teste-cg.ts`. Unidades: g e mm, no sistema da aeronave (frente = X menor).
- **Lista (`ItemDeMassa`):** `chave`, `origem` (estrutura, casca, componente, tubo, lastro, digitada), `nome`, `lado`, `massa`, `centro`, `aprox` e `motivo`. Sem massa ou sem lugar, o campo é `null` e `motivo` diz por quê.
- **Entradas:** `massasDaEstrutura(resultado, densidade?)`, `massasDosComponentes(doc, aeronave, ativas?)` e, em `juntarMassas`, as cascas (volume, área, centro, material e enchimento), os tubos (dois pontos e g/m, ou densidade com os diâmetros), os lastros e as digitadas.
- **`calcularCg` → `ResultadoCg`:** `massa` e `centro` (`null` se nada entrou), `completo`, `aviso`, `faltantes`, `porOrigem` (para a tabela) e `aprox` (mostrar "≈"). Com falta, massa e centro são só do que entrou.
- **`moverParaCg(itens, chave ou chaves, x, limites?)`:** `deslocamento` em X e o `cg` depois, ou `motivo` da recusa. As duas unidades de um par espelhado andam juntas; o que está montado no item só anda se a chave dele também for passada.
- **`lastroParaCg(itens, ponto, x, maximo?)`:** gramas no ponto e o `cg` depois, ou `motivo` (ponto do lado errado, acima do que cabe).
- **Escolhas da sessão** (não são frase do Johann): a casca de uma parte com Estrutura não entra, mesmo sem gerar; a estrutura não leva enchimento (já é só parede e reforço); componente com massa mas sem centro ou solto da parte conta como falta.
- **Limites:** com enchimento abaixo de 100 %, o centro usado é o do sólido e a parede é área × espessura; cola, fios e pintura só entram digitados. O CG do Assistente e a massa da união continuam contas separadas até a tela (CG3).

### CG e CP: o motor do CP (CG2, 28/12/2026)

`calcularCp` (`src/aeronave/cp.ts`), sem tela. Recebe as asas da aeronave (a primeira é a principal), o CG e a condição (ângulo ou CL).

- **Devolve:** CL, Cm em torno do CG, CP, ponto neutro, margem estática (% da corda média; positiva = estável) e dCm/dCL.
- **Sem CP:** com sustentação quase nula (|CN| < 0,01), ou com o CP a mais de 5 cordas médias do CG, vem `cp: null` e o motivo em `semCp`.
- **Asa sem cauda** funciona. O Assistente continua recusando esse caso.
- **Móveis articuladas** (aileron, flap, profundor, leme, V): −tan δ na inclinação atrás da dobradiça; fuga para baixo é positiva. Lados contrários se anulam no CL e no Cm. Com fenda, chapa e slat ficam fora, com aviso.
- **Winglet:** a lâmina da ponta continua a asa e soma nela; a enterrada (duplo, penas) é superfície à parte. Placa e anel ficam fora, com aviso.
- **Limites:** sem viscosidade, estol nem hélice. O elevon real rende menos que o calculado.
- **Incidência com winglet** (corrigido em 28/12/2026): a lâmina é montada sem incidência e a malha pronta dela gira com a da asa, no mesmo eixo. Antes
  os vórtices da lâmina não giravam (só as normais), com 1,7 % a mais de CL a 4° em pé e até 18 % a 45°. Agora incidência e ataque dão o mesmo CL, Cm e CDi: em pé,
  a 45°, para baixo, com torção e duplo.
- **Torção na ponta da asa com winglet** (mesma data, mesma causa): a fuga torcida anda ao longo da lâmina, e a superfície da malha não guardava isso. Com
  −1° e lâmina a 45°, o ponto neutro caía de 143 para 7 mm. Agora cada ponto da malha desliza até o lugar (`posicionar`) e a emenda fecha sem dobra.
- **Pendência, fuselagem:** Munk e Multhopp (NACA TM 1036) não abriram na rede da sessão, então a fórmula não entrou. Com `temFuselagem`, sai o aviso "a margem real é menor".

### Dobradiças das superfícies móveis

Pedido de 29/12/2026, só escopo: `docs/funcional/dobradicas.md`.

## 7. Riscos

| Risco | O que fazer |
|---|---|
| Tablet bem mais lento que a máquina medida | Medir na A2 e na A8 no aparelho; durante o arraste, nada passa pelo kernel |
| União de 5–8 s | Só quando preciso, por metade e espelho quando houver simetria, com aviso de progresso |
| Memória do kernel com partes guardadas | Limite por documento e liberação explícita; partes guardadas caem quando o kernel reinicia |
| Kernel diz "válido" com forma errada | Conferir volume contra a teoria e cruzamento no motor puro |
| Asa acima ou abaixo da fuselagem | Recusa clara na primeira versão; pilone ou berço ficam para depois |
| Flap junto da raiz encontra a carenagem | O trecho da superfície começa depois da carenagem; a conta é do motor |
| Eixo da articulação em asa afilada não é paralelo à envergadura | Girar a parte móvel como corpo rígido em torno do eixo real; as medições giraram cada seção no próprio plano |
| STL de 64 MB | Escolher a tolerância ao exportar a aeronave |
| Partes da asa para a mesa da impressora, longarinas e encaixes | Fora desta etapa |

## 8. Decisões do Johann (26/12/2026: "Usar as recomendadas")

1. **Partes:** corpos separados enquanto edita, unidos ao exportar e na massa.
2. **Assistente de aeronave:** dentro da Aeronave, na Peça (antes previsto na Montagem).
3. **Ordem de publicação depois da base:** fuselagem, posição e carenagem; depois caudas, superfícies e winglets.
4. **Fuselagem por seções:** tabela de seções com modelos prontos; curvas do esboço depois.
