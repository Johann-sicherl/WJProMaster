# Aferição — Etapa 0, inventário B: frentes 7 a 11

> Plano em `docs/global/pedidos/afericao-calculos.md`. Só leitura do código em `main` (commit 3e59264, 27/12/2026).
> **Nada foi aferido, medido nem corrigido.** "Suspeita a conferir" é leitura de código, sem caso rodado.

## Como ler

- **Teste / referência:** `indep.` = valor de tabela, solução exata ou conta à mão diferente do código · `própria` = o teste
  repete a fórmula do código (ou compara o motor com ele mesmo) · `—` = sem teste.
  "indep." não quer dizer aferido: nenhum teste citado traz fonte com edição e página.
- **Faixa:** só a declarada (no código ou na tela); `não declarada` quando não há.
- Linhas citadas como `arquivo:linha`, caminhos a partir de `src/`.

## Frente 7 — WJCalcEng

Telas: painel lateral do "Centro de gravidade 2D" (`calceng/main.ts:437-482`, rótulo sobre o desenho em `:402-424`,
"Memória de cálculo" em `:544-580`) e o formulário de cada calculadora (destaques + passo a passo + gráfico).
Teste: `scripts/teste-calceng.ts` ("teste" abaixo). Entradas: campos numéricos livres, sem limite de faixa além do indicado.

### 7.1 Centro de gravidade 2D (`calceng/cg2d.ts`)

| Grandeza (unidade) | Onde | Arquivo:linha · função | Fórmula e hipóteses | Faixa | Teste / ref. |
|---|---|---|---|---|---|
| Área de cada figura (mm²) | lista de figuras, memória | cg2d.ts:234 `integrarCurvas`; :354 `regioesDoEsboco` | Green: A = ∮x dy; Gauss-Legendre 8 pontos por parte (arcos/elipses em partes de 22,5°) | região fechada | retângulo, círculo, semicírculo, triângulo, elipse: indep.; spline: própria (polígono da mesma curva) |
| Área líquida total (mm²) | resumo, Σ da memória | cg2d.ts:629 `calcular` | Σ contorno cheio (+) − regiões de dentro (−); furo = profundidade ímpar, trocável | A > 1e-12 | furo, encostadas, círculo na borda: indep. |
| x̄, ȳ de cada figura (mm) | lista, memória | cg2d.ts:569 `proprios` | x̄ = Qy/A, ȳ = Qx/A; zera resíduo < 1e-12 | — | retângulo, círculo, semicírculo 4r/3π, triângulo b/3: indep. |
| Centroide da área do conjunto (mm) | resumo (modo massa), marca no desenho | cg2d.ts:631 `calcular` | ΣA·x̄/ΣA | — | modo massa: indep. |
| CG do conjunto X, Y (mm) | destaque, rótulo no desenho, memória | cg2d.ts:646 | Σm·x̄/Σm; m = 0 nos furos | m > 1e-15 | furo, encostadas, massa por figura: indep. |
| Massa de cada figura e total (kg) | lista, resumo, memória | cg2d.ts:576 `massaDoMaterial`, :605-614 | ρ[kg/m³]·t[mm]·A[mm²]·1e-9 (material único) ou massa digitada | massa ≥ 0 | própria (ρ·t·A); soma por figura: indep. |
| Ix, Iy, Ixy de área pelo centroide (mm⁴) | painel, memória | cg2d.ts:632-636 | eixos paralelos: Σ(Ix' + A·dy²) etc. | — | Ix, Iy de várias figuras e Ixy do retângulo/triângulo: indep. |
| J = Ix + Iy (mm⁴) | painel | cg2d.ts:566 `principais` | soma | — | — |
| I₁, I₂ (mm⁴) | painel | cg2d.ts:561-566 | med ± √(((Ix−Iy)/2)² + Ixy²) | — | **—** |
| θ do eixo de I₁ (°) | painel | cg2d.ts:562-565 | ½·atan2(−2Ixy, Ix−Iy), em (−90°, 90°] | — | **—** |
| Ix, Iy, Ixy de área na origem (mm⁴) | painel | cg2d.ts:637 | Σ(Ix' + A·ȳ²) etc. | — | só Ix (retângulo, quarto de círculo): indep.; Iy, Ixy: — |
| Ix, Iy de massa pelo CG (kg·mm² e kg·m²) | painel | cg2d.ts:652-657 | placa fina; σ = m/A por linha; sem termo de espessura (t²/12) | placa fina (no comentário; não está na tela) | **—** |
| Iz polar de massa (kg·mm² e kg·m²) | painel, memória | cg2d.ts:658 | Iz = Ix + Iy | placa fina | retângulo m(b²+h²)/12 e massa por figura: indep. |
| Colunas da memória: m·x̄, m·ȳ (ou A·x̄, A·ȳ), dx, dy, Ix'+A·dy², Iy'+A·dx² | janela Memória | calceng/main.ts:546-556 `linhasTabela` | produto e distância ao centroide do conjunto | — | **—** (montadas na interface) |

### 7.2 Álgebra, matrizes e física (`calceng/calculadoras.ts`)

| Grandeza (unidade) | Onde | Arquivo:linha · função | Fórmula e hipóteses | Faixa | Teste / ref. |
|---|---|---|---|---|---|
| Fração exata ao lado do decimal | todos os destaques | :68 `fracao` | frações contínuas, denominador ≤ 1000, erro 1e-9 | q ≤ 1000 | indep. |
| x (1º grau) ou ℝ/∅ | destaque | :262 `eq1` | x = (d−b)/(a−c); zero se < 1e-10 | — | indep. |
| Δ | passo | :302 `raizes2` | b²−4ac; tratado como 0 se ≤ 1e-12·max(1,b²) | — | indep. |
| x₁, x₂ reais (ou dupla) | destaques | :302 `raizes2` | Bhaskara direta (sem forma estável) | — | indep. (casos inteiros) |
| Raízes complexas (parte real e imaginária) | destaque | :345-349 `eq2` | −b/2a ± √(−Δ)/\|2a\| | — | indep. |
| Soma e produto das raízes | passo | :352 | −b/a, c/a | — | — |
| Vértice (xv; yv) | destaque | :330 | −b/2a; −Δ/4a | — | indep. |
| Solução do sistema (até 6×6) e classe SPD/SPI/SI | destaques | :374 `escalonar`, :415 `classificar` | Gauss-Jordan com pivô parcial; zero relativo 1e-10·max\|aᵢⱼ\| | 2 a 6 equações | indep. |
| Solução geral (SPI) | passo | `sistemas` :470-476 | pivôs em função das livres | — | só a classe; expressão: — |
| D, Dx, Dy, Dz | passos/destaque | :479 `det3`, `cramer` | Sarrus | 3×3 | D: indep.; Dx, Dy, Dz: — |
| x, y, z (Cramer) | destaques | `cramer` | Dk/D; D ≈ 0 se < 1e-10·max\|a\|³ | 3×3 | indep. |
| x, y, z (Gauss) | destaques | `gauss` | escalonamento + retrossubstituição, **troca de linha só com pivô zero** | 3×3 | indep. |
| Produto de matrizes C | matriz | `mult` | Σaᵢₖbₖⱼ | até 6×6 | indep. |
| Limite e conjunto-solução da inequação | destaques | `inequacoes` | estudo de sinal; 1º e 2º grau | — | indep. |
| Força F, massa m, aceleração a (N, kg, m/s²) | destaques | `newton` | F = m·a | m > 0 | a e F: indep.; m: — |
| Peso P (N) | destaque | `newton` | m·g (g editável, 9,81) | — | **—** |
| Resultante R (N) e direção (°), Rx, Ry | destaques | `newton` (modo forças) | ΣF·cos θ, ΣF·sen θ; hypot; atan2 | até 8 forças | R: indep. (3-4-5); direção, Rx, Ry: — |
| P∥, P⊥, N no plano inclinado (N) | passos | `plano` | P·sen θ, P·cos θ | m > 0; θ sem limite | P∥: própria; N: — |
| Atrito máximo e atrito (N), situação, sentido | destaques | `comAtrito` | \|F motriz\| ≤ μe·N → parado; senão μc·N; não confere μc ≤ μe | — | situação: indep.; valor de Fat e sentido: — |
| Aceleração com atrito (m/s²) | destaque | `comAtrito` | (\|F motriz\| − μc·N)/m | — | plano: própria; bloco: própria |
| Ângulo crítico (°) | passo | `plano` | atan μe | — | indep. |
| Normal com força inclinada (N) | passo/destaque | `atrito` | m·g − F·sen θ; N ≤ 0 avisa | — | indep. |
| Trabalho W = F·d·cos θ (J) | destaque | `trabalho` | — | força constante | indep. |
| Potência média (W) | destaque | `trabalho` | W/Δt | t > 0 | **—** |
| Energias cinéticas e W = ΔEc (J) | passos/destaque | `trabalho` | m·v²/2 | — | indep. |
| Trabalho do peso e ΔEp (J) | destaques | `trabalho` | −m·g·Δh | — | W: própria; ΔEp: — |

### 7.3 Cálculo (`calceng/calculo.ts`, `calceng/expressao.ts`)

| Grandeza | Onde | Arquivo:linha · função | Fórmula e hipóteses | Faixa | Teste / ref. |
|---|---|---|---|---|---|
| Derivada simbólica (1ª a 4ª) | fórmula/destaque | calculo.ts:59 `derivar` | regras de derivação + simplificação | ordem 1–4 | indep. (tabela) |
| Valor da derivada no ponto e f(a) | destaque | calculo.ts:670-680 | avaliação numérica | — | indep. |
| Reta tangente | destaque | calculo.ts:681-685 | y = f(a)+f′(a)(x−a) | só 1ª ordem | indep. |
| Primitiva F(x) + C | destaque | calculo.ts:581 `integrar`, :564 `conferir` | regras do curso; só mostra se a derivada de F confere | sem primitiva → aviso | indep. + conferência pela própria derivada |
| Integral definida exata | destaque "Valor exato" | calculo.ts:777-792 | F(b)−F(a); descartada se difere > 1e-6 do numérico | limites numéricos | indep. |
| Integral definida numérica | destaque "Valor" | calculo.ts:590 `integralNumerica` | Simpson adaptativo, tol 1e-11, profundidade 40; NaN se f não finita nas pontas/meio; impróprias detectadas em 401 amostras (:759) | contínua | indep. (e−1, e^x²) |
| Área total entre curva e eixo | passo | calculo.ts:797-799 | ∫\|f\| | contínua | indep. (sen, 4) |
| Valor de expressão no editor | editor | calculo.ts:811 | avaliação | sem variáveis | indep. |

### 7.4 Gráficos do WJCalcEng (calculadoras.ts:222 `grafico`)

| Gráfico | Eixos e unidades | Teste |
|---|---|---|
| Parábola / reta (eq. 2º grau, inequações, faixa-solução em verde) | x rotulado; **só x0 e x1 numerados; eixo y sem rótulo, escala nem número**; sem unidade | — |
| f, f′ e tangente; f e primitiva (x de −5 a 5); área sob a curva | idem; legenda com nomes; escala vertical pelos percentis 2–98 (picos cortados) | — |
| Diagrama de forças (Newton), plano inclinado, bloco com atrito | setas em escala comum com P e F; sem valores nas setas; ângulo do plano desenhado entre 3° e 75° | — |
| CG sobre o esboço (símbolo de CG, centroide, furos) | posição em mm do desenho | — (só o motor é testado) |

**Suspeitas a conferir (frente 7)**

- **S7.1** `calceng/calculo.ts:757-764`: integral imprópria só é detectada se uma das 401 amostras cair exatamente na
  descontinuidade; ex.: ∫₀¹ 1/(x − 1/3) pode sair sem aviso, com número finito ou "diverge" conforme o Simpson.
- **S7.2** `calceng/calculadoras.ts:302-308` `raizes2`: cancelamento numérico quando b² ≫ 4ac (raiz pequena) e limiar de
  "Δ = 0" relativo só a b² (b = 0 com a·c muito pequeno vira raiz dupla).
- **S7.3** `calceng/calculadoras.ts` `gauss`: sem pivoteamento parcial; pivô quase nulo (acima do limiar) amplifica erro.
- **S7.4** `calceng/calculadoras.ts` `plano`/`comAtrito`: aceita μc > μe, θ negativo ou > 90° e μ negativo sem aviso.
- **S7.5** `calceng/calculadoras.ts` `trabalho`: o aviso de força perpendicular usa `th % 180 - 90`; com θ = −90° não
  pega, e o passo diz "Trabalho motor" com W ≈ 0.

**Totais da frente 7:** 45 linhas de grandeza (14 no CG, 23 em álgebra/matrizes/física, 8 no cálculo) e 4 grupos de
gráfico. **Sem nenhum teste (8 linhas):** J de área; I₁/I₂; θ; Ix/Iy de massa; colunas da memória; soma e produto das
raízes; peso P; potência média. Há linhas cobertas só em parte (indicado na coluna) e nenhum gráfico tem teste.

## Passagem (27/12/2026)

**Frente 7 pronta. Frentes 8, 9, 10 e 11 NÃO foram inventariadas** (a conversa parou no teto de contexto). Faltam também
o total geral, a lista de grandezas sem teste e as 10 de maior risco. Por onde começar (mapa, §1):

- **8:** `src/biblioteca/engrenagens.ts`, `cotasEngrenagem.ts`, `painelEngrenagens.ts`, `dados.ts`, `encaixe.ts`;
  `src/kernel/chapa.ts`, `dxf.ts`; testes `teste-engrenagens.ts`, `teste-cotas-engrenagem.ts`, `teste-biblioteca.ts`,
  `teste-kernel.ts`/`teste-recursos.ts` (chapa).
- **9:** `src/slicer/fatiar.ts`, `planejador.ts`, `caminhos.ts`, `cores.ts`, `orcamento.ts`, `perfis.ts`;
  testes `teste-slicer.ts`, `teste-orcamento.ts`, `teste-matriz-purga.ts`, `teste-multimaterial.ts`, `teste-abas.ts`.
- **10:** `src/joia/regras.ts`; `src/formulas/funcoes.ts`, `avaliar.ts`, `conversao.ts`, `src/planilha/formatar.ts`;
  `src/agenda/agenda.ts`, `src/cronograma/main.ts`; `src/erp/regras.ts`; testes `teste-joia.ts`, `teste-formulas.ts`,
  `teste-agenda.ts`, `teste-erp.ts`.
- **11:** gráficos e desenhos com número nas telas de 8 a 10 (os de aeronave e WJFlow são da outra conversa).
