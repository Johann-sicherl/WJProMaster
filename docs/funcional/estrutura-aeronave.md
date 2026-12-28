# Disposição estrutural da Aeronave

> **Especificação aprovada pelo Johann em 26/12/2026** ("Usar as recomendadas", resposta dada à central sobre as 8 opções do §9). **Entregue: E1, a conta pura (§10); E2a, a meia asa em casca (§10.5); E4a, as partes da asa com luva (§10.6); E3a, a fuselagem em casca (§10.7); e E4b, as partes da fuselagem com luva (§10.8)**; nada na tela ainda.
> A aprovação vale para as opções do §9. As regras do §5 marcadas "escolha nossa" ou "a conferir" continuam assim.
> A implementação só começa depois da aeronave completa (A12 de [aeronave.md](aeronave.md) §6).
> Para aeromodelo e drone, impressão 3D primeiro. Nada de aeronave tripulada.
> Base: `main` 6b2f48e e medições no kernel do projeto (§3). Forma da aeronave: [aeronave.md](aeronave.md).

## 1. Pedido do Johann (26/12/2026, textual)

> "Vou lhe dar um desafio, quando eu finalizar uma aeronave, quero fazer pelo software a disposição estrutural dele, ou seja, deixar ele completamente "OCO" e automaticamente o software fazer a disposição das cavernas, das treliças, das nervuras da asa e empenagens, tudodos reforços e dos encaixes. Existem vários tipos estruturais, quero escolher um deles e aplicar ao modelo."

Construção: "Impressão 3D primeiro". Porte: "aeromodelo/drone". Ele não escolheu faixa de envergadura nem de peso: as duas são parâmetros.

## 2. O que a ideia inicial da central virou depois das medições

| Ideia inicial | Situação | Por quê |
|---|---|---|
| Oco pela casca do kernel | **Refutada** | Na asa, com 0,9 mm, devolveu o sólido **cheio** e disse "válido"; em outros casos falhou ou deu volume errado (§3.1) |
| Oco por segunda forma deslocada e subtraída | **Confirmada** | Passou em todas as asas e fuselagens prontas medidas |
| Gerar tudo com sólidos do kernel | **Refutada como caminho principal** | Unir 7 nervuras levou 54 s; 8 reforçadores saíram **inválidos** em 42 s. Por malha, de 0,4 a 1,6 s (§3.2 e §3.3) |
| Três tipos: casca, semimonocoque, treliçada | **Os três são viáveis, por malha** | Asa e fuselagem completas de 1 m em 7 a 14 s por tipo, partes fechadas (§3.5) |
| Treliça é a mais leve | **Refutada nas medidas testadas** | Casca de um filete: 385 g; treliça: 450 g, sem o filme (§3.5) |
| Treliça de triângulos | **Refutada para imprimir em pé** | Até 122 cm² em balanço por parte. **Losangos** a ~42° baixam para 3 a 12 cm² |
| Nervuras a 45° | **Confirmada**, também para cavernas | Nervura reta de asa em pé é um piso no ar; com rampa, o balanço caiu de 31 para 5 cm² |
| Parede em múltiplos do filete | **Confirmada, com condição** | 0,45 mm só imprime certo com o gerador de paredes "largura variável" do WJSlicer3D (§3.6) |
| Pinos no encaixe | **Dispensados na luva** | O contorno do perfil já orienta a peça. Pinos ficam para o encaixe de topo |

## 3. Medições

**Como:** Node 22, kernel do projeto (uma thread) e `manifold-3d` (já é dependência, usado no WJGoldDiamond), numa máquina na nuvem de 4 núcleos, com 2 a 5 medições ao mesmo tempo. Execução única: ordem de grandeza. **Tempo de tablet não foi medido** e não se deduz daqui.
**Modelo:** ponto de partida Convencional de 1 m: asa NACA 2412, corda 200 → 120, meia envergadura 500, fuga 0,8 mm; fuselagem de 812 mm, 120 × 100 mm na maior seção; cauda NACA 0009.
**Scripts:** `scripts/medicoes-estrutura/` (`m1` a `m7`; `gerar.ts` é o protótipo). Rodar com `npx tsx`.

### 3.1 Oco

"Volume" é o do kernel; entre parênteses, a diferença para o volume da malha, que é o segundo caminho. **"Válido" não quer dizer certo.**

| Forma | Parede | Casca do kernel | Segunda forma e subtração |
|---|---|---|---|
| Asa reta | 0,45 | 0,59 s, "válida", volume errado (−27 %) | 0,46 s, certa (−0,1 %) |
| Asa reta | 0,9 | "válida", mas **cheia** | 0,6 s, certa (−0,1 %) |
| Asa afilada | 0,45 | 1,0 s, "válida", volume errado (−21 %) | 0,46 s (+1,8 %) |
| Asa afilada | 0,9 e 1,35 | "válida", mas **cheia** | 0,5 s, certa (até +0,5 %) |
| Asa com torção −3° | 0,9 | "válida", mas **cheia** | 0,6 s, certa |
| Asa de 3 estações, torção e diedro | todas | **falhou** | 0,9 a 1,1 s, certa |
| Asa enflechada 25°, torção | 0,9 | 2,2 s, "válida", mas **cheia** | 0,6 s, certa |
| Casca fechada (sem boca) em asa | 0,9 | **falhou** em todas | — |
| Fuselagem convencional | 0,9 | 0,5 s (−2 %) | 3,0 s, certa |
| Aeromodelo · Planador | 0,9 | **falharam** | 1,8 s · **64,6 s** |
| Caixote | 0,9 | "válida", volume errado (−37 %) | 9,7 s, certa |
| Boom | 0,9 | 0,6 s, certa | 0,8 s, certa |

- **Por que a casca engana:** nos casos de 0,9 e 1,35 a fuga tem 0,8 mm, menos que duas paredes, e o kernel devolveu o sólido original. O comando Casca de hoje usa a mesma chamada: **a mesma armadilha pode existir no WJCAD atual**. Não testado pela tela; vale uma tarefa à parte.
- **Asa interna:** em cada estação, os pontos a pelo menos `t` do contorno (erosão), em conta pura. Não se cruza no nariz fino e acaba sozinha onde a fuga não comporta duas paredes.
- **Fuselagem interna:** tabela de seções a cada ~12 mm, com a parede dividida pelo cosseno da inclinação e o canto resolvido. Só tirar 2t das medidas deu parede de 0,83 a 2,34 mm no Aeromodelo.
- **Uma versão errada do canto também saiu "válida"**, com um sólido só e a parede entre 0,05 e 14 mm. Medir a parede é obrigatório.
- **Cavidade sem booleana:** quando a interna fica inteira dentro, a casca dela entra invertida no sólido. O Planador caiu de 64,6 s para **0,23 s**, com as duas pontas fechadas por uma parede.
- **Parede medida:** sólido, 0,9 pedido → 0,83 a 0,99 na asa. Malha, 0,45 pedido → **0,449 a 0,457** na asa e 0,431 a 0,469 na fuselagem (nos vértices). Os cantos do Caixote chegaram a 1,55 com 0,9 pedido: o protótipo aproxima o canto entre seções.

### 3.2 Nervuras na asa (meia asa, parede e nervura de 0,9)

| Caminho | 7 retas | 14 cruzadas a ±45° | Cruzadas, luva e furo do tubo |
|---|---|---|---|
| A. Sólido: unir as placas à casca | 54,1 s | passou de 90 s | — |
| B. Sólido: tirar as células da asa cheia | passou de ~30 s | passou de 90 s | passou de 90 s |
| C. Sólido: células como **cavidades**, sem a booleana cara | **1,6 s** | **4,0 s** | **4,3 s** |
| D. **Malha** | **0,4 s** | **0,6 s** | **0,8 s** |

- A e D dão o mesmo volume: 158,04 e 157,97 cm³.
- D precisa da malha das formas: 3,3 s vindas do kernel, ou cerca de 0,1 s por **anéis calculados** direto das seções. O volume por anéis fica a 0,05 % (asa) e 0,1 % (fuselagem) do kernel.
- C exige raiz e ponta fechadas por uma parede; o tubo é furado depois, em 0,3 s.
- Miolo vazado (nervura só numa faixa junto da casca): 1,0 s por malha; em sólido passou de 90 s.

### 3.3 Cavernas, reforçadores e treliça na fuselagem

| Caso | Sólido | Malha |
|---|---|---|
| Casca + 9 cavernas | **1,3 s**, válido | 0,3 s |
| Mais 8 reforçadores longitudinais | 42 s, **INVÁLIDO**, 184 arestas abertas | 1,6 s, fechada |
| Treliça de triângulos, 41 janelas | 28 s, válida, 693 MB | 0,6 s |

**As cavernas não precisam de booleana:** a fuselagem interna é uma superfície só, com a parede engrossando em rampa em cada caverna.

### 3.4 Partes e encaixe

- **Corte:** meia asa em 3 partes, fuselagem em 4, de até 232 mm com a luva. Mesas, dos perfis do WJSlicer3D: P1S 256 × 256 × 250 mm; Kobra 3 255 × 255 × 260 mm.
- **Luva:** macho de 1,2 mm de parede (o da prova; **hoje o app usa 0,9 mm**, §10.6) e 12 mm de comprimento, com o contorno da própria peça. Folga pedida 0,20 → medida **0,191 na asa e 0,199 na fuselagem**; interferência 0 mm³.
- **Casca e semimonocoque só.** Na treliça as partes foram cortadas, mas **sem encaixe**.
- **Pedaços soltos aparecem de verdade:** lasca de nervura cortada pela folga; barras quando o corte cai no meio da janela; luva do tubo sem apoio entre nervuras vazadas (resolvida com uma alma no plano do tubo). O gerador precisa contar pedaços.
- **Armadilha:** `Manifold.compose` perdeu as cavidades fechadas e a parte saiu maciça (204 em vez de 70 cm³). Subtrair os restos, não recompor.

### 3.5 Aeronave de 1 m completa, por malha

Todas as partes: STL gravado e relido com **0 arestas abertas** e um pedaço só. Meia asa com tubo Ø8. PLA a 1,26 g/cm³, sem contar as luvas entre partes. Tempo de meia asa + fuselagem, já dividida e conferida.

| Tipo | Parede | Tempo | Meia asa | Fuselagem | 2 meias asas + fuselagem | Triângulos | Balanço por parte |
|---|---|---|---|---|---|---|---|
| Casca com nervuras cruzadas | 0,45 | 8,8 s | 129 g | 127 g | **385 g** | 166 mil | até 4,7 cm² |
| Casca com nervuras cruzadas | 0,9 | 8,3 s | 236 g | 252 g | 724 g | 167 mil | até 5,0 cm² |
| Semimonocoque | 0,45 | 14 s | 157 g | 274 g | 588 g | 175 mil | até 4,9 cm² |
| Semimonocoque | 0,9 | 14,3 s | 249 g | 379 g | 877 g | 176 mil | até 4,8 cm² |
| Treliça de losangos | barras de 3 mm | 7,7 s | 134 g | 182 g | 450 g, sem filme | 134 mil | até 12,4 cm² |

- Balanço: área a mais de 47° da vertical, imprimindo em pé, fora a 1ª camada. É conta sobre a malha; **nada foi impresso**.
- STL de meia asa + fuselagem: 6 a 8 MB. O processo de medição chegou a 684 MB, já com o kernel carregado.
- **Cauda, casca de 0,45:** meio estabilizador 17 g, deriva 15 g; tubo Ø4 coube. O protótipo **recusou** o semimonocoque na cauda, por um limite dele, e não da forma: na E1 ele vale ali (§10.2).
- **Outras fuselagens por malha:** Aeromodelo, Caixote e Planador saíram inteiros na casca e no semimonocoque. Na treliça ficaram com 6 a 18 pedaços soltos; só a do Convencional está resolvida.

### 3.6 Fatiamento no motor do WJSlicer3D (P1S, PLA, 2 paredes, sem suporte)

| Parte | Gerador "clássico" (padrão) | "Largura variável" |
|---|---|---|
| Asa 1, casca 0,45 | 7,2 h e só **75 %** do material | **2,3 h**, 63 g, 101 % |
| Fuselagem 3, casca 0,45 | 2,1 h e só **41 %** do material | **1,8 h**, 38 g, 100 % |
| Asa 1, casca 0,9 | 3,2 h, 90 g, 86 % | não terminou no prazo da medição |
| Fuselagem 2, casca 0,9 | 2,6 h, 86 g, 84 % | não terminou no prazo da medição |
| Fuselagem 3, treliça | 3,6 h, 48 g, 105 % | igual |

**Parede de um filete exige "largura variável".** A Aeronave precisa avisar ou já mandar a parte com esse ajuste.

### 3.7 O que não foi medido

- Tempo e memória no tablet; impressão real, resistência, rigidez e folga boa de cada impressora.
- Asa com ailerons, flaps ou winglet; deriva e cauda em V já posicionadas.
- Encontro da asa com a fuselagem e a carenagem, e o tubo atravessando a fuselagem.
- Aberturas para servo, bateria, motor, tampa e fios.
- Encaixe da treliça e as pontas das partes dela: na asa há nervura começando no ar.
- Fuselagem por extrusão e por revolução; envergaduras diferentes de 1 m.

## 4. Solução

### 4.1 Tipos

| Tipo | O que gera | Para quê |
|---|---|---|
| **Casca com reforço** (padrão) | Parede de 1 ou 2 filetes; nervuras cruzadas a ±45° impressas junto; na fuselagem, só uma faixa junto da casca | O mais leve medido e sem suporte |
| **Semimonocoque** | Casca, cavernas em rampa, reforçadores ao longo, alma no plano do tubo | Fuselagem com carga interna e miolo livre |
| **Treliça para filme** | Fuselagem em losangos com quadro nas pontas; asa com nervuras cruzadas, bordo de ataque com casca e tira na fuga | Aparência clássica, coberta com filme |

O tipo é escolhido para a aeronave inteira e pode ser trocado por parte. Onde não cabe, o app recusa com o motivo e oferece a casca. Laser e espuma ficam para depois.

### 4.2 Motor

1. **Conta pura** (`src/aeronave/estrutura/`): posições, seções internas, regras de proporção, cortes. Sem kernel.
2. **Malha** (Manifold, 0,5 MB, no Worker): anéis → células → casca → tubo → partes → luva.
3. **Conferência obrigatória em cada parte:** parede medida, volume maior que zero e menor que o da forma cheia, número de pedaços, arestas abertas, tamanho na mesa e balanço. Falhou: a parte não sai e o aviso diz qual e por quê.
4. **STEP** fica para depois, só para casca com nervuras e casca com cavernas, pelo caminho de cavidades. Reforçadores e treliça não têm caminho em sólido que preste hoje.

**Consequência para o usuário:** a estrutura é um corpo de malha. Não aceita filete nem corte da aba Features; furos e aberturas são campos dela.

### 4.3 Contrato de tipos

```ts
type TipoEstrutura = "casca" | "semimonocoque" | "trelica";

/** Um por Aeronave, na árvore depois das partes. Não muda a forma: lê as partes e gera corpos próprios. */
interface FeatureEstrutura extends FeatureBase {
  tipo: "estrutura";
  aeronave: string;
  tipoEstrutura: TipoEstrutura;
  impressora: string;            // `id` do perfil do WJSlicer3D; dá mesa e altura
  filete: number;                // largura do filete, mm (0,45)
  paredes: 1 | 2 | 3;            // parede = paredes × filete
  folga: number;                 // encaixe, mm por lado
  massaTotal?: number;           // g; só para o aviso e a longarina
  fatorCarga?: number;           // só para a longarina
  junta?: JuntaEstrutura;        // asa principal com a fuselagem (§10.11); ausente = sem junta
  partes: EstruturaDaParte[];
}

interface EstruturaDaParte {
  parte: string;                 // `id` da asa ou fuselagem
  tipoEstrutura?: TipoEstrutura; // ausente = o da aeronave
  passo?: number;                // mm; ausente = pela regra
  altura?: number;               // faixa da nervura, caverna e reforçador
  itens: ItemEstrutura[];        // só o que foi mexido à mão
  cortes: Marca[];               // vazio = automático
  tubos: { id: number; diametro: number; folga: number; corda: number; ate: number }[]; // % da corda; alcance em % da meia envergadura
  aberturas: { id: number; em: Marca; lado: "cima" | "baixo" | "esquerda" | "direita"; forma: "retangulo" | "circulo"; comprimento: number; largura: number; reforco: number }[];
  amparos?: AjusteAmparo[];  // componentes-aeromodelo.md §5.1; ausente = automático
}

/** Posição ao longo da parte. `fracao` acompanha a forma; `mm` fica no lugar. */
type Marca = { id: number; modo: "fracao" | "mm"; valor: number };
type ItemEstrutura = { id: string; em?: Marca; espessura?: number; suprimido?: boolean };
```

- **Automático não é gravado:** o documento guarda a regra e só as mudanças à mão. O `id` do item sai do tipo e da ordem ("caverna:3"); mudou a quantidade, a mudança órfã vira aviso e não some calada.
- **Acompanha a forma:** mudou a asa, só a estrutura dela refaz. Chave guardada = a da parte + os campos da estrutura, como as partes guardadas da A2.
- **Nunca refaz durante o arraste.** Com a forma mudada, a estrutura antiga some da vista e aparece "Estrutura desatualizada → Atualizar" (decisão 8).
- **Simetria:** calcula meia asa e espelha.

### 4.4 Comando e fluxo no tablet

1. **Toolbox → Estrutura**, com uma Aeronave no documento.
2. **Escolher o tipo:** três cartões com desenho próprio, uma frase e a massa estimada.
3. **Principais:** impressora, paredes (1 ou 2 filetes), envergadura e massa total (a primeira vem da asa), tubo (lista de diâmetros e valor livre). O resto em "Mais opções".
4. **Gerar:** barra de progresso por parte, com Cancelar. A forma externa fica translúcida.
5. **Resultado:** lista das partes com massa, tamanho e aviso; tocar numa parte a isola. Botões **Explodir** e **Corte**.
6. **Editar:** tocar numa caverna, nervura ou corte mostra a posição com calculadora e "Suprimir"; caneta ou mouse arrastam ao longo do eixo; o dedo gira. **+ Abertura** pede a face e as medidas.
7. **✓, ✕ e ↶** como nos outros painéis da Aeronave.
8. **Enviar para o WJSlicer3D:** grava um STL por parte no cofre, já em pé e com nome ("Asa esquerda 2 de 3").

Alvos de 44 px ou mais; painel à esquerda. Aviso fixo: **"Disposição por regras de proporção. Não é cálculo estrutural: ensaie antes de voar."**

## 5. Regras de proporção

**Nenhuma fonte externa foi conferida.** Os sites não abrem na rede desta sessão; li só trechos no resultado da busca, marcados "a conferir". O que saiu das medições ou de conta está dito.

| Regra | Valor inicial | Origem |
|---|---|---|
| Parede | 1 filete (0,45 mm) com nervuras; 2 filetes (0,9) como opção | Larguras 0,42 e 0,45 dos perfis do app; massa do §3.5. Uso de 1 filete: **escolha nossa** |
| Passo das nervuras cruzadas | 80 mm na envergadura | **Escolha nossa**. Perto dos 2½" a 3½" (64 a 89 mm) para nervuras de balsa, trecho de busca do [Model Aviation](https://library.modelaviation.com/article/structural-design-1), a conferir |
| Ângulo na impressão | Até 45° da vertical; rampa com comprimento de 1,4 × a altura | 45°: usual, trecho do [guia da Universidade de Melbourne](https://ms-kb.msd.unimelb.edu.au/next-lab/3d-printing/design-guidelines), a conferir. 1,4: medido (com 45° justos, a pele que afina passa do limite) |
| Posição do tubo | 30 % da corda | **Escolha nossa**, na faixa de 25 a 30 % de um [projeto universitário](https://uwarg-docs.atlassian.net/wiki/x/BgB9oQ), trecho de busca, a conferir |
| Luva do tubo | 0,1 mm de folga e 1 filete de parede | **Escolha nossa**, a ensaiar |
| Passo das cavernas | ~80 mm, afastadas dos cortes | **Escolha nossa** |
| Caverna | 5 mm de altura; na asa, 3 % da corda da ponta | **Escolha nossa** |
| Reforçadores | 8 de 1,2 mm na fuselagem | **Escolha nossa**. Encarecem muito a massa: testar com 4 |
| Losangos | 40 × 36 mm, barra de 3 mm | **Escolha nossa**; ângulo pela regra dos 45° |
| Folga da luva | 0,2 mm por lado | **Escolha nossa**; peça de teste antes. Guias falam em 0,4 a 0,5 mm entre peças, a conferir |
| Comprimento da luva | 12 mm | **Escolha nossa** |
| Parede da luva | 0,9 mm (dois filetes de 0,45) | Decisão de 27/12/2026 (a prova do §3.4 usou 1,2). **Resistência não medida**: ensaiar com a peça impressa |
| Base da luva | 12 mm fundidos na parede da parte de trás, mais a rampa | Decisão de 27/12/2026 |
| Tamanho da parte | 240 mm com a luva | Perfis do app, com 10 mm de margem na P1S |
| Corte longe da raiz, articulação e caverna | Pelo menos luva + 5 mm | **Escolha nossa** |

**Longarina, numa fatia posterior.** Com sustentação elíptica, o momento na raiz de cada meia asa é M = n·W/2 · 4/(3π) · b/2 (o fator 0,424 foi conferido por soma numérica). Tubo: σ = M·32·D / (π·(D⁴ − d⁴)). Conta de exemplo: 1 kg, 1 m e n = 5 dão 5,2 N·m; 306 MPa num tubo 6 × 4, 151 num 8 × 6 e 90 num 10 × 8. O limite do tubo é campo a preencher com o dado do fabricante; o app não inventa. A conta ignora o peso da asa e a torção. **Conferido na E10a (28/12/2026):** os números fecham, mas valem só para a sustentação elíptica. Com a carga proporcional à corda, a mesma aeronave com asa retangular dá 6,1 N·m, 18 % a mais (360, 178 e 106 MPa). O app usa a pior das duas: ver "E10a: conta da longarina", no fim.

## 6. Critérios de aceite

**Motor (Node, no `pnpm teste`)**
1. Parede a ±0,05 mm da pedida, longe das pontas e da fuga, em asa reta, afilada, torcida e enflechada e nos quatro modelos de fuselagem.
2. Asa e fuselagem de 1 m, nos três tipos: STL relido sem aresta aberta e cada parte num pedaço só.
3. Volume por malha a < 0,5 % do caminho C em sólido, na casca com nervuras.
4. Toda parte cabe na mesa escolhida; luva com folga a ±0,03 mm e interferência zero.
5. Balanço de até 1 % da área na casca e no semimonocoque, e 3 % na treliça.
6. Parede de 1 filete no motor do WJSlicer3D: material entre 95 e 105 % do volume.
7. Mudar a asa refaz só a estrutura dela; a mudança à mão continua ou vira aviso.
8. Falha forçada numa parte não derruba as outras. Casca "cheia" e pedaço solto são detectados.

**Interface (tablet 1280×800, toque e caneta; computador)**
9. Da aeronave pronta às partes no cofre sem teclado físico.
10. Mover caverna e corte, abrir vão para servo e bateria, desfazer e refazer.
11. Cancelar no meio não deixa nada na árvore. Aviso estrutural sempre à vista.
12. Medir tempo e memória no **tablet real** e registrar no PR.
13. **Antes de liberar para voo:** peça de teste da luva e uma parte de asa impressas pelo Johann.

## 7. Fatias

Começam depois da Aeronave completa (A12 de [aeronave.md](aeronave.md) §6). Cada uma até ~150 mil tokens. `src/model.ts`, `src/main.ts` e `src/kernel/regenerar.ts` só em sequência.

| Fatia | Conteúdo | Arquivos | Modelo | Depende de |
|---|---|---|---|---|
| **E1** | Contrato e conta pura: seção interna, regras, posições, cortes | `src/aeronave/estrutura/` (tipos, seção, regras), teste | Opus | A12 da Aeronave |
| **E2** | Motor de malha e asa nos três tipos, com tubo | `src/aeronave/estrutura/` (malha, asa), teste | Opus | E1 |
| **E3** | Fuselagem nos três tipos e nos quatro modelos | `src/aeronave/estrutura/fuselagem.ts`, teste | Opus | E1; paralela à E2 depois de fixado o módulo de malha |
| **E4** | Partes, luva, peça de teste, conferência, massa e centro | `src/aeronave/estrutura/partes.ts`, teste | Opus | E2, E3 |
| **E5** | Encontro asa/fuselagem/carenagem, tubo atravessando, meias asas presas com parafuso, cauda, superfícies e winglet. **Medir antes** | `src/aeronave/estrutura/junta.ts`, teste | Opus | E4 |
| **E6** | Ligação na árvore, Worker, partes guardadas, corpo de malha | `src/model.ts`, `src/kernel/regenerar.ts`, `src/kernel/partes.ts` | Opus | E4 |
| **E7** | Painel, tipos, progresso, lista de partes e aviso | `src/ui/painelEstrutura.ts` e `.css`, `src/main.ts`, roteiro | Sonnet | E6 |
| **E8** | STL por parte no cofre, com orientação e ajuste de paredes para o WJSlicer3D | `src/ui/painelEstrutura.ts`, `src/slicer/main.ts` | Sonnet | E7 |
| **E9** | Edição na vista: mover, suprimir, aberturas | `src/viewport.ts`, `src/ui/painelEstrutura.ts`, motor das aberturas | Opus | E7, E5 |
| **E10** | Longarina por peso, fator de carga e envergadura | `src/aeronave/estrutura/longarina.ts`, painel | Opus | E7 |

**Ordem dos tipos (decisão 1):** em E2 e E3, a casca primeiro.
**Primeira entrega útil:** E1 a E4, E6 a E8, só com a casca, na asa sem superfícies móveis e na fuselagem. As partes ainda não se montam entre si: isso é a E5.

## 8. Riscos

| Risco | O que fazer |
|---|---|
| Tomar a disposição automática por cálculo estrutural | Aviso fixo; nada de "aprovado"; longarina só na E10 |
| Tablet bem mais lento e com menos memória | Medir na E6 antes do painel; por parte, meia asa e espelho, cancelável |
| "Válido" e fechado, mas errado | Conferências do §4.2 em toda parte |
| Encontro asa/fuselagem não medido | E5 começa por medição e pode mudar o plano |
| Parede de um filete frágil ou empenada | Ensaio impresso antes de fixar o padrão; 2 filetes à mão |
| Folga varia por impressora e filamento | Peça de teste da luva e folga guardada por impressora |
| Corpo de malha limita edição e STEP | Dizer no painel; aberturas como campos; STEP parcial depois |
| Parte alta e fina solta da mesa | Aviso com altura e apoio, e sugestão de borda |

## 9. Decisões do Johann (26/12/2026: "Usar as recomendadas")

1. **Primeiro tipo:** casca com nervuras cruzadas. Semimonocoque e treliça vêm depois.
2. **Parede de fábrica:** 1 filete (0,45 mm), com 2 filetes como opção.
3. **Corpo de malha, pronto para STL.** STEP depois, só para os casos simples.
4. **Junção das partes:** luva colada, com o tubo de carbono alinhando a asa.
5. **A asa sai da fuselagem para transporte:** duas meias asas no tubo, presas com parafuso. A fixação ainda não foi medida: entra na E5.
6. **Tubos de carbono:** lista de 4, 6, 8, 10 e 12 mm e valor livre.
7. **Peça de teste da luva e uma parte de asa impressas** na P1S e na Kobra 3, antes de fixar folga e parede.
   - **Gerar:** `pnpm exec tsx scripts/gerar-peca-teste-luva.ts /pasta/fora/do/repositorio` → 6 STL (macho e fêmea de 0,1, 0,2 e 0,3 mm por lado, com 1, 2 e 3 entalhes), iguais para a P1S e a Kobra 3. São a seção inteira da asa (~176 × 21,5 mm), com 30 mm (macho, ~15 g) e 18 mm (fêmea, ~4 g) de altura; ~58 g ao todo.
   - **Imprimir:** PLA, o mesmo filamento da asa; bico 0,4, camada 0,2, linha 0,45; como o STL abre (em pé, base na mesa), sem girar, sem suporte e sem mudar a escala; borda de 5 mm se soltar. Sem compensação de XY, e a mesma regra de "pé de elefante" nas duas máquinas.
   - **Medir:** por par e por impressora, se o macho entra os 12 mm até encostar, à mão, sem abrir a fêmea; folga sentida (presa, justa ou solta) e se sobra lugar para a cola; rebarba na base; espessura da luva no paquímetro (pedida 0,9). Anotar a menor folga que entra. Só o encaixe é testado: **resistência não medida**.
8. **Mudou a forma:** a estrutura mostra "desatualizada" e um botão para atualizar; não refaz sozinha.

## 10. Como ficou a E1 (27/12/2026)

Conta pura em `src/aeronave/estrutura/`, sem kernel nem tela. `scripts/teste-estrutura.ts` (~10 s) mede a parede em 3D, do oco até triângulos da pele tirados de `montarAsa` e de `pontoDaSecao`, sem usar as contas da pasta.

### 10.1 API para a E2 e a E3

- `planejarEstrutura(e, partes)` → `{ planos, falhas }`: uma falha não derruba as outras. `planejarParte(geral, parte, forma)` faz uma só e lança `ErroEstrutura` (`oferecerCasca` = a casca pode caber).
- `formaDaAsa(asa, guiada?)`: meia asa em pé, raiz em Z = 0, sem incidência; `forma.naPeca(p)` leva o ponto ao lugar dele, **antes da pose**. `formaDaFuselagem(f)`: ao longo de X.
- **Anéis do oco:** `secaoInterna(secaoDaAsa(forma, z), t)` → `{ ext, int }`, 61 pontos por lado; `anelInterno(forma, x, t)` → 96 pontos (z, y). `null` = maciço ali. `t = paredeAoLongo(plano.parede, cavernas).em(posição)`; os anéis precisam passar por `quebras`.
- `PlanoDaParte`: `parede`, `itens` (nervura, caverna, alma, reforçador, quadro, faixa, janela), `tubos`, `ocos` (trechos ocos do eixo), `cortes`, `partes` (de, até, altura com a luva, mesa e giro) e `avisos`.
- **Espaço entre anéis:** 10 mm bastam na asa. Na fuselagem, **3 mm onde a forma curva ao longo do eixo** (nariz): com 0,45 pedido, o Aeromodelo chegou a 0,513 com 6 mm e a 0,579 com 12 mm. A parede só engrossa; não afina.

### 10.2 O que os testes mostraram

| Medida | Resultado |
|---|---|
| Parede da asa (reta, afilada, torcida −6°, enflechada 45°, 3 estações com diedro, fuga de 3 mm) | 0,45 → 0,444 a 0,482; 0,9 → 0,887 a 0,931 |
| Parede das fuselagens (4 modelos prontos e a do Convencional) | 0,45 → 0,442 a 0,452; 0,9 → 0,891 a 0,902; entre anéis a 3 mm, até 0,494 e 0,928 |
| Partes da aeronave de 1 m, nos 3 tipos, na P1S e na Kobra 3 | Asa em 3, fuselagem em 4, como no §3.4 |
| `naPeca` contra `montarAsa` (incidência, deriva, metade negativa) | Erro < 1e-9 mm |

- **Semimonocoque na cauda, divergência resolvida.** A recusa do protótipo não vinha das cavernas nem do passo: com 60 ou 80 mm ela é a mesma. Vinha da faixa de 2,5 mm dos reforçadores (parede + 2,5 = 2,95 mm), que não deixa miolo na ponta de 6,1 a 6,3 mm. Sem essa faixa, ou com 2 mm, a malha do protótipo sai num pedaço só, com 0,1 a 0,2 cm² em balanço, nos dois passos. **Regra:** aceitar; onde as duas faixas se encontram, a alma é inteira, com aviso.
- **O protótipo afinava a parede em pele inclinada: confirmado.** Ele mede no plano da seção; com o ataque a 45°, a parede cai para 0,71 da pedida. A E1 compensa.
- **O protótipo ignorava a face da fuga: confirmado.** Com fuga de 3 mm, o oco dele quase encosta na face (0,008 mm). A E1 recua. As massas do §3.5 (fuga de 0,8 mm, pouca inclinação) não foram refeitas.
- Mutações, cada uma derrubando o teste: tirar a compensação na asa e na fuselagem, ignorar a fuga, esquecer a luva na altura, trocar o lado da envergadura e renomear as nervuras com o comprimento.

**Fica para as próximas fatias:** critérios 2, 3, 5 e 6 do §6 e a folga da luva (critério 4), que dependem da malha.

### 10.3 Escolhas da sessão (não são frase do Johann; mudam se ele pedir)

1. Altura útil = a da impressora − 10 mm (240 na P1S, 250 na Kobra 3); mesa também − 10 mm no total; a parte pode girar nela, de 5 em 5°.
2. Recusadas por enquanto: asa com superfícies móveis, com winglet ou de transição suave com 3 ou mais estações; fuselagem por extrusão.
3. Ponta arredondada e ponta fina demais saem maciças, com aviso.
4. Nervuras numeradas a partir da raiz (ou do nariz), com números negativos: aumentar a asa não troca o nome das que já existiam.
5. Caverna que não cabe: na fuselagem fica de fora, com aviso; na asa a parte é recusada, com oferta da casca.
6. Semimonocoque aceito na cauda (§10.2).
7. Aberturas só no contrato, com aviso de que ainda não são geradas (E9).

### 10.4 Malha comum à asa e à fuselagem (E2a-1, `src/aeronave/estrutura/malha.ts`)

`const k = await abrirMalha(urlDoWasm?)` (no Node, sem argumento). Tudo em mm, mm² e mm³; `M` = sólido do Manifold.

- **Criar:** `k.deAneis(aneis)` (mesmo número de pontos por anel; tampas, lado de fora e fuga repetida se acertam sozinhos; anel num ponto vale), `k.placa(centro, tamanho, giro?)` (graus em X, depois Y, depois Z), `k.cilindro(de, ate, raio, sobra?)`, `k.unir([...])`, `k.deMalha({ pos, tri })`. O resto é do próprio `M`: `subtract`, `intersect`, `translate`; `Manifold.hull` por `k.wasm`.
- **Limpar:** `k.semRestos(m, volMin = 50)` devolve sempre um objeto novo. Nunca usar `Manifold.compose`: a cavidade some e a parte sai maciça.
- **Conferir:** `conferir(m, { eixo: 0|1|2, sentido?: 1|-1, cheia? })` → `{ abertas, pedacos, volume, cheia, balanco, area, triangulos, min, max }`. Na entrada, `cheia` é o volume da mesma parte sem oco; na saída, diz se o oco sumiu (≥ 99,5 %). `balanco` é área além de 47°, fora a que encosta na mesa; o percentual do §6 é `balanco / area`. Com `abertas > 0`, volume e pedaços não valem.
- **Interferência:** `k.interferencia(a, b)` em mm³; face com face dá 0.
- **STL:** `paraStl(m)`, `lerStl(buf)` (solda, não conserta). Conferir o arquivo que sai: `conferir(lerStl(paraStl(m)), …)`; o `malhaDoStl` do kernel reorienta a malha e esconderia o defeito.
- **Memória:** cada `M` é de quem chamou. `k.escopo((g) => { const a = g(k.placa(…)); return a.subtract(g(…)); })` libera tudo o que passou por `g`, menos o devolvido (sozinho, em lista ou em objeto). Conta encadeada precisa de `g` em cada passo.
- **Erros:** `ErroMalha`, com a frase pronta. Contas são adiadas: o tempo aparece em `conferir`, `paraStl` ou `volume()`.

### 10.5 Como ficou a E2a: meia asa em casca (`src/aeronave/estrutura/asa.ts`)

`malhaDaAsa(k, plano)` → `M`: a meia asa inteira, sem cortes (E4), no sistema local da forma, antes de `naPeca`. `peleDaAsa` e `ocoDaAsa(k, forma, ocos, { em, quebras })` servem à E2b e à luva da E4. Só aceita `tipo` "casca".

| Medida no STL relido (10 asas de 500 mm, com parede de 0,45 ou 0,9) | Resultado |
|---|---|
| Arestas abertas e pedaços | 0 e 1 em todas |
| Parede, por raios a partir da pele de `montarAsa`, longe da fuga | 0,45 → 0,450 a 0,457; 0,9 → 0,895 a 0,907 |
| Volume contra a integração em fatias, sem malha | até 0,03 % |
| Balanço | até 0,02 % da área; 0,23 % com ponta arredondada |
| Tempo no computador (gerar, exportar, reler e conferir) e tamanho | 0,5 a 0,9 s; 31 a 42 mil triângulos |

- Asas do teste: reta, afilada, torcida −6°, enflechada 30° e 45°, 3 estações com diedro e torção, ponta arredondada e ponta fina.
- Mutações, cada uma derrubando o teste: nervura girada para o lado errado, parede 0,08 mm maior, boca da raiz fechada, luva fina demais e anéis só nas estações.
- **Escolhas da sessão:** célula de menos de 1 mm³ (lasca entre nervura, luva e pele) sai cheia; tubo que acaba no meio da asa tem a luva fechada, com o fundo da espessura da parede; com a ponta arredondada, o oco acaba na última estação e a cúpula sai maciça.
- **Não medido:** o volume contra o caminho C em sólido (critério 3, como está escrito) e o tempo no tablet.

### 10.6 Como ficou a E4a: partes da asa com luva (`src/aeronave/estrutura/partes.ts`)

- `partesDaAsa(k, plano, corpo?)` → uma `ParteCortada` por parte do plano: `corpo`, ou `erro` com a frase pronta, sem derrubar as outras. `cortarEmPartes` serve também à fuselagem (eixo X, §10.8).
- `pecasDeTeste(k, plano, folgas?, em?)` → par macho e fêmea para 0,1, 0,2 e 0,3 mm, com 1, 2 e 3 entalhes no extradorso. `massaDaParte(malha, densidade)` → volume, massa e centro.
- **Luva:** sai da parte de trás, fundida na parede por 12 mm mais a rampa, e entra 12 mm na da frente, onde recebe a cola. Contorna o furo e a luva do tubo; a nervura do lugar dela sai.

| Medida no STL relido (8 meias asas de 500 mm na P1S, 2 delas também na Kobra 3) | Resultado |
|---|---|
| Arestas abertas e pedaços | 0 e 1 em todas as partes |
| Folga pedida de 0,2 e de 0,3 | 0,189 a 0,207 e 0,285 a 0,307 |
| Folga na peça de teste, pedida 0,1 / 0,2 / 0,3 | 0,096 a 0,103 / 0,192 a 0,205 / 0,289 a 0,309 |
| Interferência entre as partes montadas | até 0,00000000001 mm³ (limite do teste: 0,000001) |
| Volume fora das luvas contra a asa inteira | igual, a 0,001 % |
| Massa e centro contra a integração em fatias | até 0,1 % e 0,05 mm |
| Peso das duas luvas na meia asa afilada, parede de 0,45 | 95,6 → 110,9 cm³ (+16 %, ~19 g de PLA), com a luva de 0,9 |

- **Armadilha:** a malha guarda os anéis em 32 bits. O que precisa acabar no corte é aparado com `trimByPlane` no mesmo plano do corpo; acabar por um anel deixa a peça até 0,00001 mm além dele.
- Mutações, cada uma derrubando o teste: folga 0,05 mm maior, luva que não contorna a luva do tubo, parte sem um trecho de 0,5 mm e luva sem a apara no plano do corte.
- **Não medido:** encaixe impresso (critério 13), tempo no tablet.


### 10.7 Como ficou a E3a: fuselagem em casca (27/12/2026, `src/aeronave/estrutura/fuselagem.ts`)

- **API:** `malhaDaFuselagem(k, plano)` → a fuselagem inteira, ainda sem cortes. Para a luva da E4: `peleDaFuselagem(k, forma)` e `ocoDaFuselagem(k, forma, trechos, t(x), quebras)`.
- **O que gera:** as **nervuras** a ±45°, só na faixa junto da casca (é o que o plano da casca traz, §4.1), e as **cavernas** em rampa, sem booleana. Caverna hoje só existe no plano do semimonocoque; o teste a usa sem os reforçadores. Semimonocoque completo e treliça são recusados, com oferta da casca: ficam para a E3b.
- **Anéis:** até 10 mm, dividindo ao meio enquanto a reta fugir mais de 0,01 mm da curva. Substitui o passo fixo de 3 mm do §10.1.
- **Contorno novo, `contornoDaFuselagem` (`secao.ts`):** os raios de ângulo igual de `anelInterno` cortavam as quinas do Caixote, com erro de −0,30 a +0,77 mm na parede. O novo passa pela quina exata e junta pontos onde a forma vira. `anelInterno` segue valendo para saber se o oco cabe.

| STL relido, 5 fuselagens | Nervuras, parede de 0,45 | Cavernas, parede de 0,9 |
|---|---|---|
| Tempo, no Node | 0,7 a 1,8 s | 0,15 a 0,5 s |
| Triângulos | 41 a 99 mil | 29 a 66 mil |
| Arestas abertas / pedaços | 0 / 1 | 0 / 1 |
| Parede contra a pedida, a mais de 2 mm das pontas do oco | −0,015 a +0,050 mm | −0,036 a +0,023 mm |
| Balanço | até 0,30 % | até 0,34 % |
| Volume contra a conta independente | até 0,06 % | até 0,19 % |

- **Volume independente:** área × parede menos o que as quinas repetem, mais a faixa medida em cada placa. Não passa pelas seções do motor. O balanço é o da fuselagem inteira, do nariz para a cauda; por parte, é da E4.
- **Mutações que o teste derruba:** quina sem pontos, parede sem compensar a inclinação, nervura virada, faixa 10 % menor, cavernas sem as quebras (só pelo número de triângulos: a malha se corrige com anéis demais) e memória não liberada.
- **Não medido:** tempo no tablet, fatiamento e impressão.

### 10.8 Como ficou a E4b: partes da fuselagem com luva (27/12/2026, `src/aeronave/estrutura/partes.ts`)

- **API:** `partesDaFuselagem(k, plano, corpo?)` → uma `ParteCortada` por parte do plano, ao longo de X, como em `partesDaAsa`. `corpo` = `malhaDaFuselagem` já feita, que continua de quem chamou.
- **Luva reta:** a asa desliza pela envergadura e a fuselagem, no eixo. Uma luva que seguisse a pele travaria onde a fuselagem engorda para trás (Aeromodelo, corte a 225 mm: a pele abre ~1,1 mm em 12 mm). Ali o túnel é reto (`contornoDoTunel`), a parede da parte da frente engrossa em volta dele (calço) e a folga fica igual. Onde a fuselagem afina, a luva segue a pele.
- **Nervuras:** saem do lugar da luva e voltam em rampa a partir da parede.

| STL relido, 8 casos (os 4 modelos prontos e a Convencional na P1S e na Kobra 3; um com cortes à mão) | Resultado |
|---|---|
| Arestas abertas e pedaços | 0 e 1 em todas as partes |
| Folga pedida de 0,2 e de 0,3 | 0,194 a 0,207 e 0,297 a 0,303 (na Convencional: 0,199 a 0,203 e 0,297 a 0,303) |
| Começo no ar criado pelo corte | nenhum: 0 nas partes dos 8 casos |
| Entra reto em X (12 posições até soltar) | até 5e-8 mm³ em comum |
| Massa e centro contra a integração em fatias | até 0,03 % e 0,02 mm |
| Balanço por parte | até 0,99 % da área; exceção: 4,0 % na parte 1 do corte à mão a 60 mm, que a fuselagem inteira já tinha |

- **Começo no ar** (contador do teste): mínimo da malha, fora da mesa, **sem material logo abaixo**; o fundo de um vão não conta. A soma das normais não servia: no fundo inclinado o sinal mudava com a triangulação. O teste prova o contador com uma ponta solta e um vão, retos e inclinados.
- **Escolhas da sessão:** `REGRAS.luva` é o lugar único de comprimento, base, espessura e inclinação, para a asa e a fuselagem; corte onde a pele inclina mais de 19° é recusado, com a frase pronta.
- **Não medido:** impressão, tempo no tablet, fuselagem por revolução cortada, plano com cavernas cortado e a asa deslizando na montagem (medida avulsa, com só 5 direções testadas, inconclusiva: até ~0,07 mm³ na torcida e na enflechada e ~0,4 mm³ em 3 estações com diedro).

### 10.9 Desenho da E6 (27/12/2026; **entregue; como ficou: "Pronto na E6b-2", no fim**)

Saiu da leitura do código; nenhuma linha foi escrita nem testada.

- **Dois passos, pela decisão 8** ("não refaz sozinha"): `regenerar` só confere a chave e mostra o que está guardado; o cálculo é um pedido à parte, assíncrono (`gerarEstrutura(id, { aoProgredir, cancelado })`), que refaz só as partes de chave mudada e depois reconstrói. Assim cabem progresso e Cancelar da E7, e o arraste não paga nada. Sem recurso `estrutura`, o manifold nem é carregado.
- **Arquivo novo** `src/kernel/estrutura.ts`: guarda por `estrutura#parte` a malha local de cada parte cortada, avisos e falhas. A última fica guardada: desfazer a mudança a traz de volta. Liberar quando o recurso ou a parte sai do documento, como em `PartesDaReconstrucao.terminar`.
- **Chave:** `dadosDoRecurso` da parte sem `pose` e `espelhar`, os pontos das curvas da asa guiada, os campos gerais da estrutura e a linha da parte. Mover a parte não refaz a malha: só muda o lugar dela.
- **Lugar na peça:** asa por `forma.naPeca`; `inteira` = também o espelho em Z local **antes** da pose; depois a pose (matriz em `src/kernel/pose.ts`); `espelhar` = cópia em −Z **depois** da pose. Espelhou: inverter a ordem dos triângulos.
- **No `Ctx`, lista própria, fora de `ctx.malhas`:** Dividir e Combinar recusam peça com corpo de malha, e a massa somaria a estrutura ao sólido cheio. Entra só no fim, em `juntarMalhas` e `corpos` (`malha: { id: <estrutura>, copia: n }`). O retorno sem sólido (`!peca`) também precisa dela.
- **Resultado novo** `estruturas[id]`: estado (não gerada, desatualizada, pronta) e, por parte, motivo, `oferecerCasca`, avisos e as peças com número, lado, erro, volume, massa, centro e tamanho. Massa separada da massa da peça.
- **Tipo não pronto:** recusar antes da malha, com o motivo e `oferecerCasca`. `planejarParte` aceita semimonocoque e treliça; só `malhaDaAsa` e `malhaDaFuselagem` os recusam, a da asa sem oferecer a casca.
- **Falha isolada:** o cálculo roda fora de `regenerarBruto`. Um erro do manifold lá dentro passaria por `ehFatal` e reiniciaria o OpenCascade, culpando o recurso. Depois de pane, recarregar o manifold (`carregarManifold` guarda a instância).
- **`unir: "sempre"`:** `porGrupo` tem de pular a estrutura; senão a união passa para depois dela.
- **Grupo:** com o campo `aeronave`, a estrutura já entra em `partesDe` e segue a supressão do grupo. Mas `src/aeronave/painel.ts` (`deAsaOuFuselagem`), `opcoesAeronave` em `main.ts` e `retrato` em `edicao.ts` a tomariam por asa ou fuselagem, e `posicao` em `edicao.ts` poria partes novas depois dela. A árvore também usa `partesDe`: tirar a estrutura dali a esconderia.
- **`tsc`:** `ICONE_FEATURE` (`src/ui/iconeRecurso.ts`) e `ROTULO_TIPO` (`src/model.ts`) exigem o tipo novo.
- **Decisões de 27/12 conferidas no código:** semimonocoque na cauda com alma inteira e aviso já está no plano (a malha dele não existe); margem de 10 mm no total na altura e na mesa, e pontas maciças com aviso, sim; asa com superfícies móveis ou winglet recusada com o motivo, sim.
- **A decidir na E6:** material da massa (o contrato não tem campo; o §3.5 usou PLA a 1,26 g/cm³) e a carenagem, que não entra na estrutura até a E5.

**Pronto na E6a (passo 1, 27/12/2026):** o recurso no documento (`src/model.ts`; `estruturaNeutra` e `lerEstrutura` em `regras.ts`), painel e edição da Aeronave sem tomar a estrutura por parte, e `descarregarManifold` em `src/joia/uniao.ts`. Sem teste próprio ainda. **Falta o motor `src/kernel/estrutura.ts` e o teste**, decididos assim (nada escrito):

- **Guardar malha solta** (`Malha`, em JS) e não objeto do manifold: sobrevive à recarga e nada fica preso no wasm. Uma entrada por `estrutura#parte`, com a chave, a malha local, `naPeca`, avisos e motivo.
- **Chave:** `dadosDoRecurso` sem `pose`, `espelhar` e `inteira` + pontos das curvas + tipo valendo para a parte, `impressora`, `filete`, `paredes`, `folga` + a linha da parte (sem linha = `estruturaDaPartePadrao`). `massaTotal` e `fatorCarga` ficam fora.
- **Ordem por parte:** ler a forma (asa com móveis ou winglet para aqui, sem oferecer a casca) → recusar semimonocoque e treliça com `oferecerCasca` → `planejarParte` → malha → cortar → medir. Entre as etapas, `setTimeout` para o worker ouvir o Cancelar; dentro do corte não dá para parar. Pedido novo cancela o anterior; o que terminou antes do cancelamento fica.
- **Pane:** `WebAssembly.RuntimeError` ou exceção numérica → `descarregarManifold` e seguir com a próxima parte. `cortarEmPartes` engole o erro de cada peça em `erro`: havendo algum, descarregar também. Parte com falha é sempre tentada de novo ao gerar.
- **Lugar:** pose `x + px`, `c·y + s·z + py`, `−s·y + c·z + pz`; inverter os triângulos quando o determinante do mapa for negativo (`naPeca` com `lado` −1 também espelha). `inteira` e `espelhar` juntos: o kernel já recusa a asa.
- **Estado por parte:** a que está em dia continua na vista; some só a de chave mudada. Suprimida não aparece, mas fica guardada; libera-se só o que saiu do documento.
- **Linha para a central em `src/main.ts` (`opcoesAeronave`):** `const partes = () => partesDe(grupo, doc.features).filter((f) => f.tipo !== "estrutura") as ParteDoGrupo[];`

**Passo 2 da E6a (27/12/2026): `src/kernel/estrutura.ts` escrito e testado (medições no fim); falta ligar na E6b.** Pontos de ligação para a E6b:

- Uma `EstruturasGuardadas(urlDoManifoldWasm)` por worker. No fim de `regenerarBruto`, `conferir(features, ctx.prontas)` devolve `{ estruturas, corpos }`: `estruturas` vai para o resultado novo; `corpos` (`MalhaStl` com `idCorpo` e `copia`) entra em `juntarMalhas` e nos corpos, nunca em `ctx.malhas`. `avisosDaEstrutura(r)` dá os textos do recurso na árvore.
- Pedido à parte no worker: `await gerar(id, { aoProgredir, cancelado })` → `{ cancelado, refeitas }`; depois, reconstruir. Só lança sem manifold ou sem a estrutura (inexistente ou suprimida). Trocou de documento: `esvaziar()`.
- `case "estrutura"` em `regenerarFeature` não faz nada; `porGrupo` (`unir: "sempre"`) pula a estrutura.
- **Mudou em relação ao desenho:** o kernel recebe a árvore já cortada no retrocesso e não o distingue de apagar; o que saiu do documento fica guardado até `LIMITE_FORA` (2 milhões de triângulos), para voltar sem recalcular. Qualquer erro que não seja `ErroEstrutura` ou `ErroMalha` conta como pane e recarrega o manifold.
- **Testado:** `teste-estrutura-recurso.ts` (guarda, estados, recusas, Cancelar, pane, leitura) e `teste-estrutura-lugar.ts` (13 casos contra o sólido do kernel em 26 direções: pior desvio 0,011 mm, tolerância 0,1 fixada antes; normais, centro de massa e lado). Sete mutações do motor, todas acusadas.
- **Medido no caso de fábrica de 1 m** (convencional com cauda, em Node): 4 partes, 13 corpos, 179 mil triângulos guardados (244 mil na vista, com as cópias), 864,5 g com luvas; 3,4 s para gerar, 0,12 s na primeira conferência e 0,3 ms nas seguintes; processo em 233 MB (106 antes de gerar). Falta medir no tablet.
- **`LIMITE_FORA` fica em 2 milhões:** a guarda gasta 18 bytes por triângulo; cheia até o limite (11 aeronaves de 1 m) são 36 MB, soltos ao trocar de documento.
- **Sem limite, por ora:** o que continua no documento. A malha da vista (84 bytes por triângulo e cópia) da parte suprimida ou desatualizada também fica: cerca de 20 MB no caso de 1 m.

**Plano da ligação (E6b, 27/12/2026): saiu da leitura do código; nada escrito nem testado.** A primeira conversa da E6b parou no teto de tokens antes do código. Trechos que bastam: `regenerar.ts` 134–175, 225–270, 2345–2660 e 3725–3790; `worker.ts` e `cliente.ts`; `main.ts` 309–353, 459–530, 1717–1720, 2190–2215, 2366–2410 e 5652–5710.

- **`regenerar.ts`:** a guarda entra por opção (`OpcoesRegenerar.estruturas?: EstruturasGuardadas`), sem global. Só o pedido `regenerar` do Worker a passa: `componente` usa o mesmo Worker (edição em contexto) e, se chamasse `conferir`, trocaria a lista que o `gerar` usa. `conferir` roda depois do laço dos recursos, dentro de um `try`: o erro vai para o recurso Estrutura e nunca vira `KernelQuebrado`. `juntarMalhas` recebe `[...ctx.malhas, ...corpos]`, e `corposDaMalha` passa a receber a lista em vez do `ctx`, nos dois retornos (com e sem sólido). `ultimasMalhas` continua só com `ctx.malhas`, para a massa não mudar. Na vista planificada, sem corpos da estrutura. `porGrupo` pula a estrutura.
- **`juntarMalhas` copia:** a malha guardada em `vista` não vai na transferência do `postMessage`. Manter assim.
- **`estrutura.ts`:** `resultado` anota as chaves que mostrou; no fim de `conferir`, apagar `vista` de todas as outras (suprimida, desatualizada, fora do documento). Isso substitui o `delete g.vista` de `liberarFora`.
- **`worker.ts` (a §10.9 não o cita, mas é preciso):** `import manifoldUrl from "manifold-3d/manifold.wasm?url"`, como em `src/joia/worker.ts`; pedidos `gerarEstrutura` (resposta normal, mais a mensagem de progresso) e `esquecerEstruturas`; `cancelarEstrutura` grava o `seq` cancelado antes do `await inicializado`, para valer mesmo que chegue antes do pedido. `gerarEstrutura` com `try` próprio: falha dele não recarrega o OpenCascade.
- **`cliente.ts` (idem):** `gerarEstrutura(id, { aoProgredir, sinal?: AbortSignal })`; uma função `cancelado` não atravessa o Worker. O cancelamento vai direto, fora da fila. **Armadilha:** o cliente devolve do cache a reconstrução de mesmo estado, então reconstruir depois de gerar não mostraria nada: pôr em `chaveDoEstado` um contador que sobe ao fim de todo `gerarEstrutura`, também no cancelado e no que falhou.
- **`main.ts`:** `regenerar` espera um `setTimeout`; antes de gerar, mandar a reconstrução pendente, senão o kernel calcula com a lista antiga. Depois de gerar, reconstruir. `esquecerEstruturas` em `abrirDocumento` e `fecharDocumento`. A lista de partes em `opcoesAeronave` ainda é o lugar certo (linha 1718); também a conferência "Aeronave sem partes" (linha 1962). Chamada para o roteiro no gancho `__cad`, só em desenvolvimento, até a E7.
- **Corpo da estrutura na árvore:** aparece na pasta "Corpos sólidos" e é aceito nos campos de corpo, mas Mover, Combinar e Excluir corpo não o acham em `ctx.malhas`. Recusar no campo com o motivo e, no menu do corpo, deixar só exibição e Aparência.
- **`esquemas.ts` linha 246:** o caso `estrutura` cai no título "Carenagem"; duplo toque na árvore abriria esse painel vazio. Dar título próprio.
- **A ver no navegador:** a casca coincide com a face de fora do sólido da asa; pode cintilar com as duas à mostra.
- **Reabrir o arquivo:** a malha não é salva; a estrutura volta como "não gerada", com aviso.

**Pronto na E6b-1 (27/12/2026): kernel, Worker e cliente ligados.** Os itens do plano acima para `regenerar.ts`, `estrutura.ts`, `worker.ts` e `cliente.ts` estão no código; faltam os de `main.ts`, árvore, campos de corpo e `esquemas.ts` (E6b-2). O que a E6b-2 usa:

- `cliente.gerarEstrutura(id, { aoProgredir?(p: ProgressoEstrutura), sinal?: AbortSignal }): Promise<{ cancelado; refeitas: string[] }>`; rejeita com texto pronto para a tela. **Sempre** chamar `regenerar` depois, também no cancelado e no erro; antes, mandar a reconstrução pendente.
- `cliente.esquecerEstruturas(): Promise<void>`, antes do `regenerar` do documento novo.
- `ResultadoRegeneracao.estruturas?: Record<id, ResultadoEstrutura>` (ausente sem o recurso). Os corpos vêm em `corpos` com `recurso` e `malha.id` = id da estrutura e `malha.copia` = `copia` da peça. Os avisos já vêm em `avisos`.
- Falha ao conferir vira aviso no recurso; `volume`, massa, faces e exportação seguem só do sólido. Componente de montagem e peça inserida não mostram a estrutura.
- **Testado em Node** (`teste-estrutura-kernel.ts`: `cliente.ts` e `worker.ts` de verdade, com Worker de mentira). **Sem prova:** o Worker real no navegador (endereço do `manifold.wasm` no pacote publicado, Cancelar com a tela respondendo, tempo e memória no tablet).

**Pronto na E6b-2 (27/12/2026): a Estrutura está no app.** Toolbox → Aeronave ▾ → **Estrutura para impressão**, com uma Aeronave na peça (a selecionada, ou a última da árvore; cada uma tem só uma, e pedir de novo abre a que existe).

- **Painel** (`src/ui/painelEstrutura.ts`; textos e regras puras em `src/aeronave/estrutura/resumo.ts`): impressora, parede, largura do filete e folga; **Gerar / Atualizar / Tentar de novo** com andamento e Cancelar; partes com peças, medidas na mesa, altura e massa. ↶ desfaz cada campo sem fechar o painel.
- **✓ gera** uma estrutura nova ou de campos mudados, com o painel fechado e o andamento no aviso. Abrir e fechar sem mudar nada não calcula, e mudar a aeronave só marca "desatualizada" (decisão 8). Também há Gerar/Atualizar na barra do recurso na árvore.
- **Mudou a estrutura, o grupo ou uma parte durante o cálculo** (também por ✕ ou Ctrl+Z): ele é cancelado, com aviso; as partes já calculadas ficam. Nome e posição não cancelam (`retratoDaGeracao`).
- **Vista:** a casca coincide com a pele do sólido, então o corpo de cada parte pronta sai da frente sozinho ("atrás da estrutura" na árvore) e volta quando ela é desfeita ou fica desatualizada. É calculado a cada vez, nunca gravado. Botão "Mostrar a forma externa". Corpo com face que a estrutura não tem (furo depois, `unir: "sempre"` com carenagem) continua à vista.
- **Dois tons alternados** por peça, para se ver os cortes; a Aparência escolhida pelo usuário vence.
- **Corpos:** a pasta passa a se chamar "Corpos" e cada peça tem nome ("Asa · esquerda 2 de 3"). Mover, Combinar e Excluir recusam a peça com o motivo; o menu dela só tem exibição, Aparência e o recurso. Duplo toque na peça abre o painel.
- **WJFlow, WJSlicer3D, montagem, massa e exportar** continuam só com a forma externa; o painel diz isso.
- **Parede de fábrica: 1 filete**, como na decisão 2 (o recurso nascia com 2).
- **Testado:** `teste-estrutura-resumo.ts` e `scripts/roteiro-estrutura.cjs` (43 conferências com o Worker real: tablet, celular e computador). No pacote publicado (`vite preview`), a aeronave de fábrica de 1 m, com 1 filete, sai em 9,5 s (13 peças, 469 g), com no máximo 0,17 s sem a tela responder. **Tempo e memória no tablet do Johann: não medidos.**

**Falta:** E7 (tubo, tipo e passo por parte, Explodir e Corte, tocar na peça para isolar), E8 (STL por peça no cofre e no WJSlicer3D), E5 (encontro asa/fuselagem, carenagem) e E9.

### 10.10 E8: STL por peça no cofre e no WJSlicer3D (28/12/2026)

- **STL** (`emPe` e `EstruturasGuardadas.stl` em `src/kernel/estrutura.ts`): eixo da parte para cima, o lado liso do corte na mesa e a luva no topo, girado para caber, base em Z = 0; a cópia espelhada sai espelhada, com as faces para fora.
- **Painel:** em cada peça, "Salvar STL" (explorador do cofre, com "No dispositivo") e "Abrir no WJSlicer3D"; em cima, "Salvar as N peças em STL" (uma pasta e um começo de nome; `exportarVarios` em `src/comum/cofre.ts`, com uma sincronia só no fim).
- **WJSlicer3D:** recebe a peça já em pé e ajusta paredes = as da estrutura, largura = filete, gerador "Largura variável" e sem suporte (fica no painel, com o ↺).
- **Fora de dia:** avisa antes de exportar ou abrir; só saem as peças em dia e nada é refeito sozinho.
- **Escolhas da sessão:** não há seletor novo de filetes (vale o campo Parede da estrutura, de fábrica 1); peça desatualizada não sai, nem com aviso.
- **Testado em Node:** `scripts/teste-estrutura-exportar.ts` (convencional de 800 mm, STL relido).
- **Visto na tela (28/12/2026, `scripts/roteiro-estrutura-stl.cjs`):** tablet 18/18, celular 18/18, computador 15/15 (sem a conferência de 44 px); com `FATIAR=1` no tablet, 19/19 (fatiou no navegador em 28 s): salvar uma peça e as 13 no cofre (o mesmo nome vira versão 2), STL relido do cofre fechado e com o volume da peça, "No dispositivo", WJSlicer3D com 2 filetes de 0,45, Largura variável e sem suporte, aviso de estrutura fora de dia. Corrigido: trilha e "Salvar como tipo" da janela do cofre tinham menos de 44 px.
- **Tempo de fatiar em Node** (Largura variável, filete 0,45, impressora de fábrica da estrutura): Fuselagem 1 de 4 (221 mm, 28 mil triângulos) 29 s com parede de 0,45 e 35 s com 0,9; Asa direita 1 de 3 (179 mm, 19 mil) 41 s e 52 s. A parede de 2 filetes **termina** (a nota antiga da §3.6 não se repetiu).
- **Não testado:** aparelho real, Google Drive e pendrive (o cofre foi só o do navegador), impressão da peça.

### 10.11 E5: encontro da asa com a fuselagem (28/12/2026)

**Medido antes, nos modelos prontos** (mm; parede de 0,45; tubo a 30 % da corda, medido no eixo inclinado que a E2 usa):

| | Convencional 1000 | Convencional 250 | Cauda em T 1000 | Asa voadora 1000 |
|---|---|---|---|---|
| Fuselagem na altura da asa: altura × largura | 107 a 119 × 89 a 99 | 27 a 30 × 22 a 25 | 105 a 119 × 88 a 99 | não há fuselagem |
| Raiz da meia asa: corda × espessura | 200 × 24,1 | 50 × 6,2 | 200 × 24,1 | 200 × 24,2 |
| Maior tubo testado (1 a 12) que cabe até 60 % / 100 % da meia asa | 12 / 12 | 3 / 2 | 12 / 12 | 12 / 10 |
| Pele da asa ao furo do maior tubo (até 60 %), menor distância | 3,1 | 0,8 | 3,1 | 1,8 |
| Do eixo do tubo à pele da fuselagem, em cima / embaixo | 55,6 / 63,1 | 13,9 / 15,8 | 55,9 / 63,4 | – |
| Onde o tubo sai pelo lado da fuselagem (Z) | 49,4 | 12,4 | 49,6 | – |
| Inclinação do eixo do tubo em cada meia asa: flecha / diedro | −0,46° / −0,17° | −0,46° / −0,17° | −0,46° / −0,17° | 24,5° / −0,15° |

**O plano da E5 continua valendo, com quatro mudanças** (escolha da sessão, pela recomendada):

1. **A meia asa começa no lado da fuselagem, não no plano do meio.** Hoje a raiz fica em Z = 0, dentro da fuselagem.
2. **O tubo da junta é reto e paralelo a Z.** O da E2 segue a meia espessura e faria um V no meio. O reto cabe enquanto a asa o contém; flecha e diedro encurtam o alcance.
3. **O parafuso corre em Z, perto de 65 % da corda:** cabeça por dentro da fuselagem, porca presa na raiz da asa. Um tubo redondo sozinho deixa a asa girar; o parafuso fora do eixo dele prende e trava o giro, sem furar o carbono. Pede uma abertura para a chave (campo da E9).
4. **Asa voadora e modelo de 250 mm ficam de fora.** Na primeira não há fuselagem e os tubos fariam um V de 49°; no segundo não há lugar para a chave, e a aeronave já é pequena para transportar inteira.

**Tubo reto, medido em `junta.ts`** (parede 0,45; folga 0,2; 30 % da corda): no convencional de 1000, Ø12 cabe até 100 % da meia asa, com o furo a 0,537 mm da pele; o eixo sai da fuselagem em Z = 49,371, com M3 × 10 e 90,300 mm de vão contra 29,7 pedidos.

**No de 250 mm quem barra primeiro é a porca, não a chave:** a 65 % da corda a cavidade da M2 fura a pele da asa; a 50 % sobra 0,12 mm e o pedido é 0,45. A falta de lugar para a chave segue sem medida. O M2 × 8 pede 23 mm (8 + 2 + 14 − 1 do encaixe), e não 24.

**Desenho de `junta.ts` (escrito em 28/12/2026; malhas e kernel prontos; painel ainda não):** entram a forma e a pose da asa e da fuselagem, `inteira`, tubo, parafuso, parede, filete e folga; saem tubo, lado, parafuso e avisos, em coordenadas da peça.

- **Lado:** para cada ponto da seção da asa, Z em que ela cruza a pele (`meiaLarguraEm`, repetindo com a seção daquele Z). Ponto sem cruzamento = asa por cima, por baixo ou além da fuselagem: recusar.
- **Tubo:** `x, y` = média da meia espessura no lado e no fim. Conferir a distância à pele da asa em todo o trecho (exportar `aPele`, `dentroDaSecao` e `meioDaCorda` de `posicoes.ts`) e a luva dentro da fuselagem. Não coube: dizer até onde cabe; menos de 6 diâmetros dentro da asa é recusa (proporção nossa, não resistência).
- **Parafuso:** M3, M2,5 ou M2, o maior que couber. Reforço de 2 mm por dentro da fuselagem e 2 mm na raiz da asa; comprimento comercial que cubra reforços, folga, porca e 1 mm. Conferir a porca longe da pele da asa, a distância à luva do tubo e o vão para parafuso, cabeça e braço curto da chave.
- **Recusar também:** sem fuselagem, meia asa só, asa ou fuselagem girada ou fora do meio.

**Como ficou a conta** (`juntaDaAsa`, `REGRAS_JUNTA`; `scripts/teste-estrutura-junta.ts`): 13 casos refeitos por outra conta, mais as recusas. Nenhum defeito achado.

- **Escolhas da sessão:** a raiz fica `folga` além da pele da fuselagem; paredes da asa e da fuselagem são campos separados; `cordaDoParafuso` opcional, 65 de fábrica.
- **A conferir:** braço curto da chave, 14/16/18 mm (ISO 2936), escrito de memória. Não foi achado em fonte aberta em 28/12/2026; o teste repete os mesmos valores.
- **Sem prova:** a recusa por falta de vão para a chave e as de comprimento e ponta do parafuso não disparam em nenhum caso; braço longo da chave; resistência. O teste não passou por mutações.

**Malha da meia asa (E5d-1, 28/12/2026; `asa.ts`, `planoComJunta` em `plano.ts`; `scripts/teste-estrutura-junta-asa.ts`):**

- **Campos:** `FeatureEstrutura.junta?: { tubo, cordaDoParafuso? }`; ausente = sem junta. `lerEstrutura` põe a de fábrica (Ø8 a 30 % da corda, até 60 %) no que vier torto; `erroDaJunta` confere.
- **Raiz:** segue a pele da fuselagem mais a folga, medida em Z, por uma grade de 2,5 × 1 mm; tampa de 2 mm, também em Z.
- **Porca:** cavidade sextavada fechada, com castelo em volta da espessura da parede. **A porca entra numa pausa da impressão**, na altura que o aviso diz. As nervuras fecham o caminho por dentro da asa.
- **Tubo:** passa a ser o tubo do plano; as luvas dos cortes o respeitam sem mexer em `partes.ts`. Fora da fuselagem não há tubo da E2: asa com tubo próprio é recusada.
- **Corte:** o primeiro fica depois do castelo mais 17 mm (base da luva e distância do corte); antes disso, recusa com a medida que serve.

| Medida no STL relido (9 casos: convencional com Ø8 e Ø12, cauda em T, asa alta, rente ao alto e baixa, diedro, incidência, flecha com torção) | Resultado |
|---|---|
| Arestas abertas, pedaços e trincas (inteira) | 0, 1 e 0 em todos |
| Arestas abertas e pedaços (cada parte cortada) | 0 e 1 em todas |
| Volume da região da junta, contra contagem de pontos | até 0,05 %; 0,29 % com a asa rente ao alto, onde a tabela da conferência é grossa |
| Interferência com a fuselagem cheia, na posição montada | 0; também com folga 0 e com a asa rente à borda |
| Tempo no computador (gerar, exportar, reler e conferir) | 1,1 a 1,5 s |

- **Sem junta:** triângulos, volume, área e caixa iguais aos de antes em 7 asas, inteiras e cortadas.
- **Mutações que derrubam o teste:** tampa de 1,8 mm, cavidade redonda, meia folga, castelo menor que a cavidade e filme de ar de 0,004 mm.
- **A decidir (impressão):** a raiz curva não assenta na mesa. Ela encosta só no ponto mais baixo, e o resto fica até 4,7 mm acima no convencional de 1000; com a asa mais alta ou mais baixa, mais (32,7 com ela rente ao alto): a face inteira pede suporte, e a primeira parte precisa de borda de aderência. As outras partes não mudam.
- **Sem prova:** impressão real, a pausa com a porca e a resistência.

**Malha da fuselagem (E5d-2 a E5d-4, 28/12/2026; `pecasDoEncaixe` em `fuselagem.ts`, `planoDaFuselagemComJunta` em `plano.ts`; `scripts/teste-estrutura-junta-fuselagem.ts`):**

- **Luva do tubo:** uma em cada parede, de 1,5 × Ø, medida no eixo (`REGRAS_JUNTA.luva`). Na fuselagem estreita encurta: no máximo metade da meia largura (`luvaNaLargura`), e por isso as duas nunca se encontram. A boca abre em funil para o tubo que vem torto do outro lado.
- **Pé:** a fuselagem imprime em pé, com X para cima; a luva desce a 45° até a parede. O pé é oco, com a parede da casca; o teto do vão é uma quina a 45° e uma nervura no meio a sustenta. Sem a nervura a quina começaria no ar: a conta de balanço não vê isso, a de camadas vê.
- **Parafuso:** reforço de 2 mm por dentro da parede com o mesmo apoio a 45°, maciço; a cabeça e a chave têm o caminho livre de nervuras.
- **Cortes:** os automáticos desviam da junta, e o plano leva esses lugares em `evitar` para quem refaz os cortes (`planejarAmparos`); o corte à mão em cima dela é recusado, com as duas medidas que servem.
- **Sem junta:** as 13 malhas (3 fuselagens) saem iguais às de 048584f.

Luva antiga (tubo atravessado de lado a lado, c7f61d9) × nova, só o que a junta soma. Balanço: área que pede suporte; sem junta são 297 mm² (272 com dois filetes, 115 na estreita).

| Caso | Volume (cm³) | Vezes | Balanço (mm²) |
|---|---|---|---|
| Convencional, Ø8 | 1,24 → 0,80 | 0,64 | 1625 → 448 |
| Cauda em T, Ø8 | 1,24 → 0,80 | 0,65 | 1631 → 447 |
| Ø12, asa alta | 1,49 → 1,74 | 1,17 | 1941 → 652 |
| Asa rente ao alto, Ø8 | 1,00 → 1,02 | 1,01 | 1304 → 469 |
| Diedro de 3°, Ø6, dois filetes | 0,98 → 0,66 | 0,67 | 1292 → 357 |
| Flecha de 15° e torção, Ø6 | 0,99 → 0,53 | 0,54 | 1332 → 379 |
| Folga 0, Ø8 | 1,25 → 0,81 | 0,65 | 1623 → 446 |
| Asa e fuselagem deslocadas, Ø8 | 1,24 → 0,81 | 0,65 | 1628 → 448 |
| Asa 120 mm adiante, Ø8 | 1,11 → 0,76 | 0,69 | 1480 → 453 |
| Fuselagem estreita (42 % da largura), Ø12 | 0,62 → 0,75 | 1,20 | 942 → 316 |

- **Provado nos 10 casos, no STL relido:** 0 aresta aberta, 1 pedaço e 0 trinca, inteira e em cada parte; volume da região da junta contra conta independente por colunas, até 0,04 % (limite 0,15 %); interferência 0 com as duas meias asas; tubo e parafuso passam e assentam nos dois lados; a junta inteira numa parte só; camadas de 0,1 mm: a junta não põe nada a mais de 1,5 mm do material de baixo.
- **Mutações:** 16 defeitos postos de propósito, todos derrubam o teste.
- **Conta, não ensaio:** 1,5 × Ø a 1 MPa de contato daria 96 N por lado em Ø8. A pressão é suposição; na estreita a luva é menor. **Resistência não medida.**
- **Já era assim, sem junta:** o cruzamento das nervuras começa no ar em pontos de até 0,74 mm² por camada. Não foi mexido.
- **Sem prova:** impressão real e a colagem das camadas no pé.

**Contrato da malha da fuselagem** (o que `planoDaFuselagemComJunta` lê de `juntaDaAsa`):

- `j.lado.em([x, y])` dá o Z da pele num ponto **local da asa**; `null` = fora da fuselagem. Na fuselagem, usar `aplicarPose` e `desfazerPose` como `junta.ts`.
- `j.tubo`: `furo` e `luva` são diâmetros; o eixo na aeronave é (`ponta[0]`, `ponta[1]`), de −`ponta[2]` a +`ponta[2]`. `j.parafuso`: `cabeca` é o apoio da cabeça na aeronave, `furo` e `diametroDaCabeca` são diâmetros. O outro lado é o espelho em Z = 0.
- O reforço de dentro vai da parede até `cabeca[2]`; o disco que a conta reservou tem raio `diametroDaCabeca / 2 + paredeFuselagem`.
- Asa: `malhaDaAsa(k, planoComJunta(planejarParte(…), j))`, com `paredeAsa` = `plano.parede` e `folga` = a do recurso.

**Contrato para o kernel e o painel:**

- **Fuselagem:** `planoDaFuselagemComJunta(g, linha, forma, j, pose)` no lugar de `planejarParte(g, linha, forma)`; o plano segue igual para `malhaDaFuselagem` e `partesDaFuselagem`. A junta entra com a parede da linha da fuselagem (`paredeFuselagem`). Só vale para casca: outro tipo é recusado.
- **Kernel:** ligado; ver "Junta no kernel", abaixo.
- **Coordenadas:** `eixo` e `lado` no sistema local da asa; `ponta`, `cabeca` e `porca` na aeronave, lado +Z. O outro lado é o espelho em Z = 0.
- **Painel:** ligar a junta, tubo (diâmetro, folga, corda, alcance), posição do parafuso, medida escolhida, motivo da recusa e avisos.
- **E9:** abertura na fuselagem para alcançar os parafusos com a chave.

**Junta no kernel (E5f, 28/12/2026; `juntaDe` e `calcular` em `src/kernel/estrutura.ts`; `scripts/teste-estrutura-junta-kernel.ts`):**

- **Quais partes:** a asa principal e a fuselagem central ativas. A conta usa a posição da asa em relação à fuselagem e entra na chave das duas.
- **Resultado:** `ResultadoEstrutura.junta` traz tubo (diâmetro e comprimento, numa peça só), parafuso e porca com quantidade, e avisos; ou o `motivo`. Vale o documento de agora, mesmo antes de gerar.

| Situação | O que acontece |
|---|---|
| Mudar uma medida da junta, ou mover a asa em relação à fuselagem | Desatualiza as duas, e só elas |
| Mover a aeronave inteira ou a cauda | Nada desatualiza |
| A junta não cabe | O mesmo motivo nas duas; as outras partes saem |
| Asa com tubo próprio | Só a asa falha |
| Asa com erro | A fuselagem espera, com motivo |
| Sem asa principal ativa | Fuselagem igual à de sem junta, com aviso |
| Sem fuselagem | Motivo na asa |
| Sem junta | STL e chave idênticos aos de d40b723 (SHA-256; 13, 13 e 15 peças) |

- **Provado no convencional de 1000 com a junta de fábrica:** 10 STL fechados, um pedaço cada; tubo Ø8 × 600 e dois M3 × 10 passam na asa e na fuselagem montadas; interferência zero entre elas.
- **Com amparo:** os cortes fogem da junta (X de 54 a 130). Com a bateria em X = 170, o corte cairia em 113; com a junta, os vizinhos ficam em 33 e 251.
- **Mutações no kernel que derrubam o teste:** chave sem a posição da asa, posição absoluta no lugar da relativa, motivo ignorado e fuselagem 8 mm fora do lugar.
- **Tempo da conferência** (computador): parada, soma 0,1 ms. Com a asa arrastada, soma cerca de 30 ms por conferência, quase tudo em `ladoDaAsa` (`junta.ts`): são 5 124 seções inteiras montadas para ler um ponto de cada. Interpolar só esse ponto resolve; não foi feito.

**Defeito aberto: o amparo não enxerga a junta** (fica em `amparo/`). A parte sai "pronta" e nenhum aviso fala da junta. Medido com 2 filetes; X e Y do componente na peça. Inteiros, a luva tem 230,8 mm³ e o reforço 90,1.

| Componente | O que acontece |
|---|---|
| Bateria em X 92, Y 0 / Y 5 | Bandeja no caminho do tubo: 238 / 1310 mm³; em Y 5, também 708 mm³ no do parafuso |
| ESC em X 92, Y 5 | 1041 mm³ da bandeja no caminho do tubo |
| Servo em X 45 a 75, Y 0, Z 30 | Berço no caminho do tubo: 295 a 301 mm³ |
| Servo em X 130, Y 0, Z 30 | Berço no caminho do parafuso: 129 mm³ |
| Motor em X −40 / 0 / 30 | O caminho da placa corta a luva, que fica com 139 / 75 / 38 mm³; em X 30, o reforço cai a 49 |

Sem esse problema: bateria em X 40, 92 e 150 com Y −30, −15 ou 20, e motor até X −60.

**E5g, em andamento (28/12/2026): medido de novo, nada corrigido ainda** (`scripts/medir-amparo-junta.ts`, provisório; 2 filetes; tubo em X 58,6, Y 3,2; parafuso em X 126,8, Y 3,2). A tabela acima olha só o amparo; o **componente** também fecha o caminho, e a frase de cima não vale para a bateria em X 92, Y −15.

| Componente em X, Y, Z | Amparo no tubo / parafuso (mm³) | Componente com a folga no tubo / parafuso (mm³) |
|---|---|---|
| Bateria 92, −15, 0 | 0 / 0 | 1898 / 982 |
| Bateria 92, 0, 0 | 288 / 8 | 1790 / 982 |
| Bateria 92, 5, 0 | 1346 / 940 | 442 / 134 |
| Bateria 92, −30 ou 20, 0 | 0 / 0 | 0 / 0 |
| ESC 92, 5, 0 | 1079 / 0 | 0 / 0 |
| ESC 92, −15, 0 | 0 / 0 | 0 / 0 |
| Servo 45 / 60 / 75, 0, 30 | 308 / 316 / 316 no tubo | 148 / 629 / 0 no tubo |
| Servo 130, 0, 30 | 0 / 164 | 0 / 336 |

**Desenho proposto (escolha da sessão, a implementar):**

- **Onde conferir:** em `amparo/unir.ts`, na malha, só com `plano.recebe`. `fuselagem.ts` passa a exportar o que `pecasDoEncaixe` já calcula: o material (luvas, pés e reforços, só o que está dentro da `inteira`) e o caminho (tubo de lado a lado; furo, cabeça e chave do parafuso).
- **Recusa:** `corpo` ou `vazio` no caminho; `vazio` no material; `batente`, `placa` ou lugar do motor no caminho; `abrir` no material. Ela diz se é tubo, parafuso ou luva.
- **Quanto afastar:** deslocar em X (nariz, cauda) e em Y (cima, baixo) pela projeção em XY, já que o caminho corre em Z, e só dizer a medida depois de refazer o amparo ali e ver que passa. As pernas mudam com a posição.
- **Motor:** a junta entra em `noCaminho` (`amparo/plano.ts`) como um amparo atrás da placa, para o corte automático separar os dois quando houver os 34 mm; sem lugar, recusa.
- **Corte da chave:** o caminho inteiro recusa mais que o preciso; bastam `vaoPedido` mm a partir do apoio da cabeça (29,7 de 89,3 aqui).

### 10.12 E10a: conta da longarina (28/12/2026)

`src/aeronave/estrutura/longarina.ts`, conta pura; teste `scripts/teste-estrutura-longarina.ts`. Ainda sem tela. É estimativa para orientar a escolha do tubo, não aprovação.

**API para a tela** (mm, g, N, N·mm, MPa; entrada errada sai como `ErroEstrutura`, com o motivo)

| Função | O que faz |
|---|---|
| `calcularLongarina(carga, tubo)` | Força de cada meia asa, momento, tensão, margem, flecha na ponta, massa e comprimento do tubo de cada meia asa, pontos para o gráfico do momento, avisos e hipóteses |
| `sugerirTubo(carga, tubos, flechaMaxima, naoCabe?)` | Compara a lista, do mais leve ao mais pesado, com o motivo de cada recusa; `sugerido` é o mais leve dentro dos limites, ou null |
| `cordasDaAsa(forma)` | Cordas da asa já desenhada, a partir de `formaDaAsa`; a última posição é a meia envergadura |
| `motivoDeNaoCaber(forma, tubo, externo, parede, filete)` | Se um diâmetro cabe na asa, pela regra da E1. Passar em `naoCabe`: sem ele, a sugestão pode não caber |
| `erroDaCarga`, `erroDoTubo` | Primeiro campo errado, para mostrar enquanto se digita |

`carga` = `massaTotal`, `fatorCarga`, `cordas` e `ate` (alcance do tubo, % da meia envergadura). `tubo` = `externo`, `interno` (0 = vareta maciça), `modulo`, `tensaoAdmissivel` e `massaPorMetro` ou `densidade` (obrigatória só para a sugestão).

**Conta.** Força de cada meia asa: F = n·W/2, g = 9,80665 m/s². Com s = meia envergadura e t = y/s:
- elíptica: M(y) = F·s·(4/π)·[(1 − t²)^1,5/3 − (t/2)·(arccos t − t·√(1 − t²))]; no centro, 4/(3π)·F·s;
- proporcional à corda: soma da ponta para o centro, exata entre estações;
- tensão 32·M·D/(π·(D⁴ − d⁴)); margem = admissível ÷ tensão − 1; flecha = ∫ M·(s − y)/(E·I) dy, em 200 intervalos (erro perto de 0,003 %).

**Escolhas da sessão** (não são frase do Johann; mudam se ele pedir)
- As duas distribuições saem no resultado e **vale a mais severa**. A elíptica sozinha é otimista na asa retangular (15 % a menos de momento) e a da corda é otimista na asa muito afilada (triangular: 21 % a menos). Na asa de fábrica (200 → 120 mm) vale a da corda, 8 % acima.
- Tubo que não vai até a ponta: atendido, pelo `ate` do contrato. O resultado diz o momento que sobra para a casca. A asa segue reta do fim do tubo para fora, então a flecha sai **menor** que a real, e o aviso diz isso.
- Preso no centro da aeronave, e não na lateral da fuselagem: momento e flecha saem um pouco maiores.
- Flecha acima de 10 % da meia envergadura gera aviso, porque a conta é de pequenos deslocamentos. O valor de 10 % é escolha nossa.
- Módulo abaixo de 500 MPa é recusado: é quase sempre GPa digitado no campo de MPa.

**Não atendido, porque o contrato (`tipos.ts`) não prevê:** duas partes com emenda no centro, troca de diâmetro ao longo da asa e dois tubos dividindo a carga. `TuboEstrutura` também não guarda diâmetro interno, módulo, tensão admissível nem massa; a tela vai precisar desses campos para salvar a escolha.

**Hipóteses.** Vão em `hipoteses` e a tela mostra sempre: o tubo leva tudo sozinho; peso da asa não descontado; tubo perpendicular ao plano de simetria (com enflechamento a flexão real é maior, e há torção); sem emenda; sem coeficiente de segurança somado; fora torção, cortante, colagem, flambagem local da parede, esmagamento, rajada, pouso, vibração e fadiga. A sobra da ponta arredondada não entra na envergadura.

**Fontes do material: nenhuma conferida, então nenhum valor no app.** Módulo, tensão admissível, massa e lista de medidas são **entrada obrigatória**. Em 28/12/2026 a rede da sessão não alcançou as fichas. Endereços achados na busca, **não lidos**, para quem for conferir:
- [Easy Composites, ficha dos perfis pultrudados de carbono](https://media.easycomposites.eu/datasheets/EC-TDS-Carbon-Fibre-Pultrusions.pdf)
- [Goodwinds, medidas de varetas e tubos (Aircraft Spruce)](https://www.aircraftspruce.com/catalog/pdf/Goodwinds%20RodsTubes%20Specs.pdf)
- [R&G, tubo redondo pultrudado de carbono](https://www.r-g.de/en/art/600055)

Atenção ao conferir: ficha costuma trazer valor **típico**, não mínimo; a resistência à tração não é a de flexão nem a de compressão, e o tubo fletido trabalha nas duas.

**Conferência.** O teste soma a carga em 200 mil forças pontuais, com a fórmula de livro da viga em balanço para cada uma, e bate a 0,01 % em asa afilada e de dois painéis, com o tubo até 100, 60 e 37,3 %. Também confere carga uniforme (F·s/2 e F·s³/(8·E·I)), asa triangular, exemplo do §5, proporções, sugestão e recusas. As 24 mutações do código fizeram o teste falhar.

### 10.13 E11: asa com superfícies móveis (contrato, 28/12/2026; **malha da E11a pronta, ainda sem ligação ao app**)

**E11a, aileron e outras articuladas.** Chapa, fenda e slat continuam recusados, com o motivo.

- **Geometria já pronta:** `prepararSuperficies(envoltoria(p, m), superficies, inteira)` (`src/aeronave/superficies.ts`), com a asa sem incidência e `vertical: false`, dá `abertura`, `movel`, `eixo`, `livre`, `faixa` e os volumes teóricos no mesmo sistema de `FormaAsa`. `giro(pronta, graus)` é a matriz da deflexão. Não refazer essa conta.
- **Forma:** `FormaAsa` ganha `moveis?: SuperficiePronta[]`. Sem superfícies o campo não existe, e a malha sai idêntica à de antes. Falha de `prepararSuperficies` vira recusa com o motivo dela.
- **Ferramenta em malha** (`src/aeronave/estrutura/moveis.ts`, novo): `deAneis` com as duas seções (arco amostrado + `atras`), depois `trimByPlane` por `planos`. Arco circunscrito na abertura e inscrito na móvel: a corda entre nós nunca come a folga. `mais` engrossa: raio + `mais`, pontas e planos afastados `mais`.
- **Asa fixa** = (pele − abertura) − (vazio − abertura engrossada da parede). Isso deixa a parede no berço e nos dois lados do recorte.
- **Móvel** = pele ∩ ferramenta da móvel, menos o oco ∩ a mesma ferramenta encolhida da parede, com as nervuras do mesmo passo. Onde o oco não cabe, sai maciça, com aviso.
- **Partes:** a móvel é cortada à parte, com cortes próprios. No corte da asa que cruza o recorte, o `oco` e o `vao` de `entradaDaAsa` perdem a abertura engrossada da mesma parede que a luva pede ali; a rampa da luva varia a parede ao longo de Z e precisa de atenção.
- **Dobradiça (escolha da sessão, editável): arame de aço no eixo real.** Ø 1 mm, furo + 0,2, em mancais da asa que entram em rasgos do nariz da móvel, um perto de cada ponta e os outros a no máximo 120 mm. Motivo: a folga só se mantém girando no eixo de `prepararSuperficies`; fita ou dobradiça colada na pele muda o eixo. O arame entra por um canal no prolongamento do eixo até a ponta da asa. **A conferir primeiro:** se o canal e o mancal cabem na espessura do trecho de 200 a 700 mm do caso de prova. Se não couberem, recusar a dobradiça com o motivo e deixar a móvel sair sem ela.
- **Campo novo, a ligar pela central:** `EstruturaDaParte.moveis?: { superficie: number; dobradica?: "arame" | "nenhuma"; arame?: number; folgaDoFuro?: number; passo?: number }[]`. Ausente = automático. Entra em `chaveDe` e `lerEstrutura`.
- **Peça na lista:** `PecaDaEstrutura` ganha `movel?: { superficie: number; nome: string }`, como `placa`.
- **Recusas de hoje que mudam de teste:** `teste-estrutura.ts` (≈ 294), `teste-estrutura-recurso.ts` (≈ 108) e `teste-componentes-vista.ts` (≈ 86). `formaDe` (`src/kernel/estrutura.ts`) só passa as curvas quando não há superfície. `src/componentes/conferencia.ts` também lê `formaDaAsa`.
- **Prova:** folga medida entre as malhas em todo o vão, a 0° e nos dois extremos; volume contra `volumeAbertura` e `volumeMovel` na pele cheia; demais critérios do §6.

**Como ficou a parte 1 (28/12/2026, `src/aeronave/estrutura/moveis.ts`): só a malha.** `formaDaAsa` continua recusando.

- `superficiesDaAsa(p, inteira, guiada?)` → `SuperficiePronta[]`, com as recusas; `asaComRecortes(k, plano, moveis)` → `M`; `malhaDaMovel(k, plano, s)` → `{ corpo, macica, avisos }`. O plano vem da forma sem `superficies`. `malhaDaAsa` ganhou o parâmetro opcional `recortes`; sem ele, a malha sai idêntica.
- Medido em 6 meias asas de 400 mm (reta e enflechada, no meio e até a ponta; 3 estações com diedro e torção; duas encostadas): 0 arestas abertas e 1 pedaço em cada peça; folga pedida de 0,5 → 0,500 a 0°, −30° e 30°; interferência 0; volume cheio contra `volumeAbertura` e `volumeMovel` até 0,03 %; parede do berço e do nariz de 0,897 a 0,903 para 0,9; 0,3 a 0,5 s por asa no computador.
- Aberturas encostadas crescem 0,01 mm: no mesmo plano, sobrava uma película solta entre as duas.
- Recusas: tubo que atravessa o recorte e trecho que começa dentro da fuselagem (com junta; esta sem teste). Escolha da sessão: na raiz e na ponta da asa a móvel sai de boca aberta, como a asa; nos outros fins, fechada.
- **Balanço:** até 0,21 % da área, dentro do critério, mas concentrado: no fim de um trecho que acaba antes da ponta, a fuga da asa recomeça no ar, em toda a corda da móvel. Vai pedir suporte ou corte ali. Não foi fatiado.
- **Luva do corte que cruza o recorte (ideia, não testada):** em `entradaDaAsa`, tirar do `vao` a abertura engrossada em `parede` e do `oco(a, b, t)` a abertura engrossada em `t`. Na rampa, `t` muda com Z: fatiar `[a, b]` nas `quebras` e em passos de 1 mm, usando em cada fatia o maior `t` dela. `cabe` também precisa olhar o que sobra da seção à frente do berço.

**Parte 3, balanço por peça (em andamento, asas inventadas):** a tampa de cima da móvel era um teto plano sobre o oco. O oco agora acaba num telhado de 45° (`telhado`, em `moveis.ts`): na asa reta, a pior móvel foi de 0,87 % para 0,06 %.

- **Ainda acima de 1 %:** móveis de asa enflechada ou afilada (1,04 a 1,19 %; eram até 1,63 %). A ponta de baixo é perpendicular à articulação e fica inclinada em relação à mesa; quase tudo está nos primeiros 45 mm. O teste confere 1 % só na asa reta.
- **Não vem da móvel:** parte da raiz com junta, 2,50 % com ou sem aileron. Ponta arredondada, 1,24 % sem aileron e 1,37 % com ele.

**E11b, winglet.** Peça própria com encaixe na ponta: a asa termina na última estação, e o winglet encaixa com o tubo e uma lingueta na folga da luva. A forma vem de `src/aeronave/winglet.ts`, ainda não estudada para isto. O canal do arame sai na ponta: o encaixe precisa deixá-lo livre.
