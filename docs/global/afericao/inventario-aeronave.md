# Aferição — inventário das frentes 1 a 6 (etapa 0)

Levantado por leitura do código do `main` (commit 3e59264). Nada foi aferido nem corrigido: aqui só se registra o que
o app calcula e mostra. Pedido e método: `docs/global/pedidos/afericao-calculos.md`.

**Como ler a coluna "Teste":** **IND** = há referência independente do nosso código (solução exata, teoria, livro,
ensaio, outro programa); **PRÓPRIA** = o teste repete a nossa fórmula, compara o app com ele mesmo ou só confere
sinal/tendência; **MISTO** = parte de cada; **—** = sem teste. "Faixa" é a que o código declara (recusa ou aviso).

## Frente 1 — Perfis e polares

| # | Grandeza [unidade] | Onde aparece | Arquivo:linha · função | Fórmula / hipóteses (como no código) | Faixa declarada | Teste |
|---|---|---|---|---|---|---|
| 1.1 | Espessura máxima [% c e mm] | Seletor de perfis: detalhe, lista, comparação | `src/aerofolios/grandezas.ts:114` `calcularGrandezas`; tela `src/ui/seletorPerfis.ts:287` | máx. de `cima(x) − baixo(x)`, **vertical** (perpendicular à corda), grade cosseno 81 pontos em [0,005; 0,995] + seção áurea; mm = % × corda da condição de voo / 100 | — | IND: NACA 0012 = 12 %, 2412 (`teste-aerofolios.ts`) |
| 1.2 | Posição da espessura [% c] | idem | idem `maximoNaCorda:52` | x do máximo | — | IND: 0012 ≈ 30 % |
| 1.3 | Arqueamento máximo [% c] e posição | idem | `grandezas.ts:114` | linha média = média das alturas verticais; simétrico se máx. ≤ 0,05 % c (`TOL_SIMETRICO`) | tolerância de simetria 0,05 % | IND: 2412 = 2 % a 40 %; 23012 = 1,84 % a 15 % |
| 1.4 | Raio do bordo de ataque [% c e mm] | detalhe | `grandezas.ts:71` `raioDoAtaque` | ajuste h = a√x + b·x + c·x² em u∈[0,02; 0,22] (x = u²); r = a²/2; 0 se a ≤ 0 | — | IND: 1,1019·t² (fórmula NACA); com 18 pontos/lado tolerância de 15 % |
| 1.5 | Bordo de fuga [% c e mm] | detalhe, comparação, filtro | `grandezas.ts:114` | distância entre o 1º e o último ponto | — | MISTO: 0012 = 2·`meiaEspessura` (nossa função NACA) |
| 1.6 | Área da seção [×c² e mm²] | detalhe | `grandezas.ts:96` `areaECentroide` | Green, Gauss de 5 pontos por trecho da spline + reta da fuga; mm² = área × c² | — | IND: integral do 0012 |
| 1.7 | Centroide [% c; % em altura] | detalhe | idem | momentos de Green; y = 0 se simétrico | — | — |
| 1.8 | Família e "Simétrico" | detalhe, filtro | `grandezas.ts:157` `familiaPeloNome` | só pelo nome (expressões regulares) | — | MISTO (`teste-aerofolios.ts`) |
| 1.9 | Reynolds (condição de voo) [-] | Seletor: "Re", cabeçalho das polares | `src/aerofolios/voo.ts:21` `numerosDeVoo` | Re = V·c/ν | corda > 0; V ≥ 0; T > −273,15; altitude −500 a 11 000 m | PRÓPRIA/aprox.: 200 mm a 15 m/s ≈ 199 mil (`teste-asa.ts:236`) |
| 1.10 | Mach [-] | idem | idem | M = V / a, a = √(1,4·287,05·T) | aviso > 0,3 nas polares | — direto |
| 1.11 | Ar: pressão, ρ, μ, ν, som | indireto (Re, Mach, forças) | `src/comum/ar.ts:20` `propriedadesAr` | p = 101325·(1 − 2,25577e−5·h)^5,25588; ρ = p/(287,05·T); Sutherland μ₀ = 1,716e−5, S = 110,4; **T é a digitada, independente da altitude** | — (cada tela limita) | conferir em `teste-flow.ts` (frente 6); sem caso em altitude contra a atmosfera padrão |
| 1.12 | Cl × α [-] | Seletor → Polares (gráfico e balão) | `neuralfoil.ts:137` `avaliarRede`; `kulfan.ts:70` `ajustarKulfan` | rede NeuralFoil (referência: XFOIL) sobre ajuste Kulfan 8+8 pesos; α −12° a 22° de 0,5°; Ncrit padrão 9 | Re 1e3–1e9 (recusa); aviso Re < 50 000 e Mach > 0,3; Ncrit 1–20; \|α\| ≤ 90 | IND só do porte: pacote Python original, erro < 1e−6 (`referencia-polares.json`). Sem os pesos é pulado. **Nenhuma comparação com XFOIL ou ensaio** |
| 1.13 | Cd [-] | idem | idem | idem | idem | idem |
| 1.14 | Cm no ¼ da corda [-] (+ nariz para cima) | idem | idem (correção de posição pelo `dx/dy` do ajuste) | idem | idem | idem |
| 1.15 | Transição superior/inferior [x/c] | não é desenhada (só carregada) | idem | saída da rede | — | idem |
| 1.16 | Confiança [0–1] → trecho tracejado e aviso | gráficos | `graficosPolar.ts:39` `trechos`; `polar.ts:166` `avisosDaPolar` | baixa se < 0,9 | 0,9 | PRÓPRIA |
| 1.17 | Cl máximo e α dele | Tabela de valores; missão; assistente | `polar.ts:102` `resumirPolar`, `pico:73` | 1º pico após o trecho reto seguido de queda > máx(0,01; 1,5 % do Cl); pico por parábola de 3 pontos; "≥" se não apareceu na faixa | faixa de α | MISTO: curva sintética (IND da extração); 0012 Re 1e6 = 1,4 ± 0,15 (folgado) |
| 1.18 | α de estol [°] | tabela | idem | α do pico; "—" se não caiu | idem | idem |
| 1.19 | α de Cl = 0 [°] | tabela | idem | interpolação linear no cruzamento mais perto do trecho reto | — | IND: sintética; 0012 = 0 |
| 1.20 | Melhor Cl/Cd e α | tabela | idem | máx. de Cl/Cd entre Cl = 0 e o estol, pico por parábola | — | MISTO: sintética |
| 1.21 | dCl/dα [1/°] | tabela | idem `trechoReto:86` | mínimos quadrados no trecho reto (4° de maior subida, \|α\| ≤ 10°, alargado enquanto ≥ 80 %) | — | IND: sintética 0,1; 0012 ≈ 0,11 (teoria fina) |
| 1.22 | Cm com Cl = 0 e no melhor Cl/Cd | tabela | idem | interpolação linear | — | IND: sintética; 0012 = 0 |
| 1.23 | Cl/Cd ponto a ponto | gráfico | `graficosPolar.ts` `GRAFICOS` | Cl/Cd se Cd > 0 | — | PRÓPRIA |
| 1.24 | Polar importada (Cl, Cd, Cm, Re, Mach, Ncrit) | "Importar polar…" | `polarTexto.ts:12` `lerPolarTexto`; `graficosPolar.ts:108` `noAlfaDaCorda` | leitura de tabela XFOIL/XFLR5/CSV; α_corda = α_arquivo − ângulo da corda; até 4 por perfil; 2 MB; aviso se Re difere > 10 % | \|α\| ≤ 180 | IND do formato (textos no padrão XFOIL/XFLR5 escritos no teste); giro de 3° conferido |
| 1.25 | Desvio do ajuste da forma [% c] | aviso na polar | `polar.ts:195` `calcularPolar` | aviso se `ajuste.erro` > 0,5 % c | 0,5 % | PRÓPRIA |

### Gráficos da frente 1

| Gráfico | Eixos | Onde | Teste |
|---|---|---|---|
| G1.1 Cl × α | α (°) × Cl | `src/ui/polaresPerfis.ts:52` `svgGrafico`; dados `graficosPolar.ts` | PRÓPRIA (domínio, marcas, leitura); curva na tela só em `roteiro-polares-tela.cjs` |
| G1.2 Cd × α | α (°) × Cd; teto pelo maior Cd com \|α\| ≤ 12° (resto cortado) | idem | idem |
| G1.3 Cl × Cd | Cd × Cl; mesmo corte | idem | idem |
| G1.4 Cm (¼ c) × α | α (°) × Cm | idem | idem |
| G1.5 Cl/Cd × α | α (°) × Cl/Cd | idem | idem |
| G1.6 Desenho do perfil (contorno, corda, linha média), 1 ou até 4 | x/c × y/c em escala 1:1 | `seletorPerfis.ts:119` `svgPerfis` | — |

Os eixos das polares só têm o nome do eixo X; o nome do eixo Y está no título da figura.

## Frente 2 — Asa: malha de vórtices e valores da planta

Método da malha: anéis de vórtice (frente a 1/4 do painel, controle a 3/4), linha média só na normal, esteira reta na
direção de α, Prandtl-Glauert, Trefftz para o CDi. Limite escrito na tela: "asa fina em ar sem atrito: não vê estol,
viscosidade, espessura do perfil nem fuselagem; arrasto só o induzido; não há CL máximo". Winglet e superfícies
móveis ficam fora. Janela "Sustentação e arrasto" (`src/ui/malhaVortices.ts`).

| # | Grandeza [unidade] | Onde aparece | Arquivo:linha · função | Fórmula / hipóteses | Faixa declarada | Teste |
|---|---|---|---|---|---|---|
| 2.1 | Ângulo de ataque [°] (digitado ou achado para o CL) | cartão | `contaVortices.ts:158` `paraCL` | até 4 correções α += (CL − CL_r)/(dCL/dα) | \|α\| ≤ 45; aviso de estol > 12° | IND (confirma no motor) `teste-tela-vortices.ts` |
| 2.2 | CL [-] | cartão, gráficos | `vortices.ts:560` `resolverVortices` | força Kutta-Joukowski F/q = 2Γ(V×l) nos lados presos; ref. = área da 1ª superfície | Mach ≤ 0,7; ≤ 3000 painéis | **IND**: Glauert, Helmbold, Jones, Bertin 45°, Warren 12, perfil fino (`teste-vortices.ts`) |
| 2.3 | Sustentação [N e kgf] | cartão | `contaVortices.ts:171` `contaVortices` | q·S·CL, q = ½ρV²; **ρ com ar a 20 °C fixo** (`TEMPERATURA`) e pressão da altitude; kgf = N/9,80665 | altitude −500 a 11 000 m; V > 0 | PRÓPRIA (q·S·CL; 2×V ≈ 4×F) |
| 2.4 | CDi [-] | cartão, gráfico CL×CDi | `vortices.ts:560` (plano de Trefftz) | Σ Γ·(velocidade induzida)·L / S, metade do ângulo da esteira distante | idem | IND: elíptica e Glauert (via Oswald); `CDiPaineis` como conferência interna |
| 2.5 | Arrasto induzido [N] | cartão | `contaVortices.ts:171` | q·S·CDi | idem | PRÓPRIA |
| 2.6 | CL/CDi [-] | sob o cartão Oswald | `malhaVortices.ts:73` `cartoes` | CL/CDi (só induzido) | CDi > 0 | — |
| 2.7 | Fator de Oswald e [-] | cartão | `vortices.ts` (fim de `resolverVortices`) | e = CL_Trefftz²·S/(π·b²·CDi) | null sem sustentação | **IND**: elíptica e ≈ 1 ± 0,002; Glauert |
| 2.8 | Cm [-] (+ nariz para cima) | cartão, gráfico | idem | −Mz/(S·c̄), momento no ¼ da corda média da principal | — | **IND**: 2412 perfil fino; Warren 12 Cmα |
| 2.9 | Momento [N·m] | cartão | `contaVortices.ts:171` | q·S·c̄·Cm | — | PRÓPRIA |
| 2.10 | x do ponto do momento [mm] | sob o Cm | `vortices.ts:239` `referenciaDe` | ¼ da corda média em planta | — | PRÓPRIA (igual ao painel da Asa) |
| 2.11 | Ponto neutro [mm] | cartão | `vortices.ts` `resolverVortices` | x_ref − c̄·Cmα/CNα; "—" se \|CNα\| ≤ 0,01 | sem fuselagem | **IND**: asa reta A = 20 → 25 % c; delta/Jones; Warren 12; MISTO p/ asa+cauda (só tendência) |
| 2.12 | Ponto neutro [% c̄] | sob o ponto neutro | `malhaVortices.ts:73` | 25 + 100·(x_pn − x_ref)/c̄ | — | — |
| 2.13 | CL por grau e Cm por grau [1/°] | cartão | `resolverVortices` | diferença central Δ = 0,01 rad | — | **IND**: os mesmos casos do 2.2 |
| 2.14 | Área de referência [dm²], c̄ e envergadura [mm] | cartão | `referenciaDe:239` | integral dos trapézios em planta; c̄ = ∫c²/∫c; envergadura com pose/giro | — | PRÓPRIA (igual ao painel da Asa) |
| 2.15 | CL e Cm por superfície [-] | tabela "Por superfície" | `resolverVortices` (`superficies`) | parcela da força nos painéis sobre a ref. principal | — | PRÓPRIA (soma = total) |
| 2.16 | cl local por faixa [-] | gráfico | `resolverVortices` (`faixas`) | 2Γ/(V·c) | — | PRÓPRIA (simetria, tendências com flecha/torção) |
| 2.17 | Carga cl·c/c̄ [-] | gráfico | idem | 2Γ/(V·c̄) | — | MISTO (soma = CL; elíptica de mesma área) |
| 2.18 | Elíptica de comparação | gráfico de carga | `graficosVortices.ts:47` `eliptica` | k·√(1−(2z/b)²), k = 4·CL_princ·S/(π·b·c̄) | só principal deitada e simétrica | IND (área = sustentação, 0,3 %) |
| 2.19 | Nº de painéis; tempo [s]; km/h | rodapé, sob a velocidade | `malhaVortices.ts` | normal 6×20, fina 12×40; km/h = 3,6·V | 3000 | PRÓPRIA (fina = 4×, CL < 1 %) |

### Valores da Asa no painel do recurso (`src/ui/painelAsa.ts:201` `preencherValoresAsa`)

| # | Grandeza [unidade] | Arquivo:linha · função | Fórmula | Teste |
|---|---|---|---|---|
| 2.20 | Envergadura [mm] | `src/aerofolios/asa.ts:503` `valoresDaPlanta` | 2·z da ponta (asa inteira) | PRÓPRIA/à mão (`teste-asa.ts:227-257`) |
| 2.21 | Área [dm²] | idem | 2·Σ d·(c₁+c₂)/2, em projeção na planta (sem diedro) | à mão: trapezoidal (IND geométrica) |
| 2.22 | Alongamento | idem | b²/S | à mão |
| 2.23 | Corda média aerodinâmica [mm] | idem | ∫c²dz/∫c dz | IND: 8c₀/3π na elíptica; à mão |
| 2.24 | ¼ da corda média, x [mm] | idem | médias ponderadas por c, sem torção/incidência | à mão |
| 2.25 | Afilamento | idem | c_ponta/c_raiz | à mão |
| 2.26 | Enflechamento [°] | idem | atan2(x¼ponta − x¼raiz, z_ponta): só raiz → ponta (quebras não entram) | à mão |
| 2.27 | Reynolds raiz · média · ponta [mil] | idem + `voo.ts:21` | V·c/ν na condição da janela de perfis | PRÓPRIA/aprox. |
| 2.28 | Desvio das curvas [mm] e nº de estações (asa por curvas) | `asaCurvas.ts`; nota do painel | desvio máximo às curvas guia | PRÓPRIA (`teste-asa-curvas.ts`) |

### Gráficos da frente 2 (`malhaVortices.ts:52` `svgGrafico`; dados em `graficosVortices.ts`)

| Gráfico | Eixos | Teste |
|---|---|---|
| G2.1 CL × α | α (°) × CL; −4 a 12° (de 4 em 4 com > 800 painéis), ponto pedido marcado | PRÓPRIA (`teste-tela-vortices.ts`); SVG só em `roteiro-vortices-tela.cjs` |
| G2.2 CL × CDi | CDi × CL (polar só com o induzido) | idem |
| G2.3 Cm × α | α (°) × Cm | idem |
| G2.4 Carga na envergadura (cl·c/c̄) + elíptica | envergadura (mm) × cl·c/c̄ | idem |
| G2.5 cl local na envergadura | envergadura (mm) × cl | idem |
| G2.6 Desenho da asa em planta no painel | mm × mm | `painelAsa.ts` `desenhoDaAsa`: — |

## Situação deste inventário (parado no teto de contexto, 27/12/2026)

**Feitas:** frentes 1 e 2. **Faltam:** frentes 3 (arrasto total), 4 (velocidades, missão, assistente, massa e CG),
5 (geometria e massa) e 6 (WJFlow); e o fecho (total por frente, grandezas sem teste e as 10 de maior risco).

Total até aqui: frente 1 = 25 grandezas + 6 gráficos; frente 2 = 28 grandezas + 6 gráficos.

**Sem nenhum teste (frentes 1 e 2):** 1.7 centroide do perfil; 2.6 CL/CDi; 2.12 ponto neutro em % de c̄; G1.6 desenho
do perfil; G2.6 desenho da asa em planta.

**Suspeitas a conferir (nada foi mexido):**
1. `src/aerofolios/contaVortices.ts:150` `conferirVoo`: ρ usa T = 20 °C fixo em qualquer altitude (a tela escreve
   "Ar a 20 °C"); em altitude a densidade difere da atmosfera padrão, e com ela as forças em N. O mesmo vale para
   `src/comum/ar.ts:20`, em que a temperatura não depende da altitude (afeta Re e Mach).
2. 1.12–1.14: as polares nunca foram comparadas com XFOIL ou ensaio, só o porte contra o NeuralFoil original; e sem
   `pnpm pesos` essa parte do teste é pulada.

**Pistas para a continuação:** `src/aeronave/assistente.ts` (F7) está no `main`; `src/aerofolios/missao.ts`,
`src/ui/painelMissao.ts`, `src/ui/painelAeronave.ts`; `src/kernel/avaliar.ts`, `src/analises.ts`,
`src/kernel/uniao-aeronave.ts` (massa e CG), `src/aeronave/estrutura/`; `src/flow/` (`estudo.ts`, `lbm.ts`,
`main.ts`; `scripts/teste-flow.ts`).
