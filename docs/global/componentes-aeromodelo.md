# Componentes de aeromodelo: base, geradores, posição e amparo

> Especificação de 27/12/2026. Pedido do Johann em [pedidos/base-componentes-aeromodelo.md](pedidos/base-componentes-aeromodelo.md). Só documento: **nada daqui foi programado, medido no tablet nem impresso.**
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

export type Condicao = Partial<Record<"tensao" | "corrente" | "rotacao" | "velocidade" | "temperatura" | "celulas", number>> & { helice?: string };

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

## 2. Geradores

### 2.1 Uma receita, duas saídas

```ts
type Primitiva =
  | { tipo: "caixa"; centro: V3; meia: V3; raio?: number }
  | { tipo: "cilindro"; de: V3; ate: V3; raio: number }
  | { tipo: "revolucao"; eixo: "x" | "y"; perfil: [number, number][] }
  | { tipo: "extrusao"; contorno: [number, number][]; furos?: [number, number][][]; eixo: "x" | "y"; de: number; ate: number }
  | { tipo: "pa"; raio: number; passo: number; cordas: [number, number][]; angulo: number };
interface Receita { pecas: { nome: string; cor: number; p: Primitiva; ilustrativa?: true }[]; apoio: Apoio; centroDeMassa: V3 }
type Gerador = (r: Registro) => Receita | { falta: string[] };
```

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

- **Um recurso por componente**, sem limite. Dez servos iguais = dez recursos e uma ficha. Excluir o último que usa uma ficha remove a ficha ao salvar.
- **Árvore:** dentro da Aeronave, pasta "Componentes", agrupada por categoria.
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
- **No kernel:** `regenerar.ts` só ignora o tipo `componente`. A conferir na B5: se mudar só componentes ainda dispara reconstrução; se sim, evitar em `main.ts`.

### 3.3 Posição livre

- **X, Y, Z em mm e giros em X, Y, Z em graus**, aplicados nessa ordem sobre eixos fixos (R = Rz · Ry · Rx), a ordem de `k.placa` da malha da estrutura.
- **Armadilha de sinal:** o `giro` das partes (`src/kernel/pose.ts`) leva +Z para +Y, o contrário da regra da mão direita em X. O componente usa a mão direita nos três [escolha]. O painel desenha a seta do sentido, e um teste fixa os dois.
- **Preso a uma parte (`em`):** ao soltar numa asa ou fuselagem, o componente fica preso a ela e a acompanha; "Soltar da parte" converte a posição sem mover [escolha]. Excluir a parte também converte, com aviso.
- **Arrastar:** `ligarArrasteAeronave` já move partes por vista alinhada, passo e encaixe no zero; ganha o componente como mais uma parte arrastável. Só caneta e mouse; o dedo gira a vista. Giro por número, botões de ±90° e anel de giro na vista (o anel na B7b).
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
