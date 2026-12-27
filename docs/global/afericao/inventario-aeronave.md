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

