# Componentes de aeromodelo: base, geradores, posição e amparo

> Especificação de 27/12/2026. Pedido do Johann em [pedidos/base-componentes-aeromodelo.md](pedidos/base-componentes-aeromodelo.md). **Programadas: B1 (§1.5), B2a, B4 (§1.7), B6 (§1.6), B9 (§5.8), B10a (§5.9), B10b (§5.10) e B11a (§5.11, amparo ligado à estrutura no kernel; falta a tela); nada foi medido no tablet nem impresso.**
> Ligada a [aeronave.md](../funcional/aeronave.md) e [estrutura-aeronave.md](../funcional/estrutura-aeronave.md) (E5, E6 e §4.3).
> **[escolha]** = proposta desta especificação, não frase do Johann; muda se ele pedir. "≈" = medida aproximada.

## 0. Resumo

**O que muda para o Johann:** na Toolbox, dentro da Aeronave, ele escolhe um servo, motor, bateria etc. numa base que vem no app, solta na aeronave, move e gira à vontade, vê peso e centro de massa e, com a estrutura gerada, ganha o apoio já fundido à peça para imprimir.

**Já combinado, sem mudar:** um gerador ajustável por categoria, e não um desenho por produto; base dentro do app, sem servidor; fonte, data e tipo em cada parâmetro; campo sem dado fica vazio; "≈" no aproximado; fontes lidas página a página; modelos 3D nossos; X, Y, Z e três giros, sem limite de quantidade; colisão só avisa; resistência é estimativa com hipóteses.

**Quatro decisões que sustentam o resto [escolha]:**

1. **O componente não passa pelo kernel.** É malha leve calculada direto das medidas e desenhada pela vista. Mover não reconstrói a peça (§3.2).
2. **O arquivo leva uma cópia da ficha usada.** Abre igual sem rede e depois que a base mudar (§3.1).
3. **Medida sem fonte nunca vira furo.** O gerador pode desenhar uma aba por proporção, marcada "≈", mas o amparo é recusado até a furação ser informada (§2.3).
4. **O amparo pertence à estrutura**, na mesma parte impressa, e obedece à decisão 8: mudou, fica "desatualizado" (§5).

## 1. Contrato de dados

### 1.1 Tipos (`src/componentes/tipos.ts`)

O bloco passou no `tsc --strict` sozinho, fora do projeto.

```ts
export type Categoria =
  | "servo" | "motorEletrico" | "esc" | "bateria" | "receptor" | "helice" | "braco" | "horn"  // 1ª leva
  | "motorCombustao" | "turbina";                                                             // 2ª leva

/** De onde o número veio. "medido" = pelo Johann ou por nós na peça; "calculado" e "estimado" dizem a conta em `nota`. */
export type TipoDado = "catalogo" | "medido" | "ensaio" | "simulacao" | "calculado" | "estimado";

export interface Fonte {
  id: number;
  especie: "pagina" | "catalogo" | "manual" | "desenho" | "baseAberta" | "medicao";
  titulo: string;
  url?: string;
  /** AAAA-MM-DD em que a página foi lida */
  data: string;
  oficial: boolean;
  /** só para base aberta: "CC BY 4.0" e o crédito */
  licenca?: string;
}

/** V, A, RPM, m/s, °C, células; `avanco` = J da hélice (adimensional); `tempo` em s (corrente de pico por 10 s). */
export type Condicao = Partial<Record<"tensao" | "corrente" | "rotacao" | "velocidade" | "temperatura" | "celulas" | "avanco" | "tempo", number>> & { helice?: string };
export type ChaveCondicao = keyof Condicao;

/** Um valor com origem. `v` sempre na unidade do campo (`CAMPOS`). */
export interface Valor<T = number> {
  v: T;
  /** `id` em `fontes`; a data do valor é a da fonte */
  f: number;
  t: TipoDado;
  /** como estava escrito na fonte: "2.4 in" */
  orig?: string;
  /** mostra "≈" */
  aprox?: true;
  cond?: Condicao;
  nota?: string;
  /** outra fonte que discorda; a tela mostra as duas */
  diverge?: { v: T; f: number }[];
}

/** Sem a chave = sem dado. "na" = não se aplica. Lista = um valor por condição (torque em 4,8 V e em 6 V). */
export type Parametro = Valor | Valor<string> | Valor<boolean> | Valor[] | "na";

/** Furos no sistema local do gerador (§2.1), mm. */
export interface Furo { x: number; y: number; z: number; d: number; rosca?: string; uso: "fixacao" | "acionamento" | "eixo" }

export interface Registro {
  /** "servo:fabricante:modelo:revisao", minúsculo e sem acento; nunca muda nem é reaproveitado */
  id: string;
  categoria: Categoria;
  /** variante do gerador: "outrunner", "bracoDuplo"… */
  forma: string;
  fabricante: string;
  modelo: string;
  codigo?: string;
  situacao?: "emLinha" | "foraDeLinha";
  estado: "rascunho" | "conferido" | "divergente";
  /** muda a cada correção; o motivo fica em `historico` */
  revisao: number;
  historico?: { revisao: number; data: string; motivo: string }[];
  fontes: Fonte[];
  /** chaves de `CAMPOS[categoria]` */
  p: Record<string, Parametro>;
  furos?: Valor<Furo[]>;
}

export interface ArquivoDaBase { formato: "wjcomponentes"; versao: 1; categoria: Categoria; data: string; registros: Registro[] }

export interface Campo {
  rotulo: string;
  unidade: string;
  grupo: "medidas" | "fixacao" | "eletrica" | "desempenho" | "material" | "outros";
  /** `forma` = sem ele o componente não pode ser desenhado; `apoio` = sem ele não há amparo */
  exige?: "forma" | "apoio";
  filtro?: "faixa" | "lista";
  /** ausente = número; "texto" com vários itens usa "; " entre eles */
  valor?: "texto" | "logico";
  /** textos esperados; fora deles a conferência só avisa */
  opcoes?: string[];
  /** ausente = só número maior que zero */
  aceita?: "zero" | "negativo";
  /** condições sem as quais o valor é recusado; uma lista dentro da lista = basta uma delas */
  condicao?: (ChaveCondicao | ChaveCondicao[])[];
  /** condições que faltando só geram aviso */
  condicaoSugerida?: ChaveCondicao[];
}

export type V3 = [number, number, number];
/** Caixa orientada, no sistema local. */
export interface Bloco { centro: V3; meia: V3; giro?: V3; que: "corpo" | "folga" | "varredura" }

/** O que o amparo e os avisos precisam. Calculado do registro, nunca digitado na base. */
export interface Apoio {
  blocos: Bloco[];
  furos: Furo[];
  /** face que encosta no apoio */
  assento: { ponto: V3; normal: V3 };
  /** por onde o componente entra e sai do berço, e quanto precisa de caminho livre */
  acesso: { direcao: V3; curso: number };
  saidas: { que: "fio" | "braco" | "eixo" | "ar"; ponto: V3; direcao: V3; largura: number; altura: number }[];
  cargas: { que: "empuxo" | "torque" | "peso" | "haste"; direcao: V3; ponto: V3 }[];
  /** medidas que não tinham fonte e saíram de proporção de desenho: com alguma de fixação aqui, o amparo é recusado */
  ilustrativas: string[];
  podeFicarFora: boolean;
}
```

- **Unidades:** as do pedido (mm, g, V, A, W, mAh, RPM, °). Torque em **N·m**, velocidade de servo em **s/60°**, empuxo em **N**, resistência em **mΩ** [escolha: o pedido deixa mais de uma]. A tela converte (kgf·cm, oz·in, polegadas); `orig` guarda o texto da fonte.
- **Ausente × "na":** ausente aparece "sem dado"; `"na"` aparece "não se aplica". Nenhum dos dois vira zero numa conta.
- **Valor com condição:** torque e velocidade sem `tensao`, e empuxo, corrente e rotação de ensaio sem hélice e tensão, são recusados na conferência da base.
- **Tipos de dado:** aos quatro combinados somam-se `calculado` e `estimado`, que o §14 do pedido manda distinguir.
- **Estado:** `conferido` só com uma fonte oficial ou medição e sem divergência. Rascunho aparece na tela com esse nome.

### 1.2 Campos da 1ª leva

`CAMPOS[categoria]` (`src/componentes/campos.ts`) lista **todos** os parâmetros do pedido, com rótulo e unidade. Aqui, só os que mandam na geometria e no apoio.

| Categoria | Exige para a forma | Exige para o amparo | Condicionados |
|---|---|---|---|
| Servo | comprimento, largura, altura (corpo, sem as abas) | aba: comprimento total, espessura e altura da base; furos (entre eixos nas duas direções e Ø); posição do eixo | torque, velocidade, corrente por tensão |
| Motor elétrico | Ø externo, comprimento, Ø do eixo | furação (Ø do círculo ou X × Y, rosca), Ø livre atrás | empuxo, corrente, rotação, potência por tensão e hélice |
| ESC | comprimento, largura, altura | os mesmos; lado do dissipador, se houver | corrente de pico por tempo |
| Bateria | comprimento, largura, altura, massa | os mesmos | tensão mínima, nominal e máxima |
| Receptor | comprimento, largura, altura | os mesmos; lado dos conectores | nenhum |
| Hélice | Ø, passo, pás | não tem amparo; Ø do furo e espessura do cubo para montar no motor | empuxo, torque, potência por rotação e avanço |
| Braço | comprimento útil, espessura, distância de cada furo | não tem; estrias, Ø e perfil para compatibilidade | nenhum |
| Horn | altura útil, base (C × L), espessura | furos de fixação ou área de colagem | nenhum |

- **Furos de acionamento um a um** em `furos`, como o §11 do pedido exige.
- **Compatibilidade de estrias** nunca é "confirmada" só pelo número de dentes: exige Ø, perfil e profundidade iguais dos dois lados; senão, "a conferir".
- **2ª leva** acrescenta duas chaves em `CAMPOS` e dois geradores; o formato não muda.

### 1.3 Arquivo, tamanho e carga

- **Um JSON por categoria** em `src/componentes/dados/<categoria>.json`, formato `ArquivoDaBase`, carregado por `import()` ao abrir aquela categoria. Cada um vira um arquivo do build, entra no precache e funciona offline sem código novo.
- **Tamanho medido com 1.000 registros sintéticos de servo** (20 campos, torque e velocidade em 3 tensões, 2 fontes): **1,8 MB; 176 kB comprimido**. A 1ª leva real, com algumas centenas ao todo, deve ficar abaixo de 1 MB somando tudo (estimativa).
- **Armadilha:** `vite.config.ts` só guarda na instalação o que tem até 2 MB. Um JSON maior deixaria de funcionar offline sem aviso. A partir de **1,5 MB** a categoria é dividida (`helice-1.json`, `helice-2.json`); o teste da base falha acima disso.
- **Índice da busca** é montado em memória na carga. Não há banco nem biblioteca nova.
- **Identidade:** `id` único e imutável; versão ou revisão diferente do produto é outro registro. O teste recusa `id` repetido e o mesmo fabricante + código em dois registros.
- **Imagens, desenhos e CAD de terceiros não entram:** só o link. A permissão de cada fonte é conferida pela outra conversa; a base não recebe dado antes disso.

### 1.4 Fichas próprias

- "Medir o meu" ou "Copiar e editar" cria uma ficha com `origem: "propria"`, guardada **no arquivo da aeronave** e, a pedido, no cofre em **CAD › Biblioteca › Componentes**, um arquivo por ficha: dois aparelhos editando fichas diferentes não se atropelam [escolha].
- Nunca altera o registro da base; mostra de qual saiu (`copiadaDe`).
- Falta conferir em `src/comum/cofre.ts` o tipo de arquivo a usar (fatia B7).

### 1.5 Escolhas da B1 (entregue em 27/12/2026)

Contrato, campos, unidades, conferência e busca prontos em `src/componentes/`; **a base ainda não tem dado, malha nem tela**. Todas são **[escolha]**:

- **Contrato:** `Condicao` ganhou `avanco` e `tempo` (a §1.2 pede hélice por avanço e pico por tempo). `Campo` ganhou `valor`, `opcoes`, `aceita`, `condicao` e `condicaoSugerida`, que dizem à conferência o que recusar.
- **2ª leva já em `CAMPOS`**, porque o aceite pede todos os parâmetros do pedido. A B14 fica com geradores, dados e exigências do amparo; até lá `faltaPara(…, "apoio")` recusa.
- **Recusa × aviso:** torque e velocidade de servo sem tensão e ensaio de motor sem tensão e hélice são recusados. As outras correntes por tensão, e o pico sem tempo, só avisam: muita fonte não diz.
- **Zero é recusado** onde não faz sentido (massa, medida): sem dado, o campo fica de fora.
- **`orig` é conferido:** se o texto da fonte for legível e der mais de 2 % de diferença do valor, a base recusa. "kg" num empuxo é lido como kgf.
- **Exigência com alternativa** (`ALTERNATIVAS`): furação por medidas ou pela lista `furos`; no motor, círculo ou X × Y; no horn, furos ou colagem.
- **`"na"` numa medida exigida** também impede a forma ou o amparo: sem o número não há o que desenhar.
- **`conferido`** precisa de fonte oficial ou medição usada em algum valor; não exige isso valor a valor.
- **Texto com vários itens** usa "; " (`"S.Bus; SRXL"`), e o filtro separa.
- **`id`:** a categoria entra minúscula (`motoreletrico:…`); sem revisão conhecida do produto, a última parte é `1`.
- **Busca:** quem não tem o dado de um filtro sai da lista e é contado em `semDado`; na ordem, vai para o fim. Torque numa tensão que a fonte não mediu não é interpolado.

### 1.6 Escolhas da B6 (tela, 27/12/2026)

`src/ui/painelComponentes.ts`, ainda sem ligação ao app (B7a). Todas são **[escolha]**:

- **Ligação:** `abrirComponentes(hospedeiro, { fichas, gravarFichas, usados, aoPor, aoFechar })`; o painel não grava nada sozinho e, sem `aoPor`, não mostra "Pôr na aeronave". Atalhos de teclado do CAD com o foco no painel ficam para a B7a.
- **Unidades na tela:** torque em kgf·cm e empuxo em gf, na lista, nos filtros, na ficha e na edição; a unidade da base aparece no detalhe do valor. As demais ficam na do campo.
- **Filtros à vista:** servo com massa, torque (com a tensão), largura (a "espessura" do servo) e "Funciona em X V"; as outras categorias têm quatro próprios, na tabela `A_VISTA`.
- **Ficha:** sem dado aparece no lugar só nas medidas exigidas para forma e apoio; as demais ficam recolhidas em "Sem dado (N)".
- **Ficha própria:** edita os números e, no braço e no horn, a lista de furos (§1.10; textos, sim/não e os furos das outras categorias vêm da cópia); o digitado vira "medido" com uma fonte de medição ("como mediu"), o resto mantém a fonte. Ficha nova sai com `forma: "padrao"`: a B2 precisa aceitar isso ou a tela perguntar a variante.
- **Fora da B6:** CSV e JSON (B7b) e guardar no cofre (B7a/B7b).

### 1.7 Escolhas da B4 (posição, massa e avisos, 27/12/2026)

`src/componentes/lugar.ts` e `src/componentes/avisos.ts`, só conta. Todas são **[escolha]**:

- **Espelho** sempre no Z = 0 da aeronave, depois da pose da parte. O par pode bater no próprio espelho, e isso avisa.
- **Massa:** a da balança, depois a `massa` da ficha (nunca a `massaInstalada`), depois nenhuma. Zero, `"na"` ou dois pesos diferentes na ficha contam como sem peso, listados por lado. Soma-se a estrutura **ou** o sólido, nunca os dois.
- **Colisão:** um aviso por par, o pior (corpo, varredura, folga); folga com folga não conta; tolerância de 0,05 mm.
- **Fora da casca:** mede cantos e arestas a cada 4 mm e não confere o lado espelhado. A asa é aberta na raiz e na ponta; a fuselagem, tampada.
- **`giro` do `Bloco`**: graus, X→Y→Z sobre eixos fixos, em torno do centro do bloco. Os geradores (B2b, B2c) seguem isto.
- **`encaixe`:** o gerador devolve o `Lugar` onde o que é montado nele se apoia, no sistema dele e sem giro. **Motor:** a face de onde o eixo sai, `[x0, 0, 0]`. **Servo:** a base do eixo estriado, `[x, yt, 0]`. Sem ele vale a origem da mãe.
- **Para a B5:** `formaDaAsa` recusa asa com móveis, winglet ou transição suave de três ou mais estações; ali a tela diz "não conferido", nunca "sem aviso". `unidades` devolve `soltos` (parte ou mãe que não existe, ou círculo), a mostrar como aviso.

### 1.8 Escolhas da B2c (ESC, bateria, receptor, braço e horn, 27/12/2026)

Todas são **[escolha]**; formas aceitas entre aspas, e `"padrao"` deduz a variante pela ficha.
Alinhadas à B2b (§2.4) em 27/12/2026:

- **Leitura da ficha** por `medidasDe`: dois valores para uma medida da forma contam como falta; contradição dá `ErroReceita`.
- **`ilustrativas`** guarda só chaves de `CAMPOS`, mais `saidaDoFio` (cabos, pinos e antenas: nenhum campo diz onde ficam). O que não tem campo (cantos, aletas, contorno) não entra; aletas, cabos e pinos saem com `ilustrativa` na peça.
- **`cargas`** de ESC, bateria e receptor sai vazia: o peso depende da posição na aeronave.
- **Furo nunca é inventado:** `Apoio.furos` é a lista da ficha, sem mudar nada. Horn sem a lista sai sem furo; a quantidade sem posição entra em `ilustrativas` (`furosQuantidade`, `furosFixacaoQuantidade`). Braço sem o diâmetro da estria sai com o cubo sem furo.
- **ESC** (`"caixa"`, `"comDissipador"`): a altura da ficha inclui as aletas. Dissipador "lateral" fica em +Z e sai com `mao: "direita"`; sem o lado na ficha, desenha em cima e o põe em `ilustrativas`.
- **Bateria** (`"caixa"`, `"cilindrica"`): o feixe é uma peça só, com vales entre as células; o arranjo é deduzido de C × L × A e do número de células.
- **Receptor** (`"caixa"`): pinos dentro das medidas da ficha, até 12 colunas; conectores "lateral" em +Z, com `mao: "direita"`.
- **Braço** (`"simples"`, `"duplo"`, `"cruz"`, `"circulo"`, `"estrela"`, `"deslocado"`, com ou sem o prefixo "braco"): Y = 0 na face do cubo que encaixa no servo. O `y` dos furos de acionamento é a face da placa voltada ao servo; o cubo existe abaixo e acima dela, até a `altura` da ficha (sem ela, até o topo da placa). Furos em `y` diferentes, placa abaixo do cubo ou acima do topo dele: recusa com o motivo. O contorno segue os furos; braço que a forma pede e a ficha não furou sai liso. Furos fora de simetria em Z saem com `mao`.
- **Horn** (`"basePlana"`, `"baseT"`, `"embutido"`, `"duplo"`, `"hasteRoscada"`): `duplo` = duas aletas paralelas; na haste, `espessura` = diâmetro dela. `alturaUtil` = altura do furo mais alto; sem furos, a aleta vai até ela. Altura total menor que a útil, ou furo que passa do topo: recusa. Horn com furos abaixo da base (pull-pull numa peça só) ainda não é desenhado.
- **Furos pequenos** têm 12, 8, 6 ou 4 lados, o maior que couber no teto; o centro e o diâmetro nos vértices são os da ficha. `Apoio.furos` é o que vale para furar.
- **Folgas de projeto:** cabo do ESC 15 mm, ar 5 mm, cabo da bateria 20 mm, conector do receptor 20 mm; sem fonte, a conferir na peça.

### 1.9 Lacunas da B3 (27/12/2026)

- **Entraram:** `eixoBorda` nos 10 servos Hitec (calculado, medido no STEP anexo na loja Multiplex, até a parede do corpo, sem aba e sem ressalto de cabo); `polos` nos 6 motores E-flite e `eixoComprimento` no Power 52; `ladoConectores` no AR620.
- **Seguem vazios:** `eixoBorda` dos 2 Multiplex (sem STEP e o desenho do PDF não cota) e `eixoComprimento` dos outros 5 E-flite (a página não dá). Os E-flite continuam sem comprimento total, e por isso o gerador não os desenha.
- **Divergência:** Power 10, 25, 32 e 46 têm 14 polos na página e 12 no manual.
- **Scorpion SII-4025-520KV (28/12/2026):** 13º motor. O desenho cota 54,10 até o fim do ressalto de trás, sem altura nem diâmetro dele: `livreAtras` fica vazio e a parede de fogo é recusada, como nos outros. Massa divergente na própria página (353 g e 11,96 oz = 339 g).

### 1.10 Editor de furos (27/12/2026)

`src/ui/furosComponentes.ts` (conta pura) e a ficha própria. Todas são **[escolha]**:

- **Só se pede o que se mede:** braço, furo da haste = X, Z e Ø, com a altura da placa (o `y`) pedida uma vez; furo central = Ø. Horn, furo da haste = X, Y e Ø (Z só no de duas aletas); fixação = X, Z e Ø. Rosca é opcional.
- **Furo incompleto, ilegível ou no mesmo lugar de outro** não deixa gravar, com o motivo ao lado; nada vira zero.
- **A lista tem uma origem só:** sem mudança fica como veio; só com furos tirados mantém a origem; com furo digitado vira "medido" pela fonte do "como mediu", e a `nota` diz de qual fonte veio o que não mudou.
- **Prévia:** vistas retas em SVG, pelo gerador e `malhaDaReceita`; a falta de medida e o `ErroReceita` aparecem no lugar. Contradição de medidas não impede gravar.
- **Pendente:** a forma da ficha nova (`"padrao"`) e o "tipo" não são escolhidos na tela; horn de duas aletas só por cópia.

## 2. Geradores

### 2.1 Uma receita, duas saídas

```ts
type Primitiva =
  | { tipo: "caixa"; centro: V3; meia: V3; raio?: number }
  | { tipo: "cilindro"; de: V3; ate: V3; raio: number }
  | { tipo: "revolucao"; eixo: "x" | "y"; perfil: [number, number][]; origem?: V3 }
  | { tipo: "extrusao"; contorno: [number, number][]; furos?: [number, number][][]; eixo: "x" | "y" | "z"; de: number; ate: number }
  | { tipo: "pa"; raio: number; passo: number; cordas: [number, number][]; angulo: number; x?: number; espessura?: number };
interface Receita { pecas: { nome: string; cor: number; p: Primitiva; ilustrativa?: true }[]; apoio: Apoio; centroDeMassa: V3; mao?: "direita" | "esquerda" }
type Gerador = (r: Registro) => Receita | { falta: string[] };
```

- **Extrusão:** o contorno fica no plano perpendicular ao eixo: `"x"` → [y, z], `"y"` → [x, z], `"z"` → [x, y] (aleta do horn).
- **Revolução:** `origem` é o ponto por onde o eixo passa e de onde se conta a posição; ausente, a origem do componente.
- **Pá:** `x` é o meio da pá no eixo (ausente = 0) e `espessura`, a fração da corda (ausente = 0,1). Passo positivo gira de +Y para +Z e puxa para +X: anti-horário visto de frente. Passo negativo é a mão contrária.
- **`mao`:** só no que não é simétrico em Z = 0 (hélice): `"direita"` = passo positivo.
- **Saída 1, na Aeronave:** triângulos em TypeScript puro, na thread da tela, sem OpenCascade nem Manifold.
- **Saída 2, no cofre:** peça `.wjcad` com esboço e extrusão, sólida e editável (§6).
- **Sistema local comum:** origem no centro da face de assento; **X** no comprimento, **Y** saindo do apoio, **Z** na largura. Motor e hélice: X no eixo, com o assento em X = 0.
- **Todo gerador é simétrico em Z = 0 local**, ou se declara com mão. É o que permite espelhar sem inventar peça invertida (§3.4).

### 2.2 Por categoria

| Gerador | Formas | O que desenha | Teto de triângulos |
|---|---|---|---|
| Servo | padrão, asa (deitado), sem abas | caixa, abas com furos, torre, eixo, saída do fio | 800 |
| Motor elétrico | outrunner, inrunner | carcaça, sino, eixo, base com furos, janelas só como cor | 1.200 |
| ESC | caixa, com dissipador | corpo com canto arredondado, aletas, cotos de cabo | 500 |
| Bateria | caixa, cilíndrica em feixe | corpo, saída dos cabos | 400 |
| Receptor | caixa | corpo, bloco de pinos, saída de antena | 400 |
| Hélice | 2 a 6 pás; dobrável como fixa aberta | cubo e pás com torção pelo passo, β = atan(passo ÷ 2πr); disco translúcido ao selecionar | 1.500 |
| Braço | simples, duplo, cruz, círculo, estrela, deslocado | placa com cada furo no lugar | 700 |
| Horn | base plana, base T, embutido, duplo, haste roscada | base, aleta, furos | 600 |

- **Os tetos são metas de projeto**, cobradas por teste; o tempo no tablet não foi medido.
- **Malha dividida por ficha:** dez servos iguais usam uma só malha e dez posições. Sessenta componentes de vinte fichas ficam abaixo de 25 mil triângulos guardados e 75 mil desenhados (soma pelos tetos, com 1.200 de média).
- **Um nível de detalhe só [escolha].** Dois níveis só se a medição no tablet mostrar menos de 30 quadros por segundo com 60 componentes.
- **Cabo e haste** não são modelados na 1ª leva; só o ponto e a direção de saída.

### 2.3 Quando falta medida

1. Falta campo que **exige a forma**: não desenha. A tela diz o que falta e abre "Completar com a minha medida".
2. Falta detalhe (raio de canto, largura da pá, altura da torre): sai por proporção, com `ilustrativa`, tom mais claro e "≈" na ficha.
3. Falta campo que **exige o apoio**: aparece e entra no peso, mas o amparo é recusado com o motivo.

**A pá é sempre ilustrativa** quando a fonte só dá diâmetro e passo: serve para folga e aparência, nunca para desempenho.

### 2.4 Escolhas da B2b (servo, motor e hélice, 27/12/2026)

Geradores em `src/componentes/geradores/`, ainda sem ligação ao app. Todas são **[escolha]**:

- **Forma desconhecida** (como `"padrao"` numa ficha própria) sai como a comum: servo padrão, motor outrunner, hélice fixa.
- **Dois valores para a mesma medida** da forma contam como falta. Medidas que se contradizem dão `ErroReceita`, com o motivo.
- **`ilustrativas`** guarda as chaves de `CAMPOS` que saíram de proporção, mais `saidaDoFio` (nenhum campo diz onde fica).
- **Servo:** a origem fica no centro do **fundo do corpo**, com ou sem abas; o `assento` é a face de baixo da aba. O de asa é a mesma peça em pé, com o assento na lateral (−Z): continua simétrico em Z, e quem deita é a posição. Furo de fixação que alcança a ponta da aba (folga de 0,01 mm) sai como rasgo aberto, com lados paralelos na largura do Ø; `apoio.furos` guarda o furo real (nas folhas de HS-82MG, HS-85MG, HS-5085MG e D85MG a boca é mais estreita, sem cota).
- **Furo nunca é inventado:** com medida faltando, a aba, a base ou o cubo sai sem furo. No motor, sem a quantidade no círculo ou com rosca fora do padrão "M3", a chave entra em `ilustrativas`, e o amparo é recusado.
- **Motor:** `comprimento` é o total, com o eixo; sem `comprimentoCarcaca`, a carcaça sai ilustrativa. `furosX` × `furosY` é cruz (16 × 19: dois furos a 16 e dois a 19, em direções perpendiculares); no círculo, o primeiro furo fica em +Y.
- **Inrunner:** preso pela face do eixo, com o corpo para −X e normal do assento −X. O amparo (B9) precisa seguir a normal, e não supor +X.
- **Hélice:** `CCW` = passo positivo, visto de frente; sem o dado sai a comum, com `sentido` em `ilustrativas`. A pá encolhe até a quina da ponta cair no raio da ficha.
- **`cargas`** não traz o peso: a direção dele depende da posição na aeronave.

## 3. O recurso no documento

### 3.1 Tipos (`src/model.ts`, fatia B5)

```ts
export interface PoseLivre { x: number; y: number; z: number; rx: number; ry: number; rz: number }
export interface FeatureComponente extends FeatureBase {
  tipo: "componente";
  aeronave: string;
  /** `id` em `Documento.fichas` */
  ficha: string;
  /** asa ou fuselagem: `pose` vale no sistema dela e o componente acompanha; ausente = sistema da aeronave */
  em?: string;
  pose: PoseLivre;
  /** outro igual do outro lado de Z = 0 */
  espelhar: boolean;
  /** hélice no motor, braço no servo: não conta como colisão e a pose vale no encaixe dele */
  montadoEm?: string;
  /** g; peso na balança, vence o da ficha */
  massa?: number;
  amparo: "automatico" | "nenhum";
}
/** Cópia do que foi usado, dentro do arquivo: abre igual offline e quando a base mudar. */
export interface Ficha extends Registro { origem: "base" | "propria"; copiadaDe?: string }
// em Documento: fichas?: Ficha[];   documento antigo, sem o campo, abre igual
```

- **Um recurso por componente**, sem limite. Dez servos iguais = dez recursos e uma ficha. Ao salvar, a ficha **da base** que ninguém usa sai do arquivo; a **própria** fica mesmo sem uso, porque foi digitada à mão e se perderia sem aviso [escolha, aceita pela central em 28/12/2026].
- **Árvore:** dentro da Aeronave, depois das partes, pasta "Componentes", que nasce aberta. Os itens vêm na ordem das categorias da base, e a linha de baixo de cada um diz a categoria, sem um nível a mais de pasta [escolha].
- **A base ganhou uma revisão:** a ficha do arquivo fica como está e a tela oferece "Atualizar ficha", mostrando o que muda.
- **Suprimir, renomear, desfazer e barra de retrocesso** seguem os outros recursos.

### 3.2 Por que malha leve, e não sólido exato

| | Malha própria, fora do kernel | Sólido do kernel |
|---|---|---|
| Mover um servo | troca uma matriz na vista | entra na reconstrução da peça |
| Dez iguais | uma malha, dez posições | dez formas no wasm |
| União, casca, filete, Dividir | não os vê | podem falhar por causa dele |
| Massa | a da balança ou do catálogo | volume × densidade, errado para um motor |
| STEP | não sai | sai |

- **Também não entra em `ctx.malhas`** (os corpos de STL): com um deles na peça, Dividir e Combinar recusam, como a §10.9 da estrutura já registrou.
- **O que se perde:** o componente não sai no STEP nem no STL da aeronave e, na primeira versão, **não aparece quando a peça é inserida numa Montagem**. O sólido exato existe no `.wjcad` do cofre (§6), e serve à Montagem.
- **No kernel:** `regenerar.ts` só ignora o tipo `componente`. Mudar só componentes não reconstrói: `cliente.ts` tira os componentes antes de montar a chave de estado, e o pedido é atendido com o último resultado, sem ir ao Worker (conferido em `teste-componentes-recurso.ts`).

### 3.3 Posição livre

- **X, Y, Z em mm e giros em X, Y, Z em graus**, aplicados nessa ordem sobre eixos fixos (R = Rz · Ry · Rx), a ordem de `k.placa` da malha da estrutura.
- **Armadilha de sinal:** o `giro` das partes (`src/kernel/pose.ts`) leva +Z para +Y, o contrário da regra da mão direita em X. O componente usa a mão direita nos três [escolha]. O painel desenha a seta do sentido, e um teste fixa os dois.
- **Preso a uma parte (`em`):** ao soltar numa asa ou fuselagem, o componente fica preso a ela e a acompanha; "Soltar da parte" converte a posição sem mover [escolha]. Excluir a parte também converte, com aviso.
- **Arrastar:** `ligarArrasteAeronave` já move partes por vista alinhada, passo e encaixe no zero; ganha o componente como mais uma parte arrastável. Caneta, mouse e dedo (o dedo só quando pega no componente, §3.7). Giro por número, botões de ±90° e anel de giro na vista (o anel na B7b).
- **Posição sugerida** é só partida: motor no nariz, bateria perto do centro de massa, servos a 25–40 % da corda, receptor atrás da bateria [escolha].

### 3.4 Copiar, espelhar, excluir

- **Copiar:** mesma ficha, deslocada pela largura + 5 mm. **Repetir:** quantidade e passo.
- **Espelhar:** par ligado; mover um move o outro. "Separar" cria dois independentes.
- **Conta do espelho:** posição (x, y, −z) e giros (−rx, −ry, rz). Conferida numericamente nesta sessão. É giro de verdade: **o componente do outro lado é o mesmo produto**, e não uma peça invertida que não existe à venda. Vale porque o gerador é simétrico em Z = 0.
- **Hélice espelhada continua com a mesma mão.** Em bimotor a tela avisa e deixa escolher outra ficha para o outro lado.

### 3.5 Massa e centro de massa

- Vale, nesta ordem: massa digitada (balança) → ficha → **sem dado**.
- **Sem dado nunca soma zero calado:** o total mostra "1.240 g + 2 sem peso" e lista quais.
- O centro do componente é o do gerador, "≈"; a bateria usa o centro geométrico.
- Painel de massa da Aeronave: estrutura (quando gerada) ou sólido, mais componentes, total e centro, com o centro levado à conta de margem do Assistente. **Estrutura e sólido cheio nunca se somam.**

### 3.6 Avisos

- **Colisão:** caixas orientadas (`blocos`) duas a duas, por eixos separadores, ao soltar o arraste. Par com `montadoEm` não conta. É conta por caixas: diz "podem se tocar", com a medida da invasão.
- **Varredura:** disco da hélice e giro do braço contam como bloco à parte.
- **Fora da casca:** cantos e arestas do corpo contra a seção da parte, usando `secaoDaAsa` e as seções da fuselagem, já descontada a parede. Motor, hélice, braço e horn podem ficar fora sem aviso.
- **Nunca bloqueia.** Ícone na árvore e contorno âmbar na vista, com o motivo ao tocar.

### 3.7 Escolhas da B5 e contrato para a B7a (28/12/2026)

**Escolhas [escolha]:**

- **Componente só é filho da aeronave**, nunca da parte (`em`) nem da mãe (`montadoEm`). Excluir uma delas não o leva junto: ele fica no mesmo lugar, e o filho herda a parte e a mãe de quem o carregava. Fórmula ligada à pose sai quando a pose é refeita assim.
- **Copiar** vai para longe do plano de simetria (largura + 5 mm no Z do componente) e **não leva o que está montado nele**.
- **Separar o espelho** separa também os filhos espelhados. O novo só continua preso à parte se ela está em Z = 0 e sem giro; **o de um montado fica solto na aeronave**. Ninguém se move.
- **Ficha sem `origem` válida vira `"propria"`**: a tela não oferece trocá-la pela da base.
- **`id` de ficha repetido no arquivo: fica a primeira.** Pôr um componente cuja ficha já está no arquivo também não a troca.
- **Categoria desconhecida** (arquivo de versão mais nova) fica guardada, só sem desenho.

**O que a B7a usa:**

| Para | Função |
|---|---|
| Pôr, copiar, repetir, separar o par | `porComponente`, `copiarComponente`, `repetirComponente`, `separarEspelho` (`src/componentes/edicao.ts`); mudam o documento, e quem chama registra o passo |
| Excluir | `excluirDaAeronave` ou `excluirRecursos`: os dois soltam quem fica |
| Lugar de cada um na aeronave | `colocadosDe(doc, grupo)` → `unidades(componentes, partes)`; devolve `unidades` e `soltos`. **Os suprimidos vêm junto: a tela filtra** |
| Desenho | `receitaDa(ficha)`: a receita, ou `{ falta }` com o texto do motivo; nunca lança por causa da ficha |
| Ficha e encaixe | `fichaDe(doc, c)`, `encaixeDa(ficha)` |
| Listar | `componentesDe(id, features)`; `partesDe` não os traz |

- **Reconstrução:** pode chamar `kernel.regenerar` a cada mudança. Se só componentes mudaram, `aoRegenerar` volta com o mesmo resultado, com `previaRemovido: null`, sem ir ao Worker.
- **Desfazer:** a fotografia é o documento inteiro, `fichas` incluído. Nada a fazer para o ↶ da barra.

- Montagem: a chave da peça (`chaveDe`) conta os componentes; mexer neles refaz a peça uma vez ao atualizar a montagem.

**B7a-1 entregue (28/12/2026)**, vista no navegador em tablet e celular (`scripts/roteiro-componentes-app.cjs`):

- **Caminho:** Componentes no menu ▾ do botão Aeronave, ou toque na pasta da árvore → "Pôr componente". Pôr, editar, espelhar, excluir, ↶ e ↷ dentro e fora do painel, salvar no cofre e abrir de novo.
- **Avisos ligados:** sem aeronave, solto (parte ou mãe que não existe) e sem desenho, com a medida que falta na ficha.
- **Ao salvar:** `fichasParaGravar(doc)` (regra na §3.1). O ✕ de um componente novo deixa a ficha no documento, e o salvar a tira.
- **Com o painel aberto, a peça fica translúcida** e volta ao fechar [escolha]: o componente nasce em (0, 0, 0), dentro da fuselagem, e não se via nada ao pôr.
- **Vista de seção:** corta os componentes e tampa o corte de azul, por cima da tampa da peça [escolha]. **Armadilha:** sem a tampa própria, a tampa da peça cheia esconde o componente que está dentro dela.
- **Arestas claras** nos componentes: quase todos são pretos e viravam uma mancha. Somem no estilo Sombreado. A geometria é guardada por ficha; mover troca só a matriz.
- **Enquadrar** conta os componentes.
- **Celular:** a barra de ações do item da árvore ficava atrás da gaveta, para qualquer recurso, e não dava para excluir por ali. Passou para a frente.

**B7a-2 entregue (28/12/2026)**, vista no navegador em tablet, celular e computador (`scripts/roteiro-componentes-app.cjs`; contas em `scripts/teste-componentes-vista.ts`):

- **Tocar na vista [escolha]:** o toque é do componente quando é ele que se vê ali: fora da peça, no corte da seção, ou com a peça translúcida, oculta ou só em arestas. Dentro da peça opaca, o toque continua sendo da peça. Aresta ou vértice da peça na frente dele e bem embaixo do ponteiro (um terço da tolerância) ganham. Com o filtro de seleção ligado, ou com outro comando aberto, o componente não entra.
- **Toque duplo** abre o painel; botão direito e toque longo abrem as ações dele. Com o painel aberto, tocar noutro pede para concluir. O escolhido tem contorno azul, visto também através da peça.
- **Arrastar** com o painel aberto, pelo mesmo módulo das partes: de frente, de lado e de cima, no plano da tela; na vista inclinada, uma seta por eixo. Mouse, caneta **e dedo** [escolha]: o dedo arrasta só quando pega no componente ou na seta; fora dali navega, e a pinça que começa em cima dele continua pinça. Isto muda a §3.3, que dizia só caneta e mouse; as partes da aeronave seguem sem o dedo.
- **Puxar a cópia espelhada** move o par. O que está montado nele anda junto. Preso a uma parte girada, os eixos são os dela.
- **Avisos** (`src/componentes/conferencia.ts`): refeitos depois de cada reconstrução, em pedaços de até ≈ 8 ms, nunca durante o arraste. Saem no painel, na árvore e no contorno âmbar; tocar no componente diz o motivo. Três por componente e "E mais N". O texto é o de `avisos.ts` ("A e B podem se tocar: 3,0 mm de invasão."), porque a conta é por caixas.
- **Fora da casca sem parte escolhida [escolha]:** vale a união das partes: cada ponto precisa estar dentro de alguma. Sem Estrutura na aeronave, a parede é zero (só a forma externa). Se alguma parte não dá para conferir (asa com móveis, winglet ou curvas; fuselagem por extrusão), quem passaria recebe "não conferido" com o motivo, e não um aviso.
- **Hélice no eixo do motor e braço na estria do servo** (até 1 mm) contam como montados na conferência, enquanto o painel não tem "montado em" [escolha].
- **Posição sugerida** (`src/componentes/sugestao.ts`) [escolha]: motor no nariz com o eixo para a frente; hélice e braço no encaixe do primeiro motor ou servo que não tem; bateria a 30 % da corda média; servo a 32,5 % da corda, no meio da semienvergadura; horn a 75 %; receptor atrás da bateria; ESC entre o nariz e o centro. O próximo da fila vai para o lugar vago. O servo nasce em pé, e na asa fina costuma avisar que passa da casca.
- **60 componentes** (14 mil triângulos, 270 trechos), no navegador do teste, sem placa de vídeo: orbitar custa o mesmo que sem nenhum (≈ 20 a 28 ms por quadro), arrastar 17 a 40 ms, pôr sem travar mais que 69 ms. A conferência leva ≈ 0,4 s na primeira vez, em pedaços, e ≈ 20 ms depois de mover um. A geometria por ficha e os materiais já eram divididos; mover passou a não refazer nada. **Não medido no tablet real.**
- **Celular:** a aba "Cofre" some enquanto a base de componentes ou um diálogo está aberto.

**Falta:**

- Copiar e repetir, separar o par, atalhos, anel de giro.
- **No painel:** "preso a", "montado em", amparo e "Atualizar ficha".
- **Contorno âmbar dentro da peça opaca** não se vê; a árvore mostra.
- **Fichas sem desenho:** os 8 horns (falta a espessura) e 6 dos 13 motores (falta o comprimento total). Entram na aeronave com aviso e com o peso, sem forma: não se tocam, não se arrastam e não são conferidas.

## 4. Tela

**Entrada:** Toolbox → Aeronave → seção **Componentes** → **+ Componente**. Sem Aeronave no documento, oferece criar uma. Não é aba da Biblioteca da Montagem: lá o item vira arquivo e encaixa em furo; aqui vive na aeronave e pesa [escolha].

| | Tablet (1280×800) | Celular | Computador |
|---|---|---|---|
| Base | painel à esquerda, lista e ficha em seguida | tela cheia, em passos | painel, lista e ficha lado a lado |
| Pôr na aeronave | arrastar com a caneta ou "Pôr" | "Pôr" na posição sugerida | arrastar ou duplo clique |
| Mover | caneta arrasta, dedo gira | campos numéricos | mouse arrasta |
| Comparar | até 3 colunas | 2, rolando | até 4 |

1. **Escolher:** oito categorias com ícone nosso; busca por fabricante, modelo ou código; "usados neste arquivo" primeiro.
2. **Filtrar:** no máximo quatro filtros à vista por categoria (servo: massa, torque, espessura, tensão), o resto em "Mais filtros". Registro **sem** o dado filtrado vai para "Sem este dado", e não some.
3. **Comparar:** diferenças destacadas; só compara valores na mesma condição, senão mostra as duas.
4. **Ficha:** cada valor com um selo (Catálogo, Medido, Ensaio, Simulação, Calculado, Estimado). Tocar mostra fonte, data, texto original, link e divergência.
5. **Editar próprio:** cria cópia; pede só medida e "como mediu". Campo com calculadora.
6. **Componente posto:** posição, giros, preso a, espelhar, massa, amparo e avisos.
7. **Exportar registros próprios** em CSV e JSON. Excel fica para depois.

Alvos de 44 px ou mais, ✓, ✕ e ↶ como nos painéis da Aeronave. Nomes de fabricante e modelo aparecem só como dado da ficha, sem logo nem cor de marca (§8).

## 5. Amparo

### 5.1 Contrato (`src/aeronave/estrutura/tipos.ts`, §4.3 da estrutura)

```ts
export type TipoAmparo = "bercoServo" | "paredeDeFogo" | "nacele" | "bandejaBateria" | "bandejaEsc" | "apoioReceptor";
/** Em `EstruturaDaParte.amparos`: só o que foi mexido à mão. O resto sai da regra. */
export interface AjusteAmparo {
  componente: string;
  lado?: 1 | -1;
  ligar?: "casca" | "caverna" | "nervura" | "longarina";
  folga?: number;
  parede?: number;
  fixacao?: "parafuso" | "inserto" | "cinta";
  suprimido?: boolean;
}
// em EstruturaDaParte: amparos?: AjusteAmparo[];   ausente = tudo automático
```

O amparo **nasce do componente** (`Apoio`) e entra na parte a que ele está preso; sem `em`, na parte que contém o assento. Como nas nervuras, só o que foi mexido à mão é gravado.

### 5.2 Os seis

| Amparo | Forma | Fixação | Carga considerada |
|---|---|---|---|
| **Berço de servo** | moldura em volta do corpo, dois montantes sob as abas, tampa na pele com rasgo do braço, canal do fio | parafuso do próprio servo; tampa com 4 parafusos | haste, nos dois sentidos |
| **Parede de fogo** | placa com a furação do motor, furo central, passagem de fio e ar, saia e nervuras até a pele | parafuso com porca ou inserto metálico | empuxo, torque e peso |
| **Nacele** | casca de revolução em volta do motor, com parede de fogo, e sela na longarina e em duas nervuras | como a parede de fogo | empuxo, torque e peso, com o braço até a longarina |
| **Bandeja de bateria** | berço com rasgos de cinta e **batente na frente**; trilho para ajustar o centro de massa | cinta | desaceleração para a frente |
| **Bandeja de ESC** | apoio em nervuras, com vão por baixo e entrada e saída de ar | cinta | peso |
| **Apoio de receptor** | bandeja com borda baixa e saída de antena | fita ou cinta | peso |

- **Folga em volta [escolha, a ensaiar]:** 0,3 mm por lado no servo e no motor; 1 mm na bateria, que incha; 3 mm no ESC, por causa do ar.
- **Acesso:** o caminho de retirada (`acesso`) precisa estar livre. Sem ele, avisa e sugere uma tampa. O amparo cria a própria abertura, sem depender das aberturas à mão da E9.

### 5.3 Ligação à casca, à longarina e à caverna

1. Lança do amparo um raio até cada candidato: caverna ou nervura mais próxima, alma ou tubo, pele.
2. **Motor:** sempre à pele, em todo o contorno. **Servo na asa:** duas nervuras vizinhas ou a longarina; só a pele apenas se nada estiver a menos de meio passo, com aviso. **Bateria:** duas cavernas ou a pele em linha contínua, nunca em pontos.
3. Une por perna em rampa, corta o que passar da pele externa e subtrai o volume do componente com folga, furos e passagens.
4. Confere: um pedaço só, zero aresta aberta, interferência zero com o componente, passagem livre.

**Ordem na malha:** parte inteira → une amparos → subtrai vãos → corta em partes → confere. A parte inteira, antes do amparo, fica guardada: mudar um servo refaz o amparo e os cortes, e não o oco nem as nervuras.
**Cortes:** o trecho do amparo entra como faixa proibida, como a caverna já é (luva + 5 mm). Se não couber corte, a parte diz qual componente impede.

### 5.4 Quando fica desatualizado

- A chave da parte na estrutura ganha: `Apoio`, posição **relativa à parte** e ajustes de cada componente amparado nela.
- **Desatualiza:** mover, girar, trocar a ficha, mudar folga, incluir, excluir ou suprimir componente amparado. **Não desatualiza:** mudar massa, nome ou componente sem amparo.
- Nunca refaz sozinho (decisão 8). O componente aparece sempre na posição nova; a parte some da vista e mostra "Estrutura desatualizada → Atualizar", como na E6.
- Falha de um amparo não derruba a parte: ela sai sem ele, com o motivo.

### 5.5 Regras geométricas de impressão

**Todas são escolha nossa, a ensaiar em peça de teste; nenhuma fonte foi conferida aqui.**

| Regra | Valor inicial |
|---|---|
| Parede | múltiplo inteiro do filete; no amparo, no mínimo 2 (0,9 mm); parede de fogo com 8 (3,6 mm) |
| Raio na raiz do reforço | 2 mm ou a espessura, o maior |
| Rampa sob apoio | altura × 1,4, a regra já medida na estrutura |
| Furo de parafuso | nominal + 0,3 mm; parede em volta de pelo menos 4 filetes |
| Inserto metálico | Ø e profundidade do fabricante do inserto, digitados; sem o dado, oferece porca |
| Furo na horizontal da impressão | topo em gota, para sair sem suporte |
| Tamanho | mesa e altura úteis da P1S ou da Kobra 3, com a margem de 10 mm da estrutura |

**Orientação.** As partes são impressas em pé: na fuselagem as camadas ficam perpendiculares ao empuxo. Por isso:

- **A parede de fogo é peça separada [escolha]**, impressa deitada, colocada por trás contra um batente do nariz. O empuxo a aperta contra o batente, em vez de puxá-la para fora.
- **O batente e a pele ainda recebem tração entre camadas.** Conta de ordem de grandeza: 20 N numa seção de 120 × 100 mm com parede de 0,9 mm dá cerca de 0,06 MPa em média. A média é baixa; o risco está no canto do batente, na vibração e no pouso de nariz, que a conta não vê. Opção: parafusos passantes até a primeira caverna.
- Motor empurrando (pusher): o batente troca de lado.
- **Berço na asa:** a asa é impressa com a envergadura na vertical; as faces de baixo do berço ganham rampa.

### 5.6 Estimativa de carga, à parte

- Empuxo e torque vêm do ensaio da ficha, com a condição; sem ensaio, o usuário digita. Peso × fator de carga, mostrado e editável.
- Resultado: tensão média na seção e força por parafuso, com hipóteses escritas. **Nunca "aprovado"** nem comparação com limite de material que não tenha fonte.
- O aviso fixo da estrutura continua à vista.

### 5.7 Dependências

- **Fuselagem** (motor, bateria, ESC, receptor, servos da cauda): depende da E6b, que ainda não existe.
- **Asa** (servo de aileron e flap, nacele): depende da **E5**, porque a estrutura recusa hoje asa com superfícies móveis ou winglet. A nacele também precisa da longarina na raiz.
- **Antes disso** o componente já pode ser posto na asa, com peso e avisos; o amparo mostra "a estrutura ainda não aceita asa com superfície móvel".

### 5.8 Como ficou o plano (B9, 28/12/2026)

`src/aeronave/estrutura/amparo/{tipos,regras,plano}.ts`, só conta; sem malha, recurso nem tela. Entrada única:
`planejarAmparos(geral, parte, plano, componentes, ajustes)` → `{ amparos, falhas, cortes, partes, avisos }`, tudo no sistema da **forma** da parte (na fuselagem, igual ao da peça). `cortes` e `partes` substituem os do plano da parte; na fuselagem em treliça, se mudarem, os quadros e janelas precisam ser refeitos (B11). Todas são **[escolha]**:

- **Normal do assento:** aponta do amparo para o componente e manda em tudo. No inrunner o corpo fica atrás da placa.
- **Batente da parede de fogo:** sempre do lado do **nariz**. O avião anda para lá, puxando ou empurrando, e a `carga` de empuxo do gerador só diz o eixo, não o sentido.
- **Motor mais largo que a fuselagem** [escolha]: se o lugar dele corta o corpo de lado a lado e sobra ponta à frente, o plano recusa e diz a que distância do começo. Se ele vai até sair pelo nariz, fica o nariz aberto e o plano aceita.
- **Motor:** até 15° do eixo da fuselagem; precisa deixar 2 mm para o batente em toda a volta.
- **Placa menor para passar pela luva (`recuo`, B10a-4, 28/12/2026):** calculado depois dos cortes, em `amparo/placa.ts`. Se a placa não passa por trás, encolhe por lado o que falta + a folga, e o batente sobe o mesmo tanto (tubo de Ø100: 0,8 + 0,3 = 1,1 mm; batente de 3,1), com aviso para centrar ao colar. Passando com menos que a folga, fica como está, com aviso. Sem corte atrás, não encolhe. Depois do corte a luva é medida reta (`contornoDoTunel`).
- **Teto do recuo: 5 mm por lado** (escolha da central, B10a-5; `REGRAS_PLACA.recuoMaximo`). Acima, com corte automático ele procura outro lugar (item seguinte); com corte à mão recusa, diz a causa e de onde a onde o corte de trás serve (§5.9).
- **O corte automático procura lugar para a placa (B10a-6, 28/12/2026):** só na fuselagem com motor, sem corte à mão, e só quando alguma placa seria recusada ou encolheria; a regra está na §5.9. Os cortes refeitos por qualquer amparo também fogem da junta da asa (`PlanoDaParte.evitar`, que `planoDaFuselagemComJunta` preenche): antes disso eles podiam voltar para cima dela.
- **Conferido de novo com o recuo:** motor na frente e furos contra o batente mais alto; motor atrás contra a saia (folga + recuo + 1,8 mm; vale também sem recuo); rampa do batente a 12 mm + folga do corte da frente, que muda de lugar ou, feito à mão, recusa o amparo.
- **Ligação automática na fuselagem:** o mais perto entre duas cavernas (uma de cada lado, a até meio passo) e a pele. **Na asa:** duas nervuras paralelas vizinhas ou o tubo, a até meio passo; só então a pele, com aviso. A nervura da fuselagem não conta: é uma faixa junto da pele.
- **Caverna é só o anel:** a distância vai até o material dela, e não até o plano.
- **Treliça:** a pele só vale dentro de um quadro; fora dele, recusa.
- **Faixa sem corte:** do berço, do componente e das pernas até a caverna; o corte fica a 17 mm dela. Corte à mão perto demais recusa o amparo, e não o corte. Sem lugar para cortar, sai o componente que impede, com o motivo.
- **Furo:** com rosca, nominal + 0,3 mm; **sem rosca** (aba do servo), o Ø da ficha, para parafuso passante com porca. O parafuso do próprio servo não morde nesse furo: `AjusteAmparo` ganhou `furo` (Ø digitado), e um aviso explica.
- **Inserto:** `AjusteAmparo` ganhou `inserto` (diâmetro e profundidade); sem ele, recusa e oferece porca.
- **Parede em volta do furo:** menos de 2 filetes (0,9 mm) recusa; menos de 4 avisa.
- **Outros valores:** berço de 6 mm sob a aba, fundo de 4 filetes, vão de 3 mm sob o ESC, saia de 8 mm, folga do receptor de 1 mm.
- **Fichas reais (28/12/2026), num só lugar da fuselagem do convencional:** 7 ESCs e 7 baterias passam; dos 12 servos, 5 são recusados por parede fina com o furo da aba e 3 por falta de medida; 6 motores param na falta do diâmetro livre atrás e 6 não têm forma; 6 dos 7 receptores, na falta do lado dos conectores.
- **Fora da B9:** nacele (recusada, B13) e a asa além do plano do servo e das bandejas.

### 5.9 Como ficou a B10a (parede de fogo, 28/12/2026)

`src/aeronave/estrutura/amparo/motor.ts`, sobre `malha.ts` e `fuselagem.ts`; as medidas vêm do plano. Todas são **[escolha]**. O que a B11 chama:

```ts
const { paredes, falhas } = malhasDosMotores(oficina, geral, { ...plano, cortes, partes }, amparos); // cortes, partes e amparos: de planejarAmparos
corpo = comBatente(oficina, corpo, paredes[0]);   // (corpo − abrir) ∪ batente; depois, cortar em partes
// parede: { placa, batente, abrir, deitar, mesa, avisos }; quem chama libera placa, batente e abrir
```

- **Placa:** peça à parte, no lugar dela; `deitar` a leva para a mesa, com a face do nariz em Z = 0 e a saia e as nervuras para cima, sempre do lado da cauda. Saia e nervuras de 4 filetes, com raio de 2 mm na raiz; 4, 8 ou 12 nervuras, com ponta em rampa.
- **Furos:** redondos, porque ficam em pé na impressão: nenhum pede a gota. Atrás de cada um, lugar para porca e arruela (2 × Ø + 1,5). O fundo do furo do inserto sai em ponte.
- **Passagens de fio e ar:** a ficha não traz medida; até quatro furos de 4 a 12 mm, o maior que couber entre as nervuras. Sem lugar, avisa.
- **Batente:** encosto de 2 mm de comprimento por 2 de altura (mais o recuo) e rampa de 1,4 × altura para o lado do nariz, mais comprida com o motor inclinado, para não passar de 45°.
- **`abrir`:** lugar do motor e caminho da placa até o fim da parte impressa. As nervuras da fuselagem têm 5 mm de altura e fechariam a passagem: saem dali, com aviso. Isto tira reforço atrás da placa.
- **Placa que não entra por trás encolhe (B10a-4 e B10a-5, 28/12/2026):** a luva da emenda, colada nesta parte, é mais estreita que a placa. Ela encolhe por lado o que falta + a folga e o batente sobe o mesmo tanto.
  - **Conta do tubo de Ø100** (parede 0,9, folga 0,3): a luva deixa 50 − 0,9 − 0,2 − 0,9 = 48,0 de raio e a placa teria 48,8; recuo 0,8 + 0,3 = **1,1 mm**, placa de Ø95,4, batente de **3,1 mm** com rampa de 4,34. Entre a placa e a pele ficam 1,4 mm (folga + recuo): ela não se centra sozinha e cola na face do batente, em que pega 1,7 mm.
  - **Fuselagem que afina:** soma-se o que ela perde de raio da placa ao fim da luva. Cone que perde 1/30 mm por mm: (corte + 12 − começo da placa) ÷ 30 + 1,1.
  - **Teto de 5 mm por lado** [escolha da central]: batente mais alto que 7 mm come o espaço do motor. Acima disso recusa, diz a causa e sugere trazer o corte de trás para perto da placa ou levar o motor.
  - **Busca do corte (B10a-6, `procurarCortes` em `plano.ts` e `cortarPeloCusto` em `cortes.ts`):** com o mesmo número de partes, escolhe os cortes com menos placas recusadas; depois, com o menor encolhimento somado (em passos de 0,1 mm); no empate, as partes mais iguais. Todos respeitam a impressora, as cavernas, a faixa dos amparos, a rampa do batente e a junta da asa. Se não há ganho, os cortes ficam como estavam.
    - **Mais partes** só quando sem isso alguma placa, ou um amparo no caminho dela (§5.11), seria recusada: uma por motor, no máximo, com aviso.
    - **Parte mais curta:** vale a regra que já existia, 17 mm entre cortes e das pontas (luva + 5).
    - **Sem lugar:** a recusa diz o melhor lugar achado e quanto a placa encolheria ali. **Corte à mão** nunca muda; a recusa diz de onde a onde ele serve, ou que falta mais um corte.
    - **Motor na última parte** continua como era: sem corte atrás, a placa não tem por onde entrar, e só a malha avisa. A busca nunca leva um motor para lá.
    - **Tempo no computador:** 0,2 a 0,4 s por motor, só quando a busca roda. O recuo é medido por amostra e o corte escolhido é conferido pela conta exata.

    | Motor a 60 mm, menos onde diz outro (P1S) | Antes: cortes; recuo | Depois: cortes; recuo; partes |
    |---|---|---|
    | Cone de Ø100 a Ø60 em 600 mm | 200 e 400; recusado (6,2) | 134 e 362; 3,97; 3 |
    | O mesmo na Kobra 3 | 200 e 400; recusado (6,2) | 113 e 351; 3,27; 3 |
    | O mesmo, corpo atrás, motor a 300 | 200 e 400; 4,95 | 181 e 362; 3,69; 3 |
    | O mesmo, dois motores (60 e 280) | 200 e 400; os dois recusados | 134 e 360; 3,97 e 4,29; 3 |
    | Ø100 a Ø30 | 200 e 400; recusado | 89, 259 e 429; 3,49; 4, com aviso |
    | Ø100 a Ø30, corpo atrás, motor a 300 | recusado | recusado: o melhor, a 353, daria 5,1 |
    | Tubo de Ø100 | 200 e 400; 1,10 | igual |
  - **Película no plano do corte (B10a-6 e B11b):** `abrir` acabava no plano do corte e, em cerca de metade dos lugares, deixava ali nervura de espessura zero, fechando a passagem da placa. Agora passa 1 mm dele, que a luva já limpa na parte seguinte, sempre que há corte atrás. Na B10a-6 valia só quando a placa encolhia; a B11b estendeu à que passa inteira, medido na malha (caixote que engorda, corte a 144: a película fechava o caminho; agora sai livre).
  - **Passa com menos que a folga:** não encolhe, só avisa que talvez precise lixar.
  - **O aviso diz a causa:** a luva da emenda ou a fuselagem que afina.
  - **Motor atrás da placa que come a saia é recusado, mesmo sem recuo:** a saia pede folga + recuo + 1,8 mm entre o corpo e a pele. Ø95 em tubo de Ø100 antes era aceito; com emenda atrás, Ø92 já não cabe e Ø90 cabe.
  - **Sem corte atrás:** não encolhe; a malha avisa que a placa não tem por onde entrar.
  - **Conferido na malha:** em tubo, tubo a 15°, folga de 0,6, caixote e cone logo abaixo do teto, e nos cortes que a busca achou (P1S, Kobra 3, uma parte a mais, dois motores, com a junta da asa), o volume varrido pela placa até sair da parte cortada não toca em nada, e o menor vão é a folga pedida (±0,02 mm). Sem recuo, placa e batente saem iguais aos de antes dele; a abertura passa 1 mm do corte (item da película).
- **Recusa:** folga acima de 1 mm (a placa pegaria menos de 1 mm do batente), recuo acima de 5 mm, seção pequena para a saia, placa maior que a mesa, malha aberta ou em pedaços.
- **Fichas reais:** nenhuma passa no plano hoje. As 6 da Scorpion geram placa e batente com o diâmetro livre atrás inventado só no teste.

### 5.10 Como ficou a B10b (28/12/2026)

`src/aeronave/estrutura/amparo/{pernas,bandejas,servo}.ts`: as malhas das bandejas, do receptor e do berço **na fuselagem**. Falta ligar ao recurso (B11); nada foi impresso. (A B10a, da parede de fogo, tem item próprio.)

**O que a B11 chama:** `malhasDasBandejasEBercos(k, plano, r)` → `{ malhas, falhas }`, com `r` = o resultado de `planejarAmparos`. Parede de fogo e nacele passam caladas. Por malha: `corpo` (a unir à parte inteira), `vazio` (o componente com a folga, a subtrair **depois** de unir todos) e `avisos`; `corpo` e `vazio` são de quem chama, que libera. Depois, `partesDaFuselagem` com os `cortes` e `partes` de `r`. A falha de um traz o motivo e não derruba os outros.

Todas são **[escolha]**, a ensaiar:

- **Perna:** duas almas com a parede do amparo e, do lado do nariz (a mesa), uma placa em rampa de altura × 1,4 com o dobro dela; aberta para a cauda. Para os lados, as rampas se encontram no meio da base. Corre pela pele em toda a base e é aparada na pele de fora.
- **Ligação à caverna:** a mesma perna, prolongada junto da pele até as duas cavernas. Ela também se prende à pele no caminho.
- **A rampa sai da faixa sem corte do plano** (§5.8), para o lado do nariz. Ela para a 17 mm do corte anterior; sem lugar, encurta e avisa que precisa de suporte.
- **Bateria:** batente, com rampa na frente, e bordas de 3 mm. Cabo do lado do batente abre um rasgo nele, com aviso. **ESC:** três nervuras sobre o fundo, bordas só nas laterais, ar de ponta a ponta. **Receptor:** borda de 3 mm (ou 1/4 da altura), aberta nos conectores e na antena.
- **Cinta:** de 20, 12 ou 8 mm pelo comprimento do componente, duas a partir de 60 mm. Dá a volta por baixo da base, por janelas de 3 mm nas almas; avisa se a pele não deixa.
- **Servo:** a base do plano vazada pelo corpo. O canal do fio (2 mm, largura de 4 ou mais) procura lugar longe dos furos; sem lugar, avisa. **Rasgo aberto:** a base ganha material em volta do furo, até 4 filetes, e passa um pouco da base do plano. **Servo que assenta na lateral:** laje e dois montantes em pé; entre a aba e o montante fica a folga do plano (0,3 mm).
- **Suporte:** o que fica em ponte ou em balanço na impressão em pé é medido e, acima de 60 mm², avisado. Bandeja com o componente do lado do nariz é o pior caso.
- **Recusas:** perna que não chega à pele (quase sempre porque o componente a atravessa) e amparo em pedaços soltos. Uma rampa no lugar de outro componente **com amparo** é recortada, com aviso.
- **Fora da B10b:** tampa na pele (só o aviso do plano), furo em gota, trilho para ajustar o centro de massa, coluna de parafuso mais larga que a base e a asa (B13).

### 5.11 Como ficou a B11a (28/12/2026)

O amparo ligado à estrutura, no kernel e **sem tela**: a parte da fuselagem sai do `gerar` com batente, bandejas e berços já unidos, vãos abertos e cortes longe deles. `src/aeronave/estrutura/amparo/doDocumento.ts` (quais componentes, em que parte, o que entra na chave), `amparo/unir.ts` (a ordem na malha) e `src/kernel/estrutura.ts`. Nada foi impresso nem medido no tablet.

**Contrato para a B12:**

- **Ligar:** passar `doc.fichas` no 4º campo: `kernel.regenerar(ativas(), planificado, previa, doc.fichas)`. Sem ele, nenhum componente conta e tudo sai como antes. É o que a tela de hoje faz.
- **Resultado, por parte:** `ParteDaEstrutura.amparos` = `{ componente, lado, nome, estado: "pronto" | "recusado", motivo?, tipo?, numero?, avisos }`; `numero` é a peça impressa em que ele está. O componente que não está em parte nenhuma vem em `ResultadoEstrutura.amparosSemParte`. Os motivos também chegam aos avisos do recurso Estrutura.
- **Placa da parede de fogo:** peça a mais em `pecas`, com `placa: { componente, lado, nome }`, STL já deitado, e conta na massa. `nomeDaPeca` já dá o nome dela.
- **Ajustes à mão:** `EstruturaDaParte.amparos` (§5.1), lidos do arquivo com o que veio torto fora.
- **Durante a geração:** `retratoDaGeracao` não olha os componentes. Mover um deles nessa hora não cancela: a parte termina e aparece desatualizada.

**Escolhas [escolha]:**

- **Só fuselagem em casca.** Na asa o componente é recusado com o motivo (B13) e não entra na chave dela. **Treliça:** a fuselagem em treliça ainda não é gerada (E3b), e a recusa dela vale antes. Quem fizer a E3b encontra em `unir.ts` uma segunda recusa, a trocar por quadros e janelas refeitos com os cortes novos (§5.8).
- **Em que parte entra:** a parte a que o componente está preso. Sem ela, ou para o espelho, a que contém o assento, com a fuselagem antes da asa. Parte com cópia do outro lado: o amparo é feito uma vez e a cópia já o leva.
- **Ordem na malha:** inteira → abre o lugar do motor e o caminho da placa → une batentes, bandejas e berços → subtrai os componentes → corta. Apara solta de até 50 mm³ sai. Subtrair depois de unir é garantia: hoje a B10b já recorta cada amparo no lugar dos outros, e a ordem contrária daria a mesma peça.
- **Nada no caminho da placa:** ela entra por trás, reta. Bandeja, berço ou outra parede de fogo atrás dela **na mesma peça impressa** é recusado na malha.
- **O corte automático procura lugar entre os dois (B11b, `noCaminho` em `plano.ts`):** cada amparo que fecharia o caminho pesa na busca da §5.9 como uma placa recusada. Uma parte a mais por motor, no máximo, com aviso, e só se houver menos recusas. Vale também para dois motores que se fecham.
  - **Precisa de 34 mm livres** entre a faixa do motor (com o corpo dele, se fica atrás da placa) e a do amparo: 17 de cada lado do corte. Com menos, os cortes ficam como estavam e a recusa diz quanto afastar.
  - **Sem lugar** (impressora, cavernas, junta da asa, placa): recusa, dizendo entre que medidas procurou. **Corte à mão** nunca muda; a recusa diz entre que medidas cortar.
  - **Em cone, com o amparo perto demais,** quem é recusado pode ser o motor, e não a bateria: o corte de trás fica longe e a placa teria de encolher acima do teto.
- **Quem é recusado na malha deixa de empurrar os cortes:** a parte é refeita como se ele não estivesse lá.
- **Amparo que estraga a peça** (malha aberta, pedaço solto, pane): refaz sem os suspeitos, depois sem cada um, e recusa só o culpado. Se a peça continua ruim sem eles, o defeito é dela, e eles ficam.
- **Desatualiza (§5.4):** posição na parte, forma do apoio, medida que falta, ajuste, ligar ou desligar. **Não desatualiza:** peso, nome, fontes, ordem na árvore, mover a parte com o componente preso a ela, componente sem amparo.
- **Aviso com o nome de outro componente** (choque entre dois) guarda o nome de quando a parte foi gerada.

**Desempenho:** a última fuselagem inteira, antes do amparo, fica guardada. Mexer no componente não refaz oco nem nervuras, perto de metade do tempo (1,3 de 2,8 s na fuselagem do convencional de 1,2 m, em Node). Mexer só em componentes vai ao Worker como `reconferir`, que compara chaves e devolve as estruturas; a peça não é reconstruída.

**Conferido** em `scripts/teste-amparo-estrutura.ts`, no STL relido, com fichas fictícias num tubo de Ø100: motor, bateria, ESC, receptor e servo dos dois lados na mesma fuselagem.

**Falta:** a tela (B12); a junta da asa, que é etapa própria (o lugar dela está marcado em `calcular`); medir no tablet; imprimir.

## 6. Entrega em WJPDM_ENTRADA

- **O que vai:** um `.wjcad` por registro **conferido** da 1ª leva, sólido e editável, com variáveis nomeadas (`Comprimento`, `EntreFuros`…), feito pela saída 2 da receita e seguindo [modelagem-wjcad.md](modelagem-wjcad.md).
- **Nome:** `<Categoria> <Fabricante> <Modelo>.wjcad`, sem `/ : * ? " < > |`; polegada vira `pol`. Ex. de forma: `Helice Fabricante 10x6 pol 2 pas.wjcad`. Mesmo nome de outra revisão ganha ` rev2`.
- **Pastas:** `WJPDM_ENTRADA/Componentes aeromodelo/<Categoria>/`, criada pela central [escolha].
- **Propriedades:** fabricante, modelo, código, massa, `id` do registro, revisão, fontes com data e a lista das medidas "≈". Sem peso, a propriedade fica vazia.
- **Índice:** `LEIA-ME componentes AAAA-MM-DD.csv` com arquivo, medidas, fontes e pendências.
- **Limite da autorização:** só a central grava, **só arquivos novos**. Já existe com esse nome: não grava e relata. Não apaga nem altera nada.
- O Johann importa por **WJPDM › Importar arquivos…**. Para usar na Aeronave não precisa importar nada: a base já está no app.
- **Não entra no repositório** nenhum `.wjcad` gerado; entram o gerador e o teste.

## 7. Fatias

Cada uma até ~150 mil tokens, com `pnpm check && pnpm teste && pnpm build`. Teste novo entra no `pnpm teste` e no mapa.

| Fatia | Conteúdo e arquivos | Modelo | Depende | Aceite e teste |
|---|---|---|---|---|
| **B1** (entregue, §1.5) | Contrato, campos, unidades, conferência e busca: `src/componentes/{tipos,campos,unidades,base}.ts` | Opus | **nada** | todos os parâmetros do pedido em `CAMPOS`; recusa `id` repetido, valor sem fonte, torque sem tensão; ida e volta de unidades; `scripts/teste-componentes-base.ts` |
| **B2a** (entregue) | Receita → malha e fichas de exemplo do teste: `src/componentes/{receita,malha}.ts` | Opus | B1 | malha fechada, volume contra a conta, furo no lugar; `teste-componentes-malha.ts` |
| **B2b** (entregue, §2.4) | Servo, motor, hélice: `src/componentes/geradores/{servo,motorEletrico,helice,medidas}.ts` | Opus | B2a | medidas da ficha a 0,01 mm, simetria em Z, teto de triângulos, falta de medida diz qual; `teste-geradores-1.ts` |
| **B2c** (entregue) | ESC, bateria, receptor, braço, horn: arquivos próprios em `geradores/` | Opus | B2a | o mesmo; `teste-geradores-2.ts` |
| **B3a–h** | Dados, um arquivo por categoria: `src/componentes/dados/<categoria>.json` | Sonnet | B1 e a conferência de fontes e licenças | cada valor com fonte, data e tipo; amostra de 10 % relida por outra conversa; teste da B1 verde |
| **B4** (entregue, §1.7) | Posição, espelho, massa, colisão, fora da casca: `src/componentes/{lugar,avisos}.ts` | Opus | B1 | espelho = matriz, sinal dos giros, caixas giradas contra casos à mão, massa ausente não soma; `teste-componentes-lugar.ts` |
| **B5** (entregue, §3.7) | Recurso no documento: `src/model.ts`, `src/kernel/{regenerar,cliente}.ts`, `src/componentes/{recurso,edicao}.ts`, `src/aeronave/{grupo,edicao}.ts`, ícone e rótulo | Opus | B1, B4 e **E6b mesclada** | salvar e abrir, arquivo antigo igual, campo torto lido, kernel com a mesma malha com e sem componentes; `teste-componentes-recurso.ts` |
| **B6** (entregue, §1.6) | Tela da base, módulo isolado: `src/ui/painelComponentes.ts` e `.css` | Sonnet | B1 | buscar, filtrar, comparar, ficha e editar próprio em 1280×800, celular e computador; `roteiro-componentes.cjs` |
| **B7a** (B7a-1 entregue, §3.7) | Ligação: `src/main.ts`, `src/viewport.ts`, `src/ui/{arrasteAeronave,camadaComponentes}.ts` | Opus | B2b, B2c, B5, B6; **em fila com a E7** | pôr, mover, copiar, espelhar, excluir, desfazer; 60 componentes; tempo no tablet registrado |
| **B7b** | Anel de giro, massa no painel, avisos na árvore, CSV e JSON, fichas no cofre | Sonnet | B7a | roteiro no tablet |
| **B8** | `.wjcad` pela receita e índice: `src/componentes/documento.ts`, `scripts/gerar-componentes.ts` | Opus | B2b, B2c, B3 | sólido válido no kernel, volume = malha a 1 %, reabre; a central grava |
| **B9** (entregue, §5.8) | Plano do amparo, conta pura: `src/aeronave/estrutura/amparo/{tipos,plano,regras}.ts` | Opus | B2a, B4 | candidato de ligação, faixa proibida de corte, recusas; `teste-amparo-plano.ts` |
| **B10a** | Malha da parede de fogo: `amparo/motor.ts` | Opus | B9 | 1 pedaço, fechada, furos, balanço ≤ 1 %, cabe na mesa |
| **B10b** (entregue, §5.10) | Malha das bandejas, do receptor e do berço na fuselagem: `amparo/{pernas,bandejas,servo}.ts` | Opus | B9 | o mesmo, com retirada livre |
| **B11** (B11a entregue, §5.11) | Amparo na estrutura: `src/kernel/estrutura.ts`, `estrutura/{tipos,partes,cortes}.ts`, `src/model.ts` | Opus | E6b, B5, B10a, B10b | mover o servo refaz só aquela parte; falha isolada; STL relido fechado |
| **B12** | Tela do amparo: `src/ui/painelAmparo.ts`, `src/main.ts` | Sonnet | B11, B7a, E7 | gerar, ajustar e atualizar no tablet |
| **B13** | Berço e nacele na asa: `amparo/{servoAsa,nacele}.ts` | Opus | **E5**, B11 | asa com aileron, servo e haste sem tocar a móvel |
| **B14** | Combustão e turbinas: 2 geradores e dados | Opus, Sonnet | B8 | como B2 e B3; consumo sempre com condição |
| **B15** | Compatibilidade e cinemática servo–braço–haste–horn: `src/componentes/cinematica.ts` | Opus | B7b | mecanismo de 4 barras contra solução à parte; pontos de travamento |
| **B16** | Dimensionamento: propulsão, autonomia, servo | Opus | B15 | cada resultado com hipóteses; sem dado suficiente, diz isso |

**Podem começar já, sem esperar a E6:** B1; logo depois, em paralelo, **B2a, B4, B6 e B3** (esta com as fontes conferidas); em seguida **B2b, B2c e B9** em paralelo, e depois B10a e B10b.
**Sem tocar os mesmos arquivos:** as fatias paralelas acima. Todas acrescentam linha em `package.json` e no mapa: edição pontual, e a central junta.
**Em fila** (`src/model.ts`, `src/main.ts`, `src/kernel/regenerar.ts`): E6b → B5 → E7 → B7a → B11 → B12. A E5 roda em paralelo até a B13.
**Primeira entrega útil para o Johann:** B7a, com uma dezena de fichas conferidas por categoria. **Primeira com impressão:** B12.

**Peça de teste antes de confiar no amparo:** berço de um servo e parede de fogo de um motor que o Johann tenha, impressos na P1S e na Kobra 3.

## 8. Riscos e onde discordo do pedido

| Pedido | Posição | Motivo |
|---|---|---|
| PostgreSQL, Supabase, Next.js, Python | Não usar | O app é estático e offline; servidor traz custo, login e tela parada sem rede. As 26 tabelas viram um contrato e JSON por categoria |
| "Todas as combinações de hélices dos catálogos" | Crescer por uso | São milhares, lidas à mão. Começar pelo que ele usa; o que faltar entra como ficha própria |
| Todos os parâmetros listados | Campos existem, vazios quando faltar | Obrigar o preenchimento empurraria para inventar |
| Histórico completo, duplicados, validação | Sim, mas no próprio registro | O Git já guarda toda mudança; tela de administração não ajuda a voar |
| Amparo "já com os reforços necessários" | Reforço geométrico, sem promessa | Sem ensaio não há como dizer que basta |
| Amparo na asa já | Depois da E5 | A estrutura recusa a asa com superfície móvel |
| Nome de fabricante na tela | **Resolvido (27/12/2026)** | Vale a recomendada: só como dado da ficha, sem logo nem cor de marca; registrado em `regras.md` §2 |

| Risco | O que fazer |
|---|---|
| Dado errado vira furo errado | Selo e fonte por medida; "≈" nunca vira furo; medir o servo real antes de imprimir |
| Levantamento manual atrasa tudo | Tela e geradores não esperam a B3; lote pequeno por categoria |
| Uma parte com muitos amparos fica lenta | Guardar a parte antes do amparo; medir na B11, no tablet |
| Amparo perto da ponta fina ou do corte | Recusa com o motivo e distância mínima |
| Caixa acusa colisão que não existe | Texto "podem se tocar" e invasão em mm |
| Fatias da estrutura e desta base no mesmo arquivo | A fila acima; `amparo/` em pasta própria |
| Componente ausente na Montagem | Dizer na tela; usar o `.wjcad` do cofre |

**Não verificado aqui:** fontes, licenças e medidas de produto; desempenho e memória no tablet; se mudar só componentes dispara reconstrução; tipo de arquivo da ficha no cofre; qualquer impressão ou resistência.

## 9. Conjunto de comando: servo, braço, haste e horn (B15a, 28/12/2026)

Só o motor, em `src/componentes/comando/` (não em `cinematica.ts`, como a §7 previa). Conta pura; falta a tela, o recurso no documento e o berço. Nada foi impresso nem ensaiado.

**Contrato.** `ConjuntoComando` (`tipos.ts`) guarda só ajustes, em mm e graus, relativos à asa e à dobradiça. O lugar vem de `servo.s` e `servo.corda`: mudar os dois leva as quatro peças, e os ajustes de cada uma ficam.

| Chamada | O que faz |
|---|---|
| `comandoPadrao(superficie, ficha, s, montagem)` | conjunto novo, em pé ou deitado |
| `peleDaAsa(envoltoria)` | a pele que todas as outras pedem |
| `montarConjunto(pele, sup, c, fichas)` | lugar das peças, horn pronto, cinemática, `apoio` e `avisos`; medida impossível lança `ErroComando` com o texto da tela |
| `moverServo(pele, sup, c, { x, s }, fichas)` | arraste: conjunto novo, preso ao vão da móvel naquela posição da corda; se o horn não cabe em lugar nenhum, devolve o próprio `c` |
| `limitesDoArraste(pele, sup, c, fichas)` | de onde a onde `servo.s` anda, na corda atual; `null` = não cabe |
| `em(g)` · `naDeflexao(d)` (do resultado) | lugar das quatro peças com o servo em `g`° ou a móvel em `d`°; `null` = travado ou não alcança |
| `naAsa` · `malhaNaAsa` | do sistema das contas para o da asa, também na metade −Z e na deriva |

- **O limite é o da montagem:** os dois passam por `posicionar` e `colocarHorn`. Uma conta aproximada, sem o ajuste do braço nem a altura do furo, deixava o horn sair do aileron com o servo deitado.
- **O limite só garante o horn.** Servo perto demais da dobradiça ainda é recusado por `montarConjunto` ("Sobram só … mm"): a tela mostra o texto e mantém a última posição boa.
- **Horn:** `horn.malha` é a malha fechada para a tela; `horn.base` e `horn.placa` são as medidas para o kernel refazer o sólido e fundir na móvel.
- **Só superfície articulada** (aileron, flap simples, profundor, leme).

**Padrões e limites, todos [escolha]** (sem fonte de fabricante). A lista completa dos campos é `CAMPOS_COMANDO`.

| Item | Valor |
|---|---|
| Servo | 35 % da corda, por baixo; deitado, 1 mm para dentro da pele; curso ±45° |
| Braço sem ficha | furo a 12 mm em pé e a 16 mm deitado |
| Haste | Ø1,5 mm, garfo nas pontas, comprimento que alinha a móvel |
| Horn | furo a 14 mm da dobradiça, 3 furos de 1,6 mm a cada 2,5 mm, placa de 2 mm; base de 12 × 8 × 1 mm que entra 1 mm na móvel |
| Móvel | ±20° pedidos |
| Avisos (`LIMITES`) | transmissão menor que 40°; haste a menos de 1 mm da pele; menos de 1 mm de asa atrás do servo; desvio da haste acima de 10° (dobra em Z), 12° (garfo) e 25° (rótula) |
| Recusa | horn a menos de 1 mm da lateral da móvel, além da folga dela; base além de 90 % da móvel |
| Sobra no limite do arraste | 0,1 mm, para o número arredondado na tela ainda caber |

**Para o berço (B13):** o campo `apoio` traz `pele` (ponto do encaixe e perpendicular para fora), `fixacao` (cada furo da ficha: ponto, direção, diâmetro e vão até a pele; vazio com o servo deitado), `varredura` (caminho do furo do braço, a deixar livre), `carga` (força na haste por N·m do servo, parado) e `sobra` (mm de asa atrás do servo). O corpo vem de `receitas.servo.apoio`, no lugar `em(0).servo`.

**O que falta no documento (`src/model.ts`):** guardar `ConjuntoComando` preso à asa, com a ficha do servo e a do braço em `Documento.fichas`; dizer se vale para a outra metade; e fundir o horn na móvel antes da deflexão, em `src/kernel/regenerar.ts`.

**O que falta na tela:** arraste com o dedo ou a caneta chamando `moverServo`; painel com `CAMPOS_COMANDO`; avisos; e um controle que mexe o comando por `em(g)`.
