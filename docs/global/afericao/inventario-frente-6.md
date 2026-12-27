# Aferição — inventário da frente 6 (WJFlow, escoamento de ar)

Levantado por leitura de trechos do ramo `claude/afericao-inventario-a3` (commit bfaa4fe). Nada foi aferido,
executado (nem `teste-flow`) nem corrigido. Formato de `inventario-frentes-5-6.md`.

**Coluna "Teste":** **IND** = referência independente; **PRÓPRIA** = repete a nossa fórmula, compara o app com ele
mesmo ou só confere sinal; **MISTO**; **—** = sem teste (nas buscas em `scripts/teste-flow.ts`).
**[lido]** = está no código lido; **[suposto]** = consequência não verificada, a medir.

Lidos: `lbm.ts` (parâmetros, passo, colisão, forças, escala), `estudo.ts`, `campo.ts`, `pos-worker.ts` e
`geometria.ts` inteiros, `src/comum/ar.ts`; trechos de `main.ts`, `gpu.ts`, `aparelho.ts` e do teste.
**Não lidos:** `vista3d.ts`, `preparo-worker.ts`, `cpu-worker.ts`, o passo do fluido em WGSL (só a força, o campo
macro e o corte), CSS e HTML. Arquivos abaixo sem caminho são de `src/flow/`.

## Modelo

LBM D3Q19, BGK regularizado + Smagorinsky (Cs = 0,1, `main.ts:17`), ω volumétrico = 1, bounce-back em escada,
u_rede = 0,05, ar isotérmico, **sem lei de parede nem refinamento**. Bordas laterais e entrada = corrente livre
imposta; saída com ρ = 1; esponja nos últimos 12 % e camadas absorventes (`estudo.ts:135`). Partida suave no
primeiro quarto de travessia. Peça parada, sem solo.

## Grandezas

| # | Grandeza [unidade] | Onde aparece | Arquivo:linha | Fórmula / hipóteses | Teste |
|---|---|---|---|---|---|
| 6.1 | ρ, μ, ν, p, som do ar | entra em Re, Mach, N | `src/comum/ar.ts:19` | gás ideal; atmosfera padrão (troposfera); Sutherland; ar seco; °C e altitude independentes | IND: ρ e ν a 20 °C, p a 1000 m (μ só via ν; som —) |
| 6.2 | Comprimento da peça [mm] | painel | `geometria.ts:150` | extensão da caixa na direção do ar | IND (orientações) |
| 6.3 | Malha nx×ny×nz, Δx [mm], células no comprimento | painel, texto | `geometria.ts:148` | lado = máx(√(H·W/bloqueio), 2·máx(H,W), 0,6 L); Lx = (montante+1+jusante)·L; Δx = ∛(volume/orçamento) | IND (orçamento, bloqueio, montante) |
| 6.4 | Voxelização (sólido) | prévia, cortes | `geometria.ts:179` | paridade de raios em X; sólido = centro dentro; escada | IND: volume ±2 % e área ±4 % de esfera |
| 6.5 | Colunas suspeitas (malha aberta) | aviso | `geometria.ts:211` | colunas com nº ímpar de cruzamentos | só o caso fechado (0); malha aberta — |
| 6.6 | Área de referência [cm²] | painel, texto | `estudo.ts:123` | informada, ou colunas y-z ocupadas × Δx² | IND: π·r² ±6 %; informada — |
| 6.7 | Reynolds | painel, cartão salvo, texto | `estudo.ts:128` | U·L/ν, L = comprimento na direção do ar | PRÓPRIA |
| 6.8 | Mach | painel, texto | `estudo.ts:129` | U/a | — |
| 6.9 | Re da célula | só no aviso > 1000 | `estudo.ts:130` | U·Δx/ν | PRÓPRIA (`escalar`, não o do app) |
| 6.10 | Δt, τ, passos, travessias | progresso | `estudo.ts:119-132` | Δt = u_rede·Δx/U; τ = 3ν_rede + ½; travessia = nx/u_rede | PRÓPRIA |
| 6.11 | Tempo estimado e restante; passos/s; MLUPS | painel, progresso, texto | `main.ts:414`, `251` | passos·células/MLUPS (último medido ou padrão) | — (é medida de desempenho) |
| 6.12 | Força Fx, Fy, Fz [N] | cartão, texto, CSV | `gpu.ts:247` e `565`; `lbm.ts:211`; `estudo.ts:143` | troca de momento F = Σ2f̃·c nas ligações fluido–sólido; × ρΔx⁴/Δt² | IND: força nas paredes = força de corpo (Poiseuille, CPU); conversão PRÓPRIA; GPU×CPU PRÓPRIA (limite 1e−4 FP32, 2e−2 FP16) |
| 6.13 | Cd | cartão, texto, CSV | `estudo.ts:149` | F/(½·1·u_rede²·A) | nos testes só o sinal (Fx > 0) e a conta. IND fora do `pnpm teste`: esfera Re 100 = 1,26 contra 1,09 (+15 %), feita com BGK e não repetida com o regularizado (`wjflow.md` §13) |
| 6.14 | Cl ("+Y") e Cs ("+Z") | cartões, texto, CSV | `main.ts:490-491` | idem, componentes y e z **do túnel** | **—** (nenhum caso com sustentação) |
| 6.15 | Média temporal | cartão "média da última travessia" | `estudo.ts:162`; `main.ts:271` | média simples das amostras (1 valor instantâneo por quadro) do último nx/u_rede | PRÓPRIA (só a janela) |
| 6.16 | Diferença para a referência [%] | cartão, texto | `main.ts:141`, `489` | Schiller–Naumann 1,09 na esfera de validação | — |
| 6.17 | Cp mín./máx. na peça | texto da 3D | `campo.ts:122`; `pos-worker.ts:41` | Cp = δρ/(1,5·u²), p∞ = ρ 1; 1ª célula fluida a 0,5–3 células na normal | PRÓPRIA (campo constante Cp = 1) |
| 6.18 | Autoverificação e medição do aparelho | tela do aparelho | `aparelho.ts:128-137`, `203-237` | GPU contra `LbmCpu` | PRÓPRIA por definição |

## Gráficos e mapas de cor

| # | Gráfico | Arquivo:linha | O que mostra | Escala / legenda | Teste |
|---|---|---|---|---|---|
| G1 | Cd ao longo do cálculo | `main.ts:502` | Cd instantâneo × passo; faixa da média; linha da referência | eixo ajustado aos últimos 3/4 (corta picos); só máx. e mín., sem eixo x | — |
| G2 | Corte 2D: velocidade \|u\| | `gpu.ts:343`; legenda `main.ts:346` | \|u\|/U | 0 a 1,5 (satura) | — |
| G3 | Corte 2D: componente na direção do ar | `gpu.ts:329` | ux/U | ±1,5 | — |
| G4 | Corte 2D: Cp | `gpu.ts:330` | δρ | ±1,5 | — |
| G5 | Corte 2D: vorticidade | `gpu.ts:331-341`; `main.ts:335` | diferença central no plano | satura em 8·U/L; **legenda sem número** | — |
| G6 | Prévia da peça voxelizada | `main.ts:359` | sólido cinza, zona esponja | — | — |
| G7 | 3D: Cp na superfície | `pos-worker.ts:41` | 6.17 por vértice; cinza se não acha fluido | **±1** | PRÓPRIA |
| G8 | 3D: linhas de corrente | `campo.ts:61`; `pos-worker.ts:49` | RK2, trilinear; cor \|u\|/U 0 a 1,5 (escurecida); campo instantâneo | sem barra própria | IND: reta, círculo, parada na peça |
| G9 | 3D: plano de corte (4 grandezas) | `campo.ts:168` | igual a G2–G5, refeito em CPU | igual a G2–G5 | só tamanho e cinza do sólido (cores e vorticidade —) |

## O que a tela avisa sobre a incerteza

Só no painel do estudo (`main.ts:425-428`), condicionais: Mach > 0,3; malha aberta; menos de 20 células na peça;
Re da célula > 1000 ("o padrão do escoamento é confiável; o Cd absoluto, aproximado"). Há também a mensagem de
instabilidade (`main.ts:260`) e o texto "instantâneo (a média começa na última travessia)". **Não há** faixa de erro
nos cartões, no texto copiado nem no CSV; nada sobre Cl/Cs; nem o "erro típico de 10–30 %" / "comparar é mais
confiável" que `wjflow.md` §10 diz ficar sempre visível (busca em `main.ts` e `aparelho.ts`).

## Suspeitas (da mais séria para a menos)

1. **Rótulos Cl (+Y) e Cs (+Z) são eixos do túnel, não da peça** [lido: `geometria.ts:101-108`, `main.ts:490-491`].
   Com o ar em ±Y, o "+Y" do cartão é o Z da peça; em ±X invertido e ±Z, o "+Z" é outro eixo ou sentido da peça.
   O usuário pode ler a força no eixo errado.
2. **Nenhuma validação automática de Cd, Cl ou Cs** [lido: teste só `fx > 0`]; a única comparação externa é manual,
   dá +15 % e é da colisão antiga. Os casos cilindro, tubo, Ahmed, NACA etc. de `wjflow.md` §7 não têm teste.
3. **"O padrão do escoamento é confiável"** (`main.ts:428`) sem caso que sustente, justamente sem lei de parede e
   com Re da célula alto [lido; a separação pode estar errada: suposto]. Abaixo de 1000 não há aviso, embora a
   esfera erre 15 %.
4. **Sem critério de convergência nem dispersão**: média fixa de 1 travessia, sem desvio-padrão [lido]. Com
   travessias ≤ 1 a média inclui a partida (`estudo.ts:132`) [lido; se o campo aceita ≤ 1: não verificado].
5. **Média ponderada por quadro, não por tempo**: `porQuadro` varia de 1 a 80 (`main.ts:247`) e cada amostra pesa
   igual (`estudo.ts:162`) [lido; viés no Cd: suposto, pequeno se o ritmo estabiliza]. A força é a de um passo só.
6. **Resultado instável não é marcado no cartão**: `instavel` é salvo e sai só no texto (`main.ts:274`, `546`)
   [lido nos cartões 486-495].
7. **Duas escalas para o mesmo Cp**: superfície ±1, corte ±1,5, visíveis juntos na vista 3D [lido]; o texto só
   cita ±1. Vorticidade sem valores.
8. **Peça fina**: a busca do Cp ao longo da normal (até 3 células) pode ler o outro lado da parede se a malha
   estiver invertida (`campo.ts:128`); com vértices compartilhados a normal média em quina aponta na diagonal
   [suposto]. Parede mais fina que Δx some da voxelização [suposto]; o aviso de "poucas células" olha só o
   comprimento (limite 20, contra ≥ 60–100 e ≥ 8–10 na menor dimensão em `wjflow.md` §4.4).
9. **Confinamento sem correção**: laterais impostas como corrente livre, pesa em Re baixo (`wjflow.md` §13); o
   "bloqueio" usa a caixa da peça [lido]. p∞ do Cp supõe ρ = 1 na entrada [suposto: medir o desvio].
10. **Promessas do documento não vistas no código**: y⁺ estimado (§10), momento Cm, metas e convergência a 1 %,
    plano de simetria (§4.3 e §4.6; este último já marcado como falta).
11. **Menor:** `AR.nu` = 1,516e−5 em `lbm.ts:334` difere de 1,506e−5 de `propriedadesAr(20)`; nas buscas, `AR` não é
    usado fora de `lbm.ts` (a tela usa `propriedadesAr`).

## Ar de `src/comum/ar.ts` (item 1.11)

Conferido por leitura: constantes usuais (101325 Pa, 287,05 J/kg·K, Sutherland 1,716e−5 / 110,4 K, γ = 1,4). A
atmosfera padrão vale até ~11 km e não há limite no código; T informada e altitude são independentes [lido].
