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
