# Trem de pouso na Aeronave (TP0)

> **RASCUNHO (28/12/2026).** Estrutura, contrato, painel e fatias prontos. **Nenhum limite de critério tem fonte ainda** (§3.2): a rede da sessão
> só libera uma lista curta de sites, e nenhum dos documentos de projeto de trem achados está nela. Lido na fonte: só três dados de exemplo (§3.3).
> Nada em `src/`. Depende do CG/CP (CG1 a CG3, `docs/global/passagem-central-55.md`).

## 1. Pedido do Johann (textual)

> "desenvolver trens de pouso, sejam eles fixos ou retráteis, aerodinâmicos, com mecanismos ou não, o seu design, amparo estrutural e posição"
> "HAJA COMO UM ENGENHEIRO AERONÁUTICO E ME DÊ FUNÇÕES A ALTURA PARA EU USAR EM MEU MODELO."

## 2. Configurações

| `arranjo` | Apoios | Nota |
|---|---|---|
| `triciclo` | roda do nariz + 2 principais atrás do CG | |
| `convencional` | 2 principais à frente do CG + bequilha | |
| `monociclo` | 1 roda + apoios de ponta de asa | |
| `patim` | patim de barriga, sem roda | protege a hélice e a pele |

Perna: `arame` (dobrado), `lamina` (arco chato), `perna` (haste, com ou sem mola). Cada uma fixa ou retrátil (lâmina: só fixa **[escolha]**).

## 3. Critérios

### 3.1 Contas (geometria e estática, dedução própria; sistema: X para trás, Y para cima, Z envergadura)

Solo = plano pelos pontos mais baixos das rodas, com a compressão estática. Toda conta sai **duas vezes: CG recolhido e estendido**, e vale a pior.

- **Carga no nariz:** `fn = (xm − xcg) / (xm − xn)` (xm = eixo principal, xn = eixo do nariz). Na bequilha: `fc = (xcg − xm) / (xc − xm)`.
- **Tombamento para trás:** `β = atan((xm − xcg) / hcg)`, em graus (hcg = altura do CG ao solo).
- **Tombamento lateral:** `d` = distância em planta do CG à reta roda do nariz → roda principal; `Ψ = atan(hcg / d)`, em graus. Menor é melhor.
- **Toque de cauda:** para cada ponto baixo da cauda, `θ = atan((y − ysolo) / (x − xm))`; vale o menor, em graus. Na asa voadora de cauda longa, mostrar o ponto que toca.
- **Folga da hélice:** `altura do eixo sobre o solo − D/2`, em mm; repetir com a perna toda comprimida e a atitude de nariz baixo.
- **Fator de carga no pouso:** força de pico nas rodas / peso.
- **Energia:** `E = ½·m·V²` (V = velocidade de descida), mais o trabalho do peso menos a sustentação ao longo do curso; perna: `F_pico = E / (η·curso)`.
- **Arame/lâmina em balanço:** flecha e tensão por viga; conferir a fórmula contra fonte antes de codificar.

### 3.2 Limites e valores

| Item | Valor / faixa | Fonte |
|---|---|---|
| Fração de carga no nariz | sem fonte | |
| β mínimo (e relação com o ângulo de rotação) | sem fonte | |
| Ψ máximo | sem fonte | |
| θ mínimo × ângulo de decolagem/toque | sem fonte | |
| Folga da hélice | sem fonte | |
| Velocidade de descida | sem fonte | |
| Fator de carga | sem fonte | |
| Eficiência η (arame, lâmina, mola, óleo) | sem fonte | |
| Diâmetro de roda, grama e asfalto | sem fonte de critério (dois exemplos no §3.3) | |
| Avanço (trail) e ângulo do eixo contra a trepidação | sem fonte | |
| Admissível do arame, lâmina | sem fonte: campo digitado, sem valor de fábrica (como na longarina) | |
| Arrasto de roda, carenagem e perna | sem fonte | |

Enquanto "sem fonte": o app calcula e mostra o número, **sem julgar**; o campo de limite fica vazio e editável. Limite adotado de aeronave tripulada
aparece na tela com a origem e **[escolha]** na adaptação.

### 3.3 Lido na fonte (28/12/2026): exemplos de **aeromodelo**, não são critério

Manuais de montagem de dois modelos triciclo, texto extraído do PDF. Endereço comum:
`https://www.horizonhobby.com/on/demandware.static/Sites-horizon-us-Site/Sites-horizon-master/default/Manuals/`

| Dado | Documento e página | Trecho |
|---|---|---|
| Massa 2,49 a 2,72 kg | Arrow .40 ARF, p. 1, [`HAN2625-manual.pdf`](https://www.horizonhobby.com/on/demandware.static/Sites-horizon-us-Site/Sites-horizon-master/default/Manuals/HAN2625-manual.pdf) | "Weight: 5.5–6.0 lb (2.49 kg–2.72 kg)" |
| Rodas 70 mm (principais) e 64 mm (nariz); pista não informada | idem, p. 3 e 24 | "23/4\" Wheels" · "21/2\" nose wheel" |
| Triciclo serve em grama aparada; diâmetro não impresso; 1,14 a 1,28 kg | Apprentice RTF, p. 2 (massa p. 1), [`EFL2725-Apprentice-Manual.pdf`](https://www.horizonhobby.com/on/demandware.static/Sites-horizon-us-Site/Sites-horizon-master/default/Manuals/EFL2725-Apprentice-Manual.pdf) | "allow takeoffs and landings on maintained grass runways" |

A adaptação destes dados a outra massa ou escala é **[escolha]**, nunca fonte.

### 3.4 O que falta ler (achado só por busca: endereços e conteúdo **não conferidos**)

Projeto (avião tripulado): <https://www.fzt.haw-hamburg.de/pers/Scholz/HOOU/AircraftDesign_12_LandingGear.pdf>,
<https://webpage-a360a5.gitlab.io/pdf/7-LandingGear.pdf>; norma vigente à época: FAA AC 23-19A,
<https://www.faa.gov/documentLibrary/media/Advisory_Circular/AC_23-19A.pdf>. Aeromodelo: <https://library.modelaviation.com/article/radio-control-scale-102>.
Os quatro hosts estão fora da lista liberada da sessão. NASA, EASA, govinfo e Virginia Tech recusaram (403): não contornar.

### 3.5 Pedido de busca pronto (para o Johann colar no ChatGPT)

```text
INTENÇÃO: achar documentos com os critérios de projeto de trem de pouso para um pré-dimensionador de aeromodelos (elétrico, asa fixa).
ACHAR, com valor ou faixa: (1) % do peso na roda do nariz; (2) ângulo de tombamento para trás; (3) ângulo de tombamento lateral e como é medido;
(4) folga da hélice ao solo; (5) ângulo de toque da cauda na rotação; (6) fator de carga e velocidade de descida no pouso; (7) diâmetro de roda
para grama e asfalto, por peso do modelo; (8) avanço (trail) e inclinação do eixo contra trepidação (shimmy) da roda do nariz.
FONTES: documento oficial ou acadêmico (norma, circular, livro aberto, notas de universidade, relatório SAE Aero Design, manual de fabricante).
Preferir aeromodelo/UAV; dizer sempre se é de avião tripulado ou de aeromodelo. Anexar ou dar link direto do PDF.
NÃO FAZER: não responder de memória nem por resumo de busca; não usar fórum como fonte única; não converter escala; não inventar página.
JÁ TEMOS: nomes dos candidatos Scholz (HAW Hamburg, cap. 12), FAA AC 23-19A, Chai e Mason (Virginia Tech); não repetir sem o PDF anexo.
RESPOSTA: uma linha por critério: valor | documento | seção e página | link do PDF | trecho copiado (até 25 palavras) | tripulado ou aeromodelo.
Sem fonte = escrever "sem fonte".
```

Para ler aqui o que ele trouxer: anexar o PDF na conversa ou liberar o site na rede do ambiente.

## 4. Contrato de dados (`src/aeronave/trem/tipos.ts`)

Um recurso `trem` por aeronave, filho do grupo. Limites abaixo são de digitação **[escolha]**, não critérios aeronáuticos.

```ts
interface FeatureTrem extends FeatureBase {
  tipo: "trem"; aeronave: string;
  arranjo: "triciclo" | "convencional" | "monociclo" | "patim";
  pista: "grama" | "asfalto";          // padrão "grama"
  principal: Apoio;
  auxiliar?: Apoio;                    // nariz, bequilha ou apoio de ponta
  patim?: { x: number; comprimento: number; largura: number; altura: number };
  limites?: Partial<Record<CriterioTrem, number>>; // digitados; vazio = não julga
  massaTotal?: number;                 // g; ausente = a do CG1
  cg?: { estendido: Ponto; recolhido?: Ponto }; // só enquanto não houver CG1
  velocidadeDescida?: number;          // m/s, sem padrão
}
interface Apoio {
  x: number;                           // mm, eixo da roda
  meiaBitola: number;                  // mm, 0..3000; 0 no nariz e na bequilha
  altura: number;                      // mm do ponto de fixação ao eixo, 10..1000
  perna: "arame" | "lamina" | "perna";
  secao: { diametro: number } | { largura: number; espessura: number }; // 1..20 · 5..80 × 0,5..10 mm
  curso: number;                       // mm, 0..100, padrão 0
  avanco: number;                      // mm, -30..30, padrão 0 (nariz e bequilha)
  roda: { diametro: number; largura: number; massa?: number; ficha?: string }; // 10..300 · 5..100 mm
  carenagemRoda: boolean; carenagemPerna: boolean; // padrão false
  retratil?: Retratil;
}
interface Retratil {
  origem: "comprado" | "proprio"; ficha?: string;
  eixo: { ponto: Ponto; direcao: Ponto };
  curso: number;                       // graus, 0..120, padrão 90
  folga: number;                       // mm no poço, 0,5..10, padrão 2
  porta: boolean;                      // padrão false
}
```

Padrão ao criar: triciclo, posições propostas a partir do CG; valores de fábrica de dimensão são **[escolha]** e definidos na TP1.

## 5. Painel no tablet (alvos ≥ 44 px, calculadora e variável em todo número)

1. Menu ▾ do botão Aeronave → **Trem de pouso**: 4 cartões de arranjo, depois pista.
2. **CG** (só leitura quando vier do CG1): recolhido e estendido.
3. **Principal** e **Nariz/Bequilha/Apoios:** posição X, meia bitola, altura, perna, seção, curso, avanço, roda (diâmetro, largura, massa/ficha), carenagens.
4. **Retrátil:** chave; origem, ficha, eixo, curso, folga, porta; botão deslizante "recolher" com prévia.
5. **Resultados:** tabela critério × (estendido, recolhido), com desenho lateral e frontal (β, Ψ, θ, disco da hélice, solo).
6. **Limites** (dobrado): um campo por critério, com a origem escrita. ✓, ✕ e ↶ como nos outros painéis.

**Avisos (nunca bloqueiam):** CG sem massas completas; CG atrás das rodas principais (triciclo) ou à frente (convencional); hélice ou cauda
tocando o solo (folga/θ ≤ 0, geometria); critério fora do limite digitado; roda fora da peça de fixação; recolhido colide ou não cabe no poço;
amparo sem nervura ou caverna ao alcance; aviso fixo: "Pré-dimensionamento. Ensaie antes de voar."

## 6. Amparo

Segue `docs/global/componentes-aeromodelo.md` §5 (plano → malha → união, falha isolada). Tipos novos: `blocoPrincipal`, `blocoNariz`, `blocoBequilha`.
Ligação obrigatória em nervuras (duas), caverna/bandeja ou longarina, nunca só na pele. Carga = F_pico por apoio, com componente vertical e para trás;
fixação por braçadeira ou tampa parafusada, trocável. Bloco entra nas faixas sem corte. Asa: depende da B13 e da E11.

## 7. Retrátil

- **Comprado** (ficha): envelope, furação, curso e carga do fabricante; sem o dado, "sem fonte" e não desenha o que falta.
- **Próprio:** pivô em pino, servo da base, biela com trava por passar do ponto morto **[escolha]**.
- **Poço e porta:** volume varrido = roda + perna a cada 5° **[escolha]**, com folga, contra casca, nervuras, tubo e componentes; porta presa à perna (1ª versão).

## 8. Fatias

| Fatia | Arquivos | Aceite |
|---|---|---|
| TP1 posição | `src/aeronave/trem/{tipos,posicao}.ts`, `scripts/teste-trem-posicao.ts` | casos à mão de fn, β, Ψ, θ, folga, nos dois CG, erro < 0,1 % |
| TP2 forma e arrasto | `src/aeronave/trem/{forma,arrasto}.ts`, `src/kernel/trem.ts` | sólidos válidos, um corpo por peça; arrasto só com coeficiente com fonte |
| TP3 amparo e carga | `src/aeronave/trem/carga.ts`, `src/aeronave/estrutura/amparo/trem.ts` | malha fechada, ligada a 2 nervuras ou caverna; STL por peça |
| TP4 retrátil | `src/aeronave/trem/retratil.ts` | 0 interferência no curso, ou o ângulo da primeira colisão |
| TP5 tela e lista | `src/ui/painelTrem.ts`, `src/main.ts`, roteiro Playwright | tablet 1280×800 com toque: criar, mover, recolher, salvar, reabrir |

Antes da TP1: completar o §3.2 com documento, seção e link lidos (pedido no §3.5). As contas de geometria (§3.1) não dependem disso.
