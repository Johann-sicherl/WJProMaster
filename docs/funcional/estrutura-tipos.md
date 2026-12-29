# Estrutura da Aeronave: semimonocoque impresso e outros tipos — escopo registrado, nada feito

> Pedido do Johann (29/12/2026): "Quero que você analise um projeto que está em STL de um aeromodelo [...] para você ter um noção do que é
> um aeromodelo impresso, estrutura, reforços, etc..., quero implementar isso ao sistema de estrutura semimonocoque, não igual, mas
> semelhante, quero poder escolher outros tipos de esdtrutura também, não faça nenhuma alteração de software, quero só que você arquitete
> o escopo."
>
> A referência é projeto de terceiros: nenhum arquivo, forma ou desenho dela entra no repositório. Aqui ficam só princípios de construção.
> Complementa `estrutura-aeronave.md` (§4.1 tipos, §10 como ficou).

## 1. Pedido aprimorado

Escolher, **por parte da aeronave**, como ela é construída por dentro, com o semimonocoque refeito para impressão: pele fina, nervuras rasas
em X coladas à pele, cavernas só onde há carga, tubo como longarina e reforço local em cada fixação. Tudo editável, com prévia, massa e
tempo estimados, e STL por peça.

## 2. O que a referência ensina (medido em 16 peças: fuselagem, asa, aileron e leme)

| Medida | Valor | Observação |
|---|---|---|
| Modelo no STL | maciço, com fendas finas | não há casca modelada: quem faz a parede é o fatiador |
| Largura da fenda | 0,10 a 0,13 mm | mediana, em 4 peças |
| Pele entre a fenda e o lado de fora | 0,63 a 0,65 mm | mediana na asa e no aileron |
| Profundidade da nervura | 2 a 3 mm; mais funda em pontos de carga | **não atravessa** o perfil: o miolo fica livre |
| Desenho das nervuras | X inclinado, ~20 mm entre linhas, íngreme em relação à mesa | visto na asa; imprime sem suporte |
| Pontos de carga | malha mais fechada, linhas duplas, almas ligando a pele ao duto | asa com a fuselagem, comando e fixações |
| Longarina | furo contínuo de 12,65 mm na asa | por dedução, para tubo |
| Articulação | nariz redondo no berço, furo de 1,8 mm no eixo | por dedução, arame; mesma geometria que já usamos |
| Partes | até ~150 mm de altura, impressas em pé | asa, fuselagem, aileron e leme em trechos |

**Dedução:** com um perímetro e sem preenchimento, cada fenda vira duas paredes coladas à pele, ou seja, uma nervura. Os ajustes de impressão
do autor não vieram com os arquivos.

**Não verificado:** encaixe entre partes, material, massa real e resistência. A maioria dos STL da referência não é estanque; os nossos têm de ser.

**Diferença para o app de hoje:** a casca com nervuras cruzadas atravessa o perfil de lado a lado. A nervura rasa deixa o miolo livre para
bateria, tubo e fios. Se pesa menos é o que a S0 mede, não uma conclusão.

## 3. Tipos a oferecer

| Tipo | O que é | Uso | Estado |
|---|---|---|---|
| **Casca lisa** | só a pele | partes pequenas, winglet, carenagem | novo, simples |
| **Casca com nervuras cruzadas** | nervuras de lado a lado | asa pequena, muito rígida | pronto |
| **Semimonocoque impresso** | pele + nervuras rasas em X + cavernas nas cargas + tubo | fuselagem e asa; **sugestão** | refazer sobre o tipo atual, que só tem a conta |
| **Semimonocoque clássico** | pele + cavernas regulares + reforçadores ao longo | fuselagem comprida, muita carga interna | variação do anterior |
| **Nervuras e longarina** | nervuras no sentido da corda + tubo, com pele | asa de construção tradicional | novo |
| **Treliça para filme** | losangos abertos, sem pele | visual clássico, coberta com filme | só a conta |

**Desenho do reforço da pele** (vale para os tipos com pele; o Johann, 29/12/2026: "É apenas de inspiração, não se limita a isso, acho muito
interessante o estilo de reforço por colmeia HoneyComb, muito usado no meio aeronáutico, podemos usar essa linha de pensamento também"):

| Desenho | Onde rende | Cuidado na impressão |
|---|---|---|
| **X (losangos)** | asa e fuselagem em pé | o da referência; sem suporte |
| **Colmeia rasa** | pele grande e pouco curva: fuselagem, raiz da asa | hexágono regular em pé tem lados a 30° da mesa, fora do limite de balanço: célula **alongada na altura**, com lados a 45° ou mais |
| **Sanduíche de colmeia** (duas peles e miolo) | peças planas impressas deitadas: bandeja, caverna, parede de fogo, nervura, tampa | célula perpendicular às peles, como no uso aeronáutico; a pele de cima é ponte sobre a célula, o que limita o tamanho dela |
| **Colmeia ao longo da peça** | miolo cheio de asa fina, ponta, móvel | paredes verticais, sem balanço; pesa mais, ocupa o miolo e não é o sanduíche clássico |
| **Triângulos (isogrid)** | região com carga em várias direções | mesmo cuidado com lado deitado |

Campos da colmeia: tamanho da célula, espessura da parede, profundidade, alongamento, direção, moldura nas bordas e região (peça toda ou
área marcada). A célula fecha em parede inteira junto a tubo, junta, dobradiça e furo. Tamanhos sugeridos saem da S0, não de memória.
O motor de nervuras recebe o desenho como opção, para caber outro depois sem refazer tudo.

Cada parte escolhe o seu (ex.: fuselagem semimonocoque, asa com nervuras cruzadas, winglet liso). "Aplicar a todas" num toque.

## 4. Como a peça sai para impressão

| Modo | Como é | A favor | Contra |
|---|---|---|---|
| **Paredes prontas** (o de hoje) | o STL já traz pele e nervuras com espessura | igual em qualquer fatiador | arquivo maior; filete tem de casar com a espessura |
| **Maciço com fendas** | corpo cheio com fendas finas | arquivo leve; o perímetro contorna a nervura sem parar | depende dos ajustes: preenchimento 0 %, 1 perímetro; o fatiador pode fechar fenda estreita |

Recomendação: um motor de nervuras só e os dois modos na exportação, com **Paredes prontas** como padrão. No modo de fendas, os ajustes
obrigatórios aparecem na tela e vão junto com a peça ao WJSlicer3D. Entra só depois de fatiado de verdade nos dois fatiadores do Johann.

## 5. Campos editáveis

- **Pele:** número de filetes ou espessura; reforço por região (nariz, barriga, raiz).
- **Reforço da pele:** desenho (X, colmeia rasa, triângulos); distância entre linhas, ângulo, profundidade, espessura, começo e fim; uma ou duas direções; mais fechada perto da raiz.
- **Cavernas:** automáticas nas cargas (motor, asa, trem, cauda, cortes) ou digitadas; largura do anel, espessura, rampa de 45°.
- **Reforçadores ao longo:** quantidade, posição na volta, altura e espessura.
- **Longarina:** tubo (diâmetro, posição na corda, até onde vai), luva em volta, alma ligando à pele de cima e de baixo; segundo tubo opcional.
- **Reforço local:** em servo, horn, dobradiça, motor, junta da asa, trem e tampa: raio, malha mais fechada, parede extra.
- **Passagens:** fios e hastes, por diâmetro e caminho.
- **Perfis prontos:** Leve, Equilibrado, Reforçado e Meu padrão. Mudar um campo vira "personalizado".

## 6. Regras de projeto

1. Nada começa no ar: nervura, caverna e alma respeitam o limite de balanço do §6 de `estrutura-aeronave.md`, já na posição de impressão.
2. A nervura acompanha a pele, inclusive em asa enflechada, torcida e afilada; onde o perfil afina, ela encurta até sumir, sem furar o outro lado.
3. Nervura não invade tubo, junta, dobradiça, componente nem amparo. Onde se encontram, fundem com medida mínima.
4. O desenho continua de uma parte para a outra através do corte, e a luva fica livre.
5. Malha estanque e um corpo só por peça.
6. Projeto antigo abre com o mesmo tipo e a mesma malha.
7. Massa e tempo vêm do fatiamento, não de fórmula. **Resistência não é afirmada** sem carga, material e ensaio.

## 7. Tela

- Painel da Estrutura: cartões com desenho de cada tipo, "Vale para" (parte ou todas) e perfil pronto; o resto em "Mais medidas".
- Vista em corte e pele transparente, com nervuras, cavernas e tubo em cores próprias.
- Tocar numa caverna ou reforço edita só ele; arrastar muda a posição.
- Tabela para comparar tipos na mesma peça: massa, tempo, filamento e avisos.

## 8. Etapas

| Etapa | Entrega |
|---|---|
| S0 | Prova: um trecho de asa e um de fuselagem inventados, nos tipos atuais, no X raso e na colmeia rasa, mais uma bandeja maciça e em sanduíche de colmeia; massa, tempo e balanço no fatiador; decide medidas sugeridas |
| S1 | Motor das nervuras rasas na asa, em X e em colmeia (malha, modo Paredes prontas) |
| S2 | O mesmo na fuselagem, com cavernas nas cargas |
| S3 | Longarina com luva e alma; reforço local automático |
| S4 | Partes: continuidade no corte, luva, superfície móvel e dobradiças |
| S5 | Tela: tipo por parte, perfis prontos, corte e comparação |
| S5b | Sanduíche de colmeia nas peças planas (bandeja, caverna, parede de fogo, tampa) |
| S6 | Modo Maciço com fendas e ajustes no WJSlicer3D |
| S7 | Casca lisa, nervuras e longarina, semimonocoque clássico |
| S8 | Treliça para filme |

Uma conversa por etapa. S1 e S2 podem ir juntas se não tocarem nos mesmos arquivos. A casca atual continua em uso até a S5.

## 9. Critérios de pronto

- Cada campo do §5 muda a malha na medida digitada, conferida no STL relido.
- Casos: asa reta, enflechada, torcida, afilada e com aileron; fuselagem redonda, em caixa e com cauda fina.
- Fatiado sem erro nas duas impressoras do Johann, sem suporte, com massa e tempo registrados.
- Uma peça de cada etapa S1 a S3 **impressa pelo Johann** antes de o tipo virar sugestão no app.
- Tablet: prévia fluida, geração fora da tela principal e com cancelar.

## 10. Escolhas pela opção recomendada (o Johann pode mudar)

1. Tipo por parte, e não um só para a aeronave inteira.
2. Semimonocoque impresso como sugestão, depois da prova S0 e de uma peça impressa.
3. Paredes prontas como modo padrão; fendas como opção.
4. Colmeia rasa na pele e sanduíche nas peças planas entram; o X segue como sugestão até a S0 comparar os dois.
5. Ordem na fila: depois do aileron (E11a), das dobradiças e do winglet, para não atrasar a asa voadora. Só a S0 pode ser adiantada.
