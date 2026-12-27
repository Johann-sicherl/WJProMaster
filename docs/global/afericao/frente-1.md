# Aferição — frente 1: perfis (geometria e polares)

Conferência independente das grandezas 1.1 a 1.25 de `inventario-aeronave.md`. Aqui só se mede: o código do app não foi alterado.
**A seção 1 (casos, referências e tolerâncias) entrou num commit anterior a qualquer comparação** e não muda depois dos resultados.

## 1. Plano (fixado antes de rodar)

### 1.1 Referências e o que cada uma prova

| Sigla | Referência | Prova | Não prova |
|---|---|---|---|
| NACA | Fórmulas de 4 dígitos (e a linha 230 do 23012) escritas em `scripts/afericao-frente-1.ts`, contorno de 20 mil pontos por lado, medidas por força bruta (polígono) | geometria que o app calcula e mostra | perfis de arquivo com erro de digitalização |
| FINO | Teoria do perfil fino, integrais numéricas da linha média | ordem de grandeza e sinal de α de Cl = 0, dCl/dα e Cm | espessura, atrito, estol |
| PAINEL | Método de painéis de vórtice linear escrito no teste, antes conferido contra a solução exata de Joukowski | teto sem atrito do Cl em escoamento colado | arrasto, estol |
| PLACA | Atrito de placa plana: laminar 1,328/√Re e turbulento 0,074/Re^0,2 por face; fator de forma 1 + 2t + 60t⁴ | limites do Cd a α = 0 | valor exato do Cd |
| XFOIL | XFOIL 6.99 do repositório oficial do Ubuntu (`apt`, pacote `xfoil` 6.99.dfsg+1-3), Ncrit 9, transição livre, Mach 0, contorno NACA escrito por nós | se o app reproduz o programa que ele declara como referência | se o XFOIL (e o app) acerta o ensaio: a rede do app foi **treinada com XFOIL**, logo os dois erram juntos |
| ISA | Atmosfera padrão pelas constantes de base (T₀, L, g₀, R; Sutherland β = 1,458e−6) | densidade, pressão, viscosidade, som, Re e Mach | — |

**Ensaio publicado: nenhum.** Os endereços da NASA (dados de Ladson do 0012; relatório 824) e do acervo da UIUC deram 403 na
rede desta sessão. **Cl máximo, estol e Re baixo ficam sem referência física**: contra o XFOIL só se prova a reprodução dele.

### 1.2 Casos e tolerâncias

**G — geometria** (0012, 2412, 4415, 6409, 23012 de fuga aberta; 4412 de fuga fechada), pela fórmula do app:

| Grandeza | Tolerância | Motivo |
|---|---|---|
| Espessura e arqueamento máximos | ± 0,02 % c | a tela mostra 2 casas; 0,04 mm em corda de 200 mm |
| Posições dos máximos | ± 0,3 % c | o máximo é chato; a tela mostra 1 casa |
| Raio do bordo de ataque | ± 5 % do valor | ajuste numa faixa, não derivada; 5 % ≈ 0,15 mm em 200 mm |
| Bordo de fuga | ± 0,005 % c | valor direto |
| Área | ± 0,3 % | massa e volume da asa |
| Centroide x; y | ± 0,1 % c; ± 0,03 % c | casas da tela |
| Contorno reamostrado (pontos sobre a curva teórica) | ≤ 0,02 % c | 0,04 mm em 200 mm |
| Linha média desenhada (G1.6) contra a média vertical | ≤ 0,1 % c | desenho |

**GA — o mesmo 2412 lido de arquivo pobre** (18 pontos por lado, 4 casas, como os catálogos antigos): espessura e
arqueamento ± 0,05 % c; posições ± 1,5 % c; raio ± 20 %; fuga ± 0,02 % c; área ± 1 %; centroide ± 0,2 e ± 0,05 % c.
Motivo: o arquivo tem menos informação que a fórmula.

**A — ar e Reynolds:** p, ρ, μ, som, Re e Mach com a temperatura padrão de −500, 0, 1.000, 3.000, 8.000 e 11.000 m: ± 0,2 %
(arredondamento das constantes). Medida **sem veredito** (a temperatura é digitada): desvio do Re com 20 °C fixos em altitude.

**S — simetria do 0012** (α ↔ −α, Re 1e6): Cl e Cm opostos e Cd igual, ± 0,001.

**T — perfil fino** (0012, 2412, 4415, 6409, 23012; Re 3e6): α de Cl = 0 ± (0,3° + 10 %); dCl/dα entre 0,90 e 1,05 de 2π/rad;
Cm com Cl = 0 ± (0,005 + 15 %). Motivo: a teoria ignora espessura (+) e camada limite (−), da ordem de 10 %.

**P — painéis** (0012, 2412, 4415, 6409 de fuga fechada; Re 3e6; α 0, 2, 4, 6°): primeiro, o nosso método contra Joukowski,
Cl ± 1 %. Depois, app: Cl entre 90 % e 102 % do sem atrito (folga absoluta de 0,02 para Cl perto de zero); Cm ± 0,015.
Motivo: em Re alto e colado a camada limite tira poucos por cento da sustentação e nunca acrescenta.

**D — placa plana** (0009 e 0012, α = 0): Cd ≥ 2 × laminar em Re 5e4, 2e5, 1e6 e 3e6; Cd ≤ 2 × turbulento × fator de forma
em Re 1e6 e 3e6 (abaixo disso a bolha laminar pode passar do teto). Desigualdades, sem folga.

**X — XFOIL** (0012, 2412, 4415, 6409, 23012 em Re 5e4, 2e5, 1e6, 3e6; mais o 2412 em Re 2e5 com Ncrit 4). Trecho colado = de
−4° até 2° antes do estol do XFOIL, no máximo 10°, de 1 em 1°, só pontos convergidos; vale o **maior** desvio do trecho:

| Grandeza | Re ≥ 1e6 | Re 2e5 | Re 5e4 | Motivo |
|---|---|---|---|---|
| Cl | ± 0,05 | ± 0,08 | ± 0,12 | 0,05 ≈ 0,5° de incidência |
| Cd | ± 8 % | ± 12 % | ± 25 % | arrasto de perfil é parte do total; bolha laminar em Re baixo |
| Cm | ± 0,010 | ± 0,015 | ± 0,025 | trimagem |
| Transição (média dos desvios, x/c) | 0,03 | 0,05 | 0,10 | só carregada, não mostrada |
| Cl máximo | ± 5 % | ± 7 % | ± 12 % | 5 % ≈ 2,5 % na velocidade de estol |
| α de estol | ± 1,5° | ± 2° | ± 3° | topo chato |
| α de Cl = 0 | ± 0,3° | ± 0,3° | ± 0,6° | incidência de montagem |
| dCl/dα (XFOIL: reta de α₀ a α₀ + 6°) | ± 6 % | ± 8 % | ± 15 % | a janela da reta do app é outra |
| Melhor Cl/Cd | ± 10 % | ± 15 % | ± 25 % | soma dos erros de Cl e Cd |
| α do melhor Cl/Cd | ± 1,5° | ± 1,5° | ± 2,5° | máximo chato |

Ruído da própria referência: XFOIL com 160 e com 240 painéis, relatado ao lado. Medida **sem veredito**: XFOIL a Mach 0,3
contra o app (que ignora Mach e só avisa **acima** de 0,3).

**E — extração dos valores** (2412 e 6409, Re 2e5 e 1e6): resumo na malha de 0,5° da tela e na de 1° da varredura contra a
busca direta na própria curva do app a cada 0,05°: Cl máximo ± 0,5 %; α de estol ± 0,3°; melhor Cl/Cd ± 1 %; α₀ ± 0,05°.

**I — polar importada:** arquivo gravado pelo próprio XFOIL (2412, Re 1e6): colunas, Re, Mach e Ncrit iguais ao texto (± 1e−9).
O mesmo perfil girado 2° no arquivo: depois da correção do ângulo da corda, Cl ± 0,01 e Cd ± 3 % da polar sem giro.

## 2. Resultado (27/12/2026)

**440 de 478 casos dentro da tolerância; 38 fora.** Refazer: `pnpm pesos`, depois `pnpm exec tsx scripts/afericao-frente-1.ts --tabela`
(3 s); a referência do XFOIL (`scripts/referencia-xfoil.json`) se refaz com `--xfoil` (47 s, exige o pacote `xfoil`).

| Grupo | Passaram | Maior diferença |
|---|---|---|
| G geometria pela fórmula | 64 de 65 | raio do ataque do 6409: +6,5 %; o resto quase exato (área e centroide abaixo de 0,01 %) |
| GA perfil lido de arquivo pobre | 9 de 9 | raio −12,8 % (1,38 contra 1,59 % c) |
| A ar, Re e Mach na temperatura padrão | 36 de 36 | 0,01 % |
| S simetria · D placa plana · I importação | 3 de 3 · 8 de 8 · 8 de 8 | nenhuma |
| T perfil fino | 15 de 15 | α de Cl = 0 do 23012: −0,16°; Cm do 6409: 0,006 |
| E extração na própria curva | 32 de 32 | melhor Cl/Cd 0,26 %; Cl máximo 0,24 % |
| P painéis sem atrito | 14 de 35 | Cl do 4415 fechado: −14,7 %; Cm +0,033 (ver 2.1, item 4) |
| X XFOIL: Cl, Cd, Cm e transição | 125 de 125 | Cl 0,039 em Re ≥ 1e6 e 0,061 em Re 5e4; Cd 5,5 % em Re ≥ 1e6 e 7,8 % em Re 2e5; Cm 0,009 |
| X XFOIL: Cl máximo e α de estol | 40 de 42 | 3,7 % e 0,8°, fora o 4415 em Re 5e4 (+29 %) |
| X XFOIL: melhor Cl/Cd e o α dele | 50 de 50 | 4,3 %; 1,3° |
| X XFOIL: α de Cl = 0 | 23 de 25 | 0,17°, fora Re 5e4 |
| X XFOIL: **dCl/dα** | **13 de 25** | +71 % (6409, Re 5e4); +29 % (0012, Re 2e5) |

### 2.1 O que reprovou, causa provável e correção proposta (nada foi corrigido)

1. **dCl/dα mostrado alto demais (12 casos): defeito da extração, não da rede.** `polar.ts` `trechoReto` escolhe os 4° **mais
   íngremes**; em Re baixo a bolha laminar dá um degrau, e é ele que vira a "inclinação". Na condição padrão da tela (Re 199 mil) o
   0012 aparece com 0,151/° contra 0,117 do XFOIL e 0,110 da teoria; a Re 100 mil, 0,212. Prova: a extração do app aplicada aos pontos
   do XFOIL dá o mesmo erro (0,153), e a mesma reta de 6° nas duas curvas difere no máximo 2,2 % em Re 2e5 de fuga aberta
   (até 8,9 % em Re 5e4 e 6,4 % com fuga fechada). *Efeito:* só a linha "dCl/dα" da tabela; nenhuma outra conta a usa.
   *Correção:* reta por mínimos quadrados de α₀ a α₀ + 6° (ou até 2° antes do estol).
2. **α de Cl = 0 em Re 5e4 (2 casos).** O Cl cruza zero mais de uma vez e o app escolhe um cruzamento: o 0012, simétrico, aparece
   com −0,5°. Parte da diferença é da **nossa** referência, que toma o primeiro cruzamento (−1,28° e −2,51°): ali o valor não é único.
   *Efeito:* tabela e `alfaNoCl` da missão, só perto de Re 5e4. *Correção:* no simétrico, 0; com vários cruzamentos, o central e um aviso.
3. **Cl máximo sem estol, 4415 em Re 5e4 (2 casos).** A curva do app é quase plana depois do pico e segue subindo até o fim da faixa:
   mostra "≥ 1,06 a 22°". O XFOIL chega a 0,87 a 14° e cai (nossa extração parou antes, numa queda local: 0,82 a 10,5°).
   *Efeito:* a missão e o assistente usam o 1,06, cerca de 10 % de otimismo na velocidade de estol. O app avisa confiança baixa e estol
   não encontrado, mas o "≥" sugere folga e o assistente diz que "a área pode estar sobrando", quando pode faltar.
   *Correção:* sem queda, usar o Cl onde a inclinação cai abaixo de ~20 % da reta e trocar o texto do aviso.
4. **Painéis (19 casos): a premissa da nossa tolerância estava errada; não é defeito do app.** Supusemos perda viscosa de até 10 %; com
   fuga fechada em Re 3e6 o próprio XFOIL perde de 9 a 18 % entre 2° e 4° (0012 a 4°: sem atrito 0,482, com atrito 0,401; app 0,411).
   A tolerância não foi mudada. O painel concorda com o XFOIL sem atrito em 0,5 %.
5. **Painéis contra Joukowski arqueado (2 casos): limite da nossa referência**, −3,4 % com 200 painéis e −1,5 % com 400, por causa da
   fuga em cúspide. Os perfis NACA não têm cúspide.
6. **Raio do ataque do 6409, +6,5 % (1 caso).** `raioDoAtaque` mede a espessura na vertical, e o nariz desse perfil é inclinado ~17°.
   *Efeito:* 0,12 mm em corda de 200 mm. *Correção:* medir perpendicular à linha média no nariz. Prioridade baixa.

### 2.2 Avisos para quem projeta (sem reprovação)

- **Fuga fechada ou aberta muda o resultado.** No 0012 a 4°, Re 3e6, fechar os 0,25 % da fuga baixa o Cl de 0,442 para 0,411 no app
  (−7 %), e o XFOIL faz o mesmo. Um `.dat` de fuga fechada e o NACA da fórmula não são comparáveis direto. Sem ensaio, não sabemos qual
  está mais perto do real.
- **Altitude com 20 °C fixos:** a temperatura não acompanha a altitude. A 3.000 m, Re −14 % e densidade −8 % contra a atmosfera padrão;
  a 1.000 m, −7 % e −4 %. *Proposta:* sugerir a temperatura padrão da altitude quando ela mudar.
- **Mach:** já a Mach 0,3, onde o app ainda não avisa, o XFOIL dá Cl máximo 8 % menor, Cd até 17 % diferente e Cl até 0,05 maior.
  *Proposta:* avisar a partir de 0,2.

### 2.3 O que não foi verificado

- Nenhum ensaio publicado (rede bloqueada). Cl máximo, estol e Re baixo só foram comparados com o XFOIL, do qual a rede foi treinada.
- Perfis reais de catálogo (Eppler, Selig, Clark Y), espessuras acima de 15 %, Ncrit diferente de 9 (só um caso, com 4), Re abaixo de
  5e4 ou acima de 3e6, e a região depois do estol.
- Família pelo nome (1.8), confiança (1.16) e desvio da forma (1.25). Os gráficos na tela e o G1.6 só tiveram dados e código conferidos;
  o navegador não foi aberto.

### 2.4 Mudanças depois do commit do plano

- **Casos acrescentados depois de ver resultados:** quatro de fuga fechada contra o XFOIL, com as tolerâncias já fixadas para o grupo X.
- **6409 em Re 2e5:** a descida de α do XFOIL parou em −4°; uma segunda varredura, de −10° para cima, completou os pontos.
- **XFOIL do Ubuntu:** aborta em qualquer exceção de ponto flutuante (opção de compilação). Um calço desliga só essa parada.
- O 2412 com 240 painéis em Re 2e5 travou depois de 17,5° e foi encerrado; ele só serve para medir o ruído da referência.

### 2.5 Medidas sem veredito

- Re com 20 °C fixos a -500 m: 211308 contra 213553 da atmosfera padrão (-1.1 %); densidade -0.6 %
- Re com 20 °C fixos a 0 m: 199212 contra 205378 da atmosfera padrão (-3.0 %); densidade -1.7 %
- Re com 20 °C fixos a 1000 m: 176700 contra 189717 da atmosfera padrão (-6.9 %); densidade -3.9 %
- Re com 20 °C fixos a 3000 m: 137838 contra 161028 da atmosfera padrão (-14.4 %); densidade -8.4 %
- Re com 20 °C fixos a 8000 m: 69992 contra 103192 da atmosfera padrão (-32.2 %); densidade -19.4 %
- Re com 20 °C fixos a 11000 m: 44496 contra 76797 da atmosfera padrão (-42.1 %); densidade -26.1 %
- X 2412 Re 3000000: o XFOIL não mostrou queda depois do pico (maior Cl 1.7601 a 18.5°); app 1.7701 a 18.27° — sem veredito
- X 4415 Re 200000: o XFOIL não mostrou queda depois do pico (maior Cl 1.4560 a 19.5°); app 1.4677 a 19.50° — sem veredito
- X 4415 Re 3000000: o XFOIL não mostrou queda depois do pico (maior Cl 1.8087 a 18°); app 1.8082 a 17.73° — sem veredito
- X 2412 fuga fechada Re 3000000: o XFOIL não mostrou queda depois do pico (maior Cl 1.6582 a 18.5°); app 1.6835 a 18.43° — sem veredito
- dCl/dα pela MESMA reta (α₀ a α₀ + 6°) na curva do app e na do XFOIL: 0012 Re 50000 8.2 % · 0012 Re 200000 0.3 % · 0012 Re 1000000 -1.5 % · 0012 Re 3000000 0.6 % · 2412 Re 50000 2.8 % · 2412 Re 200000 -1.7 % · 2412 Re 1000000 -1.0 % · 2412 Re 3000000 -0.3 % · 4415 Re 50000 -4.9 % · 4415 Re 200000 -1.4 % · 4415 Re 1000000 0.2 % · 4415 Re 3000000 -0.2 % · 6409 Re 50000 5.6 % · 6409 Re 200000 2.2 % · 6409 Re 1000000 -0.0 % · 6409 Re 3000000 1.0 % · 23012 Re 50000 -8.9 % · 23012 Re 200000 2.0 % · 23012 Re 1000000 0.2 % · 23012 Re 3000000 0.6 % · 2412 Re 200000 Ncrit 4 -0.4 % · 0012 fuga fechada Re 3000000 1.8 % · 2412 fuga fechada Re 200000 -6.3 % · 2412 fuga fechada Re 3000000 2.5 % · 4415 fuga fechada Re 1000000 6.4 %
- XFOIL, 2412 Re 50000, 160 → 240 painéis: Cl até 0.01400, Cd até 2.7 %, Cm até 0.00170; Cl máx. 1.1732 → 1.1797; melhor Cl/Cd 32.33 → 32.47
- XFOIL, 2412 Re 200000, 160 → 240 painéis: Cl até 0.00200, Cd até 0.4 %, Cm até 4.00e-4; Cl máx. 1.3151 → 1.3265; melhor Cl/Cd 66.73 → 66.72
- XFOIL, 2412 Re 1000000, 160 → 240 painéis: Cl até 0.00140, Cd até 0.5 %, Cm até 2.00e-4; Cl máx. 1.5252 → 1.5225; melhor Cl/Cd 103.06 → 102.77
- XFOIL, 2412 Re 3000000, 160 → 240 painéis: Cl até 6.00e-4, Cd até 0.8 %, Cm até 1.00e-4; Cl máx. 1.7601 → 1.7597; melhor Cl/Cd 116.61 → 116.23
- XFOIL, 2412 Re 1000000, Mach 0 → 0,3: Cl até 0.05030, Cd até 16.8 %, Cm até 0.01350; Cl máx. 1.5252 → 1.4055; melhor Cl/Cd 103.06 → 102.55
- Valores mostrados para o 0012 por Re (α de Cl = 0; dCl/dα): 40 mil -0.00°, 0.176 · 50 mil -0.52°, 0.160 · 70 mil 0.00°, 0.166 · 100 mil 0.00°, 0.212 · 150 mil -0.00°, 0.190 · 200 mil -0.00°, 0.151 · 300 mil 0.00°, 0.138 · 500 mil 0.00°, 0.128 · 1000 mil -0.00°, 0.113 · 3000 mil -0.00°, 0.111
- Valores mostrados para o 2412 por Re (α de Cl = 0; dCl/dα): 40 mil 0.79°, 0.148 · 50 mil 0.32°, 0.152 · 70 mil -0.81°, 0.168 · 100 mil -1.32°, 0.188 · 150 mil -1.76°, 0.164 · 200 mil -2.07°, 0.143 · 300 mil -2.29°, 0.140 · 500 mil -2.29°, 0.130 · 1000 mil -2.26°, 0.114 · 3000 mil -2.20°, 0.110
- Valores mostrados para o 23012 por Re (α de Cl = 0; dCl/dα): 40 mil 0.07°, 0.161 · 50 mil -0.43°, 0.135 · 70 mil -1.28°, 0.182 · 100 mil -1.35°, 0.190 · 150 mil -1.22°, 0.175 · 200 mil -1.17°, 0.140 · 300 mil -1.20°, 0.135 · 500 mil -1.20°, 0.131 · 1000 mil -1.22°, 0.119 · 3000 mil -1.26°, 0.111

### 2.6 Tabela completa

| Caso | App | Referência | Diferença | Tolerância | Passou |
|---|---|---|---|---|---|
| G 0012 espessura máx. [% c] | 12.00 | 12.00 | 1.01e-7 | ± 0.02000 | sim |
| G 0012 posição da espessura [% c] | 29.98 | 29.98 | 0.00280 | ± 0.3000 | sim |
| G 0012 arqueamento máx. [% c] | 0 | 0 | 0 | ± 0.02000 | sim |
| G 0012 raio do ataque [% c] | 1.5871 | 1.5867 | 0.02 % | ± 5 % | sim |
| G 0012 bordo de fuga [% c] | 0.2520 | 0.2520 | -3.33e-15 | ± 0.00500 | sim |
| G 0012 área [c²] | 0.08221 | 0.08221 | 0.00 % | ± 0.3 % | sim |
| G 0012 centroide x [% c] | 42.04 | 42.04 | -1.56e-7 | ± 0.1000 | sim |
| G 0012 centroide y [% c] | 0 | 8.21e-18 | -8.21e-18 | ± 0.03000 | sim |
| G 0012 contorno: maior desvio [% c] | 9.34e-7 | 0 | 9.34e-7 | ± 0.02000 | sim |
| G 0012 linha média desenhada: maior desvio [% c] | 0 | 0 | 0 | ± 0.1000 | sim |
| G 2412 espessura máx. [% c] | 12.01 | 12.01 | 1.04e-7 | ± 0.02000 | sim |
| G 2412 posição da espessura [% c] | 29.90 | 29.90 | 0.00424 | ± 0.3000 | sim |
| G 2412 arqueamento máx. [% c] | 2.0000 | 2.0000 | 2.04e-5 | ± 0.02000 | sim |
| G 2412 posição do arqueamento [% c] | 40.24 | 40.22 | 0.01897 | ± 0.3000 | sim |
| G 2412 raio do ataque [% c] | 1.5938 | 1.5867 | 0.44 % | ± 5 % | sim |
| G 2412 bordo de fuga [% c] | 0.2520 | 0.2520 | -3.28e-15 | ± 0.00500 | sim |
| G 2412 área [c²] | 0.08228 | 0.08228 | 0.00 % | ± 0.3 % | sim |
| G 2412 centroide x [% c] | 42.03 | 42.03 | -1.57e-7 | ± 0.1000 | sim |
| G 2412 centroide y [% c] | 1.5586 | 1.5586 | 9.42e-8 | ± 0.03000 | sim |
| G 2412 contorno: maior desvio [% c] | 5.84e-6 | 0 | 5.84e-6 | ± 0.02000 | sim |
| G 2412 linha média desenhada: maior desvio [% c] | 0.00355 | 0 | 0.00355 | ± 0.1000 | sim |
| G 4415 espessura máx. [% c] | 15.02 | 15.02 | 1.91e-7 | ± 0.02000 | sim |
| G 4415 posição da espessura [% c] | 29.68 | 29.68 | -0.00442 | ± 0.3000 | sim |
| G 4415 arqueamento máx. [% c] | 4.0002 | 4.0001 | 3.74e-5 | ± 0.02000 | sim |
| G 4415 posição do arqueamento [% c] | 40.33 | 40.36 | -0.02724 | ± 0.3000 | sim |
| G 4415 raio do ataque [% c] | 2.4978 | 2.4793 | 0.75 % | ± 5 % | sim |
| G 4415 bordo de fuga [% c] | 0.3150 | 0.3150 | -4.05e-15 | ± 0.00500 | sim |
| G 4415 área [c²] | 0.1031 | 0.1031 | 0.00 % | ± 0.3 % | sim |
| G 4415 centroide x [% c] | 41.99 | 41.99 | -1.27e-7 | ± 0.1000 | sim |
| G 4415 centroide y [% c] | 3.1319 | 3.1319 | 2.14e-7 | ± 0.03000 | sim |
| G 4415 contorno: maior desvio [% c] | 2.66e-5 | 0 | 2.66e-5 | ± 0.02000 | sim |
| G 4415 linha média desenhada: maior desvio [% c] | 0.00264 | 0 | 0.00264 | ± 0.1000 | sim |
| G 6409 espessura máx. [% c] | 9.0295 | 9.0295 | 1.12e-7 | ± 0.02000 | sim |
| G 6409 posição da espessura [% c] | 29.22 | 29.22 | 0.00390 | ± 0.3000 | sim |
| G 6409 arqueamento máx. [% c] | 6.0001 | 6.0000 | 5.85e-5 | ± 0.02000 | sim |
| G 6409 posição do arqueamento [% c] | 40.17 | 40.12 | 0.04605 | ± 0.3000 | sim |
| G 6409 raio do ataque [% c] | 0.9503 | 0.8925 | 6.48 % | ± 5 % | **NÃO** |
| G 6409 bordo de fuga [% c] | 0.1890 | 0.1890 | -2.41e-15 | ± 0.00500 | sim |
| G 6409 área [c²] | 0.06214 | 0.06214 | 0.00 % | ± 0.3 % | sim |
| G 6409 centroide x [% c] | 41.93 | 41.93 | -2.28e-7 | ± 0.1000 | sim |
| G 6409 centroide y [% c] | 4.6430 | 4.6430 | 2.45e-7 | ± 0.03000 | sim |
| G 6409 contorno: maior desvio [% c] | 2.05e-5 | 0 | 2.05e-5 | ± 0.02000 | sim |
| G 6409 linha média desenhada: maior desvio [% c] | 0.00544 | 0 | 0.00544 | ± 0.1000 | sim |
| G 23012 espessura máx. [% c] | 12.01 | 12.01 | 7.07e-8 | ± 0.02000 | sim |
| G 23012 posição da espessura [% c] | 29.98 | 29.98 | 0.00318 | ± 0.3000 | sim |
| G 23012 arqueamento máx. [% c] | 1.8401 | 1.8401 | 2.18e-8 | ± 0.02000 | sim |
| G 23012 posição do arqueamento [% c] | 14.35 | 14.35 | 0.00191 | ± 0.3000 | sim |
| G 23012 raio do ataque [% c] | 1.6270 | 1.5867 | 2.54 % | ± 5 % | sim |
| G 23012 bordo de fuga [% c] | 0.2520 | 0.2520 | -3.33e-15 | ± 0.00500 | sim |
| G 23012 área [c²] | 0.08231 | 0.08231 | 0.00 % | ± 0.3 % | sim |
| G 23012 centroide x [% c] | 42.00 | 42.00 | -1.61e-7 | ± 0.1000 | sim |
| G 23012 centroide y [% c] | 1.2178 | 1.2178 | 7.74e-9 | ± 0.03000 | sim |
| G 23012 contorno: maior desvio [% c] | 2.53e-6 | 0 | 2.53e-6 | ± 0.02000 | sim |
| G 23012 linha média desenhada: maior desvio [% c] | 0.00514 | 0 | 0.00514 | ± 0.1000 | sim |
| G 4412 fechado espessura máx. [% c] | 12.02 | 12.02 | 1.42e-7 | ± 0.02000 | sim |
| G 4412 fechado posição da espessura [% c] | 29.63 | 29.63 | 0.00429 | ± 0.3000 | sim |
| G 4412 fechado arqueamento máx. [% c] | 4.0001 | 4.0001 | 4.08e-5 | ± 0.02000 | sim |
| G 4412 fechado posição do arqueamento [% c] | 40.24 | 40.23 | 0.01029 | ± 0.3000 | sim |
| G 4412 fechado raio do ataque [% c] | 1.6165 | 1.5867 | 1.88 % | ± 5 % | sim |
| G 4412 fechado bordo de fuga [% c] | 0 | 3.30e-15 | -3.30e-15 | ± 0.00500 | sim |
| G 4412 fechado área [c²] | 0.08199 | 0.08199 | 0.00 % | ± 0.3 % | sim |
| G 4412 fechado centroide x [% c] | 41.74 | 41.74 | -1.59e-7 | ± 0.1000 | sim |
| G 4412 fechado centroide y [% c] | 3.1228 | 3.1228 | 1.89e-7 | ± 0.03000 | sim |
| G 4412 fechado contorno: maior desvio [% c] | 1.50e-5 | 0 | 1.50e-5 | ± 0.02000 | sim |
| G 4412 fechado linha média desenhada: maior desvio [% c] | 0.00339 | 0 | 0.00339 | ± 0.1000 | sim |
| GA 2412 de arquivo espessura máx. [% c] | 12.01 | 12.01 | 0.00591 | ± 0.05000 | sim |
| GA 2412 de arquivo posição da espessura [% c] | 29.89 | 29.90 | -0.01068 | ± 1.5000 | sim |
| GA 2412 de arquivo arqueamento máx. [% c] | 1.9973 | 2.0000 | -0.00273 | ± 0.05000 | sim |
| GA 2412 de arquivo posição do arqueamento [% c] | 40.70 | 40.22 | 0.4822 | ± 1.5000 | sim |
| GA 2412 de arquivo raio do ataque [% c] | 1.3837 | 1.5867 | -12.79 % | ± 20 % | sim |
| GA 2412 de arquivo bordo de fuga [% c] | 0.2608 | 0.2520 | 0.00877 | ± 0.02000 | sim |
| GA 2412 de arquivo área [c²] | 0.08230 | 0.08228 | 0.02 % | ± 1 % | sim |
| GA 2412 de arquivo centroide x [% c] | 42.03 | 42.03 | -0.00409 | ± 0.2000 | sim |
| GA 2412 de arquivo centroide y [% c] | 1.5584 | 1.5586 | -2.03e-4 | ± 0.05000 | sim |
| A -500 m pressão [Pa] | 107478 | 107478 | 0.00 % | ± 0.2 % | sim |
| A -500 m densidade [kg/m³] | 1.2849 | 1.2849 | 0.00 % | ± 0.2 % | sim |
| A -500 m viscosidade [Pa·s] | 1.80e-5 | 1.81e-5 | -0.00 % | ± 0.2 % | sim |
| A -500 m som [m/s] | 342.21 | 342.21 | -0.00 % | ± 0.2 % | sim |
| A -500 m Re | 213565 | 213553 | 0.01 % | ± 0.2 % | sim |
| A -500 m Mach | 0.04383 | 0.04383 | 0.00 % | ± 0.2 % | sim |
| A 0 m pressão [Pa] | 101325 | 101325 | 0.00 % | ± 0.2 % | sim |
| A 0 m densidade [kg/m³] | 1.2250 | 1.2250 | 0.00 % | ± 0.2 % | sim |
| A 0 m viscosidade [Pa·s] | 1.79e-5 | 1.79e-5 | -0.00 % | ± 0.2 % | sim |
| A 0 m som [m/s] | 340.29 | 340.29 | -0.00 % | ± 0.2 % | sim |
| A 0 m Re | 205390 | 205378 | 0.01 % | ± 0.2 % | sim |
| A 0 m Mach | 0.04408 | 0.04408 | 0.00 % | ± 0.2 % | sim |
| A 1000 m pressão [Pa] | 89875 | 89875 | -0.00 % | ± 0.2 % | sim |
| A 1000 m densidade [kg/m³] | 1.1117 | 1.1116 | 0.00 % | ± 0.2 % | sim |
| A 1000 m viscosidade [Pa·s] | 1.76e-5 | 1.76e-5 | -0.00 % | ± 0.2 % | sim |
| A 1000 m som [m/s] | 336.43 | 336.43 | -0.00 % | ± 0.2 % | sim |
| A 1000 m Re | 189727 | 189717 | 0.01 % | ± 0.2 % | sim |
| A 1000 m Mach | 0.04459 | 0.04459 | 0.00 % | ± 0.2 % | sim |
| A 3000 m pressão [Pa] | 70109 | 70109 | -0.00 % | ± 0.2 % | sim |
| A 3000 m densidade [kg/m³] | 0.9091 | 0.9091 | 0.00 % | ± 0.2 % | sim |
| A 3000 m viscosidade [Pa·s] | 1.69e-5 | 1.69e-5 | -0.00 % | ± 0.2 % | sim |
| A 3000 m som [m/s] | 328.58 | 328.58 | -0.00 % | ± 0.2 % | sim |
| A 3000 m Re | 161037 | 161028 | 0.01 % | ± 0.2 % | sim |
| A 3000 m Mach | 0.04565 | 0.04565 | 0.00 % | ± 0.2 % | sim |
| A 8000 m pressão [Pa] | 35600 | 35600 | -0.00 % | ± 0.2 % | sim |
| A 8000 m densidade [kg/m³] | 0.5252 | 0.5252 | 0.00 % | ± 0.2 % | sim |
| A 8000 m viscosidade [Pa·s] | 1.53e-5 | 1.53e-5 | -0.00 % | ± 0.2 % | sim |
| A 8000 m som [m/s] | 308.06 | 308.06 | -0.00 % | ± 0.2 % | sim |
| A 8000 m Re | 103198 | 103192 | 0.01 % | ± 0.2 % | sim |
| A 8000 m Mach | 0.04869 | 0.04869 | 0.00 % | ± 0.2 % | sim |
| A 11000 m pressão [Pa] | 22632 | 22632 | -0.00 % | ± 0.2 % | sim |
| A 11000 m densidade [kg/m³] | 0.3639 | 0.3639 | 0.00 % | ± 0.2 % | sim |
| A 11000 m viscosidade [Pa·s] | 1.42e-5 | 1.42e-5 | -0.00 % | ± 0.2 % | sim |
| A 11000 m som [m/s] | 295.07 | 295.07 | -0.00 % | ± 0.2 % | sim |
| A 11000 m Re | 76801 | 76797 | 0.01 % | ± 0.2 % | sim |
| A 11000 m Mach | 0.05084 | 0.05084 | 0.00 % | ± 0.2 % | sim |
| S 0012 Cl(α) + Cl(−α), maior | 1.33e-15 | 0 | 1.33e-15 | ± 0.00100 | sim |
| S 0012 Cd(α) − Cd(−α), maior | 9.02e-17 | 0 | 9.02e-17 | ± 0.00100 | sim |
| S 0012 Cm(α) + Cm(−α), maior | 3.99e-16 | 0 | 3.99e-16 | ± 0.00100 | sim |
| T 0012 α de Cl = 0 [°] | -5.55e-15 | 0 | -5.55e-15 | ± 0.3000 | sim |
| T 0012 dCl/dα [1/°] | 0.1109 | 0.1097 | 1.14 % | 0.09870 a 0.1151 | sim |
| T 0012 Cm com Cl = 0 | -1.79e-16 | 0 | -1.79e-16 | ± 0.00500 | sim |
| T 2412 α de Cl = 0 [°] | -2.2039 | -2.0772 | -0.1267 | ± 0.5077 | sim |
| T 2412 dCl/dα [1/°] | 0.1096 | 0.1097 | -0.07 % | 0.09870 a 0.1151 | sim |
| T 2412 Cm com Cl = 0 | -0.05274 | -0.05312 | 3.80e-4 | ± 0.01297 | sim |
| T 4415 α de Cl = 0 [°] | -4.2994 | -4.1545 | -0.1449 | ± 0.7154 | sim |
| T 4415 dCl/dα [1/°] | 0.1125 | 0.1097 | 2.60 % | 0.09870 a 0.1151 | sim |
| T 4415 Cm com Cl = 0 | -0.1013 | -0.1062 | 0.00498 | ± 0.02094 | sim |
| T 6409 α de Cl = 0 [°] | -6.3021 | -6.2317 | -0.07043 | ± 0.9232 | sim |
| T 6409 dCl/dα [1/°] | 0.1112 | 0.1097 | 1.37 % | 0.09870 a 0.1151 | sim |
| T 6409 Cm com Cl = 0 | -0.1538 | -0.1594 | 0.00559 | ± 0.02890 | sim |
| T 23012 α de Cl = 0 [°] | -1.2569 | -1.0936 | -0.1633 | ± 0.4094 | sim |
| T 23012 dCl/dα [1/°] | 0.1111 | 0.1097 | 1.35 % | 0.09870 a 0.1151 | sim |
| T 23012 Cm com Cl = 0 | -0.00983 | -0.01284 | 0.00301 | ± 0.00693 | sim |
| P painéis × Joukowski (e 0.1, f 0, α 5°) Cl | 0.5946 | 0.5974 | -0.47 % | ± 1 % | sim |
| P painéis × Joukowski (e 0.1, f 0.1, α 0°) Cl | 0.6022 | 0.6231 | -3.35 % | ± 1 % | **NÃO** |
| P painéis × Joukowski (e 0.1, f 0.1, α 5°) Cl | 1.1975 | 1.2181 | -1.69 % | ± 1 % | **NÃO** |
| P 0012 α 0° Cl | 5.55e-17 | -1.04e-15 | 1.09e-15 | -0.02000 a 0.02000 | sim |
| P 0012 α 0° Cm | 4.44e-17 | -3.63e-16 | 4.07e-16 | ± 0.01500 | sim |
| P 0012 α 2° Cl | 0.2081 | 0.2402 | -13.38 % | 0.2162 a 0.2602 | **NÃO** |
| P 0012 α 2° Cm | 0.00382 | -0.00293 | 0.00675 | ± 0.01500 | sim |
| P 0012 α 4° Cl | 0.4105 | 0.4801 | -14.49 % | 0.4321 a 0.5001 | **NÃO** |
| P 0012 α 4° Cm | 0.00856 | -0.00585 | 0.01441 | ± 0.01500 | sim |
| P 0012 α 6° Cl | 0.6256 | 0.7193 | -13.02 % | 0.6473 a 0.7393 | **NÃO** |
| P 0012 α 6° Cm | 0.01080 | -0.00874 | 0.01955 | ± 0.01500 | **NÃO** |
| P 2412 α 0° Cl | 0.2366 | 0.2582 | -8.34 % | 0.2324 a 0.2782 | sim |
| P 2412 α 0° Cm | -0.05038 | -0.05522 | 0.00484 | ± 0.01500 | sim |
| P 2412 α 2° Cl | 0.4415 | 0.4982 | -11.38 % | 0.4484 a 0.5182 | **NÃO** |
| P 2412 α 2° Cm | -0.04603 | -0.05827 | 0.01224 | ± 0.01500 | sim |
| P 2412 α 4° Cl | 0.6540 | 0.7377 | -11.35 % | 0.6639 a 0.7577 | **NÃO** |
| P 2412 α 4° Cm | -0.04307 | -0.06136 | 0.01829 | ± 0.01500 | **NÃO** |
| P 2412 α 6° Cl | 0.9005 | 0.9762 | -7.75 % | 0.8785 a 0.9962 | sim |
| P 2412 α 6° Cm | -0.04898 | -0.06448 | 0.01550 | ± 0.01500 | **NÃO** |
| P 4415 α 0° Cl | 0.4560 | 0.5319 | -14.27 % | 0.4787 a 0.5519 | **NÃO** |
| P 4415 α 0° Cm | -0.09446 | -0.1111 | 0.01664 | ± 0.01500 | **NÃO** |
| P 4415 α 2° Cl | 0.6632 | 0.7773 | -14.68 % | 0.6995 a 0.7973 | **NÃO** |
| P 4415 α 2° Cm | -0.09095 | -0.1154 | 0.02443 | ± 0.01500 | **NÃO** |
| P 4415 α 4° Cl | 0.8740 | 1.0217 | -14.46 % | 0.9196 a 1.0422 | **NÃO** |
| P 4415 α 4° Cm | -0.08675 | -0.1198 | 0.03303 | ± 0.01500 | **NÃO** |
| P 4415 α 6° Cl | 1.1252 | 1.2649 | -11.04 % | 1.1384 a 1.2902 | **NÃO** |
| P 4415 α 6° Cm | -0.09271 | -0.1243 | 0.03158 | ± 0.01500 | **NÃO** |
| P 6409 α 0° Cl | 0.6913 | 0.7464 | -7.38 % | 0.6718 a 0.7664 | sim |
| P 6409 α 0° Cm | -0.1499 | -0.1632 | 0.01325 | ± 0.01500 | sim |
| P 6409 α 2° Cl | 0.9049 | 0.9808 | -7.74 % | 0.8827 a 1.0008 | sim |
| P 6409 α 2° Cm | -0.1494 | -0.1661 | 0.01665 | ± 0.01500 | **NÃO** |
| P 6409 α 4° Cl | 1.1129 | 1.2141 | -8.33 % | 1.0926 a 1.2383 | sim |
| P 6409 α 4° Cm | -0.1460 | -0.1691 | 0.02308 | ± 0.01500 | **NÃO** |
| P 6409 α 6° Cl | 1.3084 | 1.4458 | -9.51 % | 1.3013 a 1.4748 | sim |
| P 6409 α 6° Cm | -0.1413 | -0.1722 | 0.03091 | ± 0.01500 | **NÃO** |
| D 0009 Re 50000 Cd a α = 0 | 0.01643 | 0.01188 | 38.30 % | 0.01188 a ∞ | sim |
| D 0009 Re 200000 Cd a α = 0 | 0.00928 | 0.00594 | 56.21 % | 0.00594 a ∞ | sim |
| D 0009 Re 1000000 Cd a α = 0 | 0.00442 | 0.00266 | 66.32 % | 0.00266 a 0.01106 | sim |
| D 0009 Re 3000000 Cd a α = 0 | 0.00454 | 0.00153 | 196.21 % | 0.00153 a 0.00887 | sim |
| D 0012 Re 50000 Cd a α = 0 | 0.02092 | 0.01188 | 76.13 % | 0.01188 a ∞ | sim |
| D 0012 Re 200000 Cd a α = 0 | 0.00981 | 0.00594 | 65.11 % | 0.00594 a ∞ | sim |
| D 0012 Re 1000000 Cd a α = 0 | 0.00535 | 0.00266 | 101.56 % | 0.00266 a 0.01170 | sim |
| D 0012 Re 3000000 Cd a α = 0 | 0.00520 | 0.00153 | 239.10 % | 0.00153 a 0.00939 | sim |
| E 2412 Re 200000 malha 0,5° Cl máx. | 1.3363 | 1.3363 | -0.00 % | ± 0.5 % | sim |
| E 2412 Re 200000 malha 0,5° α de estol [°] | 13.67 | 13.65 | 0.01676 | ± 0.3000 | sim |
| E 2412 Re 200000 malha 0,5° melhor Cl/Cd | 66.72 | 66.69 | 0.04 % | ± 1 % | sim |
| E 2412 Re 200000 malha 0,5° α de Cl = 0 [°] | -2.0746 | -2.0763 | 0.00169 | ± 0.05000 | sim |
| E 2412 Re 200000 malha 1° Cl máx. | 1.3368 | 1.3363 | 0.04 % | ± 0.5 % | sim |
| E 2412 Re 200000 malha 1° α de estol [°] | 13.65 | 13.65 | -5.62e-4 | ± 0.3000 | sim |
| E 2412 Re 200000 malha 1° melhor Cl/Cd | 66.81 | 66.69 | 0.18 % | ± 1 % | sim |
| E 2412 Re 200000 malha 1° α de Cl = 0 [°] | -2.0718 | -2.0763 | 0.00456 | ± 0.05000 | sim |
| E 2412 Re 1000000 malha 0,5° Cl máx. | 1.5263 | 1.5263 | 0.00 % | ± 0.5 % | sim |
| E 2412 Re 1000000 malha 0,5° α de estol [°] | 15.89 | 15.90 | -0.00502 | ± 0.3000 | sim |
| E 2412 Re 1000000 malha 0,5° melhor Cl/Cd | 102.20 | 102.23 | -0.03 % | ± 1 % | sim |
| E 2412 Re 1000000 malha 0,5° α de Cl = 0 [°] | -2.2564 | -2.2576 | 0.00120 | ± 0.05000 | sim |
| E 2412 Re 1000000 malha 1° Cl máx. | 1.5263 | 1.5263 | 0.00 % | ± 0.5 % | sim |
| E 2412 Re 1000000 malha 1° α de estol [°] | 15.88 | 15.90 | -0.02426 | ± 0.3000 | sim |
| E 2412 Re 1000000 malha 1° melhor Cl/Cd | 101.99 | 102.23 | -0.24 % | ± 1 % | sim |
| E 2412 Re 1000000 malha 1° α de Cl = 0 [°] | -2.2545 | -2.2576 | 0.00307 | ± 0.05000 | sim |
| E 6409 Re 200000 malha 0,5° Cl máx. | 1.4838 | 1.4843 | -0.03 % | ± 0.5 % | sim |
| E 6409 Re 200000 malha 0,5° α de estol [°] | 8.3290 | 8.3000 | 0.02898 | ± 0.3000 | sim |
| E 6409 Re 200000 malha 0,5° melhor Cl/Cd | 88.57 | 88.55 | 0.03 % | ± 1 % | sim |
| E 6409 Re 200000 malha 0,5° α de Cl = 0 [°] | -5.1097 | -5.1020 | -0.00768 | ± 0.05000 | sim |
| E 6409 Re 200000 malha 1° Cl máx. | 1.4807 | 1.4843 | -0.24 % | ± 0.5 % | sim |
| E 6409 Re 200000 malha 1° α de estol [°] | 8.2714 | 8.3000 | -0.02862 | ± 0.3000 | sim |
| E 6409 Re 200000 malha 1° melhor Cl/Cd | 88.78 | 88.55 | 0.26 % | ± 1 % | sim |
| E 6409 Re 200000 malha 1° α de Cl = 0 [°] | -5.1170 | -5.1020 | -0.01498 | ± 0.05000 | sim |
| E 6409 Re 1000000 malha 0,5° Cl máx. | 1.6588 | 1.6588 | 0.00 % | ± 0.5 % | sim |
| E 6409 Re 1000000 malha 0,5° α de estol [°] | 13.84 | 13.85 | -0.01420 | ± 0.3000 | sim |
| E 6409 Re 1000000 malha 0,5° melhor Cl/Cd | 152.45 | 152.45 | 0.00 % | ± 1 % | sim |
| E 6409 Re 1000000 malha 0,5° α de Cl = 0 [°] | -6.3899 | -6.3899 | -8.08e-5 | ± 0.05000 | sim |
| E 6409 Re 1000000 malha 1° Cl máx. | 1.6588 | 1.6588 | -0.00 % | ± 0.5 % | sim |
| E 6409 Re 1000000 malha 1° α de estol [°] | 13.84 | 13.85 | -0.01064 | ± 0.3000 | sim |
| E 6409 Re 1000000 malha 1° melhor Cl/Cd | 152.50 | 152.45 | 0.03 % | ± 1 % | sim |
| E 6409 Re 1000000 malha 1° α de Cl = 0 [°] | -6.3881 | -6.3899 | 0.00180 | ± 0.05000 | sim |
| X 0012 Re 50000 Cl, pior (α 1°) | 0.01034 | -0.02840 | 0.03874 | ± 0.1200 | sim |
| X 0012 Re 50000 Cd, pior (α -2°) | 0.02401 | 0.02463 | -2.51 % | ± 25 % | sim |
| X 0012 Re 50000 Cm, pior (α -1°) | -0.00977 | -0.01550 | 0.00573 | ± 0.02500 | sim |
| X 0012 Re 50000 transição sup., desvio médio | 0.00432 | 0 | 0.00432 | ± 0.1000 | sim |
| X 0012 Re 50000 transição inf., desvio médio | 8.42e-4 | 0 | 8.42e-4 | ± 0.1000 | sim |
| X 0012 Re 50000 Cl máximo | 0.8801 | 0.8693 | 1.24 % | ± 12 % | sim |
| X 0012 Re 50000 α de estol [°] | 9.0469 | 9.0000 | 0.04690 | ± 3.0000 | sim |
| X 0012 Re 50000 α de Cl = 0 [°] | -0.5239 | -1.2812 | 0.7573 | ± 0.6000 | **NÃO** |
| X 0012 Re 50000 dCl/dα [1/°] | 0.1598 | 0.1254 | 27.44 % | ± 15 % | **NÃO** |
| X 0012 Re 50000 melhor Cl/Cd | 24.91 | 25.62 | -2.78 % | ± 25 % | sim |
| X 0012 Re 50000 α do melhor Cl/Cd [°] | 5.1865 | 5.0000 | 0.1865 | ± 2.5000 | sim |
| X 0012 Re 200000 Cl, pior (α 10°) | 1.0182 | 1.0069 | 0.01132 | ± 0.08000 | sim |
| X 0012 Re 200000 Cd, pior (α 0°) | 0.00981 | 0.01018 | -3.68 % | ± 12 % | sim |
| X 0012 Re 200000 Cm, pior (α 4°) | -0.01571 | -0.01440 | -0.00131 | ± 0.01500 | sim |
| X 0012 Re 200000 transição sup., desvio médio | 0.00808 | 0 | 0.00808 | ± 0.05000 | sim |
| X 0012 Re 200000 transição inf., desvio médio | 0.00431 | 0 | 0.00431 | ± 0.05000 | sim |
| X 0012 Re 200000 Cl máximo | 1.1211 | 1.1071 | 1.27 % | ± 7 % | sim |
| X 0012 Re 200000 α de estol [°] | 12.06 | 12.50 | -0.4352 | ± 2.0000 | sim |
| X 0012 Re 200000 α de Cl = 0 [°] | -3.89e-16 | 0 | -3.89e-16 | ± 0.3000 | sim |
| X 0012 Re 200000 dCl/dα [1/°] | 0.1511 | 0.1170 | 29.20 % | ± 8 % | **NÃO** |
| X 0012 Re 200000 melhor Cl/Cd | 47.11 | 47.36 | -0.53 % | ± 15 % | sim |
| X 0012 Re 200000 α do melhor Cl/Cd [°] | 4.7929 | 5.0000 | -0.2071 | ± 1.5000 | sim |
| X 0012 Re 1000000 Cl, pior (α 7°) | 0.8107 | 0.8265 | -0.01582 | ± 0.05000 | sim |
| X 0012 Re 1000000 Cd, pior (α -2°) | 0.00589 | 0.00580 | 1.52 % | ± 8 % | sim |
| X 0012 Re 1000000 Cm, pior (α 7°) | -0.00592 | -0.00920 | 0.00328 | ± 0.01000 | sim |
| X 0012 Re 1000000 transição sup., desvio médio | 0.00731 | 0 | 0.00731 | ± 0.03000 | sim |
| X 0012 Re 1000000 transição inf., desvio médio | 0.00717 | 0 | 0.00717 | ± 0.03000 | sim |
| X 0012 Re 1000000 Cl máximo | 1.4021 | 1.3899 | 0.88 % | ± 5 % | sim |
| X 0012 Re 1000000 α de estol [°] | 15.79 | 15.50 | 0.2882 | ± 1.5000 | sim |
| X 0012 Re 1000000 α de Cl = 0 [°] | -6.22e-15 | 0 | -6.22e-15 | ± 0.3000 | sim |
| X 0012 Re 1000000 dCl/dα [1/°] | 0.1134 | 0.1138 | -0.35 % | ± 6 % | sim |
| X 0012 Re 1000000 melhor Cl/Cd | 75.91 | 75.58 | 0.44 % | ± 10 % | sim |
| X 0012 Re 1000000 α do melhor Cl/Cd [°] | 8.0199 | 7.5000 | 0.5199 | ± 1.5000 | sim |
| X 0012 Re 3000000 Cl, pior (α 9°) | 1.0098 | 1.0228 | -0.01295 | ± 0.05000 | sim |
| X 0012 Re 3000000 Cd, pior (α 0°) | 0.00520 | 0.00509 | 2.16 % | ± 8 % | sim |
| X 0012 Re 3000000 Cm, pior (α 9°) | -0.00148 | -0.00390 | 0.00242 | ± 0.01000 | sim |
| X 0012 Re 3000000 transição sup., desvio médio | 0.00613 | 0 | 0.00613 | ± 0.03000 | sim |
| X 0012 Re 3000000 transição inf., desvio médio | 0.00719 | 0 | 0.00719 | ± 0.03000 | sim |
| X 0012 Re 3000000 Cl máximo | 1.6608 | 1.6568 | 0.24 % | ± 5 % | sim |
| X 0012 Re 3000000 α de estol [°] | 18.24 | 18.50 | -0.2555 | ± 1.5000 | sim |
| X 0012 Re 3000000 α de Cl = 0 [°] | -5.55e-15 | 0 | -5.55e-15 | ± 0.3000 | sim |
| X 0012 Re 3000000 dCl/dα [1/°] | 0.1109 | 0.1094 | 1.35 % | ± 6 % | sim |
| X 0012 Re 3000000 melhor Cl/Cd | 98.73 | 99.88 | -1.15 % | ± 10 % | sim |
| X 0012 Re 3000000 α do melhor Cl/Cd [°] | 9.3766 | 9.0000 | 0.3766 | ± 1.5000 | sim |
| X 2412 Re 50000 Cl, pior (α -2°) | -0.2171 | -0.2505 | 0.03337 | ± 0.1200 | sim |
| X 2412 Re 50000 Cd, pior (α -2°) | 0.02233 | 0.02134 | 4.65 % | ± 25 % | sim |
| X 2412 Re 50000 Cm, pior (α -2°) | -0.01306 | -0.00510 | -0.00796 | ± 0.02500 | sim |
| X 2412 Re 50000 transição sup., desvio médio | 0.00865 | 0 | 0.00865 | ± 0.1000 | sim |
| X 2412 Re 50000 transição inf., desvio médio | 0.00412 | 0 | 0.00412 | ± 0.1000 | sim |
| X 2412 Re 50000 Cl máximo | 1.1879 | 1.1732 | 1.25 % | ± 12 % | sim |
| X 2412 Re 50000 α de estol [°] | 10.78 | 10.50 | 0.2773 | ± 3.0000 | sim |
| X 2412 Re 50000 α de Cl = 0 [°] | 0.3218 | 0.2926 | 0.02916 | ± 0.6000 | sim |
| X 2412 Re 50000 dCl/dα [1/°] | 0.1518 | 0.1460 | 3.98 % | ± 15 % | sim |
| X 2412 Re 50000 melhor Cl/Cd | 32.68 | 32.33 | 1.09 % | ± 25 % | sim |
| X 2412 Re 50000 α do melhor Cl/Cd [°] | 7.4098 | 7.5000 | -0.09023 | ± 2.5000 | sim |
| X 2412 Re 200000 Cl, pior (α -1°) | 0.1278 | 0.1175 | 0.01035 | ± 0.08000 | sim |
| X 2412 Re 200000 Cd, pior (α -1°) | 0.00993 | 0.01019 | -2.58 % | ± 12 % | sim |
| X 2412 Re 200000 Cm, pior (α -3°) | -0.05219 | -0.05030 | -0.00189 | ± 0.01500 | sim |
| X 2412 Re 200000 transição sup., desvio médio | 0.00508 | 0 | 0.00508 | ± 0.05000 | sim |
| X 2412 Re 200000 transição inf., desvio médio | 0.00570 | 0 | 0.00570 | ± 0.05000 | sim |
| X 2412 Re 200000 Cl máximo | 1.3363 | 1.3151 | 1.61 % | ± 7 % | sim |
| X 2412 Re 200000 α de estol [°] | 13.67 | 14.00 | -0.3332 | ± 2.0000 | sim |
| X 2412 Re 200000 α de Cl = 0 [°] | -2.0746 | -2.0526 | -0.02208 | ± 0.3000 | sim |
| X 2412 Re 200000 dCl/dα [1/°] | 0.1433 | 0.1227 | 16.71 % | ± 8 % | **NÃO** |
| X 2412 Re 200000 melhor Cl/Cd | 66.72 | 66.73 | -0.02 % | ± 15 % | sim |
| X 2412 Re 200000 α do melhor Cl/Cd [°] | 5.8604 | 6.0000 | -0.1396 | ± 1.5000 | sim |
| X 2412 Re 1000000 Cl, pior (α 2°) | 0.4618 | 0.4529 | 0.00892 | ± 0.05000 | sim |
| X 2412 Re 1000000 Cd, pior (α 7°) | 0.01116 | 0.01094 | 2.03 % | ± 8 % | sim |
| X 2412 Re 1000000 Cm, pior (α 2°) | -0.04967 | -0.04760 | -0.00207 | ± 0.01000 | sim |
| X 2412 Re 1000000 transição sup., desvio médio | 0.00649 | 0 | 0.00649 | ± 0.03000 | sim |
| X 2412 Re 1000000 transição inf., desvio médio | 0.00508 | 0 | 0.00508 | ± 0.03000 | sim |
| X 2412 Re 1000000 Cl máximo | 1.5263 | 1.5252 | 0.07 % | ± 5 % | sim |
| X 2412 Re 1000000 α de estol [°] | 15.89 | 16.00 | -0.1050 | ± 1.5000 | sim |
| X 2412 Re 1000000 α de Cl = 0 [°] | -2.2564 | -2.2346 | -0.02174 | ± 0.3000 | sim |
| X 2412 Re 1000000 dCl/dα [1/°] | 0.1136 | 0.1137 | -0.11 % | ± 6 % | sim |
| X 2412 Re 1000000 melhor Cl/Cd | 102.20 | 103.06 | -0.84 % | ± 10 % | sim |
| X 2412 Re 1000000 α do melhor Cl/Cd [°] | 4.6342 | 4.5000 | 0.1342 | ± 1.5000 | sim |
| X 2412 Re 3000000 Cl, pior (α 5°) | 0.7990 | 0.8077 | -0.00873 | ± 0.05000 | sim |
| X 2412 Re 3000000 Cd, pior (α 4°) | 0.00595 | 0.00584 | 1.83 % | ± 8 % | sim |
| X 2412 Re 3000000 Cm, pior (α 5°) | -0.05143 | -0.05310 | 0.00167 | ± 0.01000 | sim |
| X 2412 Re 3000000 transição sup., desvio médio | 0.00575 | 0 | 0.00575 | ± 0.03000 | sim |
| X 2412 Re 3000000 transição inf., desvio médio | 0.00490 | 0 | 0.00490 | ± 0.03000 | sim |
| X 2412 Re 3000000 α de Cl = 0 [°] | -2.2039 | -2.1845 | -0.01944 | ± 0.3000 | sim |
| X 2412 Re 3000000 dCl/dα [1/°] | 0.1096 | 0.1108 | -1.08 % | ± 6 % | sim |
| X 2412 Re 3000000 melhor Cl/Cd | 115.26 | 116.61 | -1.16 % | ± 10 % | sim |
| X 2412 Re 3000000 α do melhor Cl/Cd [°] | 4.2587 | 4.5000 | -0.2413 | ± 1.5000 | sim |
| X 4415 Re 50000 Cl, pior (α 7°) | 0.6214 | 0.6822 | -0.06076 | ± 0.1200 | sim |
| X 4415 Re 50000 Cd, pior (α 7°) | 0.08495 | 0.08031 | 5.78 % | ± 25 % | sim |
| X 4415 Re 50000 Cm, pior (α -1°) | -0.07036 | -0.06710 | -0.00326 | ± 0.02500 | sim |
| X 4415 Re 50000 transição sup., desvio médio | 0.01482 | 0 | 0.01482 | ± 0.1000 | sim |
| X 4415 Re 50000 transição inf., desvio médio | 0.00743 | 0 | 0.00743 | ± 0.1000 | sim |
| X 4415 Re 50000 Cl máximo | 1.0604 | 0.8220 | 29.01 % | ± 12 % | **NÃO** |
| X 4415 Re 50000 α de estol [°] | NaN | 10.50 | NaN | ± 3.0000 | **NÃO** |
| X 4415 Re 50000 α de Cl = 0 [°] | -1.1559 | -1.0923 | -0.06362 | ± 0.6000 | sim |
| X 4415 Re 50000 dCl/dα [1/°] | 0.1460 | 0.09463 | 54.28 % | ± 15 % | **NÃO** |
| X 4415 Re 50000 melhor Cl/Cd | 8.1650 | 8.5282 | -4.26 % | ± 25 % | sim |
| X 4415 Re 50000 α do melhor Cl/Cd [°] | 3.7105 | 5.0000 | -1.2895 | ± 2.5000 | sim |
| X 4415 Re 200000 Cl, pior (α -3°) | 0.1485 | 0.1420 | 0.00647 | ± 0.08000 | sim |
| X 4415 Re 200000 Cd, pior (α -1°) | 0.01217 | 0.01182 | 2.93 % | ± 12 % | sim |
| X 4415 Re 200000 Cm, pior (α 1°) | -0.1065 | -0.1082 | 0.00174 | ± 0.01500 | sim |
| X 4415 Re 200000 transição sup., desvio médio | 0.00492 | 0 | 0.00492 | ± 0.05000 | sim |
| X 4415 Re 200000 transição inf., desvio médio | 0.00646 | 0 | 0.00646 | ± 0.05000 | sim |
| X 4415 Re 200000 α de Cl = 0 [°] | -4.2511 | -4.2268 | -0.02432 | ± 0.3000 | sim |
| X 4415 Re 200000 dCl/dα [1/°] | 0.1342 | 0.1185 | 13.23 % | ± 8 % | **NÃO** |
| X 4415 Re 200000 melhor Cl/Cd | 73.36 | 72.65 | 0.99 % | ± 15 % | sim |
| X 4415 Re 200000 α do melhor Cl/Cd [°] | 7.6080 | 7.5000 | 0.1080 | ± 1.5000 | sim |
| X 4415 Re 1000000 Cl, pior (α 3°) | 0.8184 | 0.8299 | -0.01147 | ± 0.05000 | sim |
| X 4415 Re 1000000 Cd, pior (α 10°) | 0.01621 | 0.01563 | 3.71 % | ± 8 % | sim |
| X 4415 Re 1000000 Cm, pior (α 3°) | -0.09981 | -0.1024 | 0.00259 | ± 0.01000 | sim |
| X 4415 Re 1000000 transição sup., desvio médio | 0.00848 | 0 | 0.00848 | ± 0.03000 | sim |
| X 4415 Re 1000000 transição inf., desvio médio | 0.00360 | 0 | 0.00360 | ± 0.03000 | sim |
| X 4415 Re 1000000 Cl máximo | 1.6618 | 1.6322 | 1.82 % | ± 5 % | sim |
| X 4415 Re 1000000 α de estol [°] | 16.53 | 16.50 | 0.02709 | ± 1.5000 | sim |
| X 4415 Re 1000000 α de Cl = 0 [°] | -4.3510 | -4.3683 | 0.01726 | ± 0.3000 | sim |
| X 4415 Re 1000000 dCl/dα [1/°] | 0.1089 | 0.1092 | -0.25 % | ± 6 % | sim |
| X 4415 Re 1000000 melhor Cl/Cd | 124.57 | 125.64 | -0.85 % | ± 10 % | sim |
| X 4415 Re 1000000 α do melhor Cl/Cd [°] | 6.3653 | 6.0000 | 0.3653 | ± 1.5000 | sim |
| X 4415 Re 3000000 Cl, pior (α 8°) | 1.3237 | 1.3312 | -0.00754 | ± 0.05000 | sim |
| X 4415 Re 3000000 Cd, pior (α 4°) | 0.00624 | 0.00601 | 3.86 % | ± 8 % | sim |
| X 4415 Re 3000000 Cm, pior (α 8°) | -0.09041 | -0.09300 | 0.00259 | ± 0.01000 | sim |
| X 4415 Re 3000000 transição sup., desvio médio | 0.00705 | 0 | 0.00705 | ± 0.03000 | sim |
| X 4415 Re 3000000 transição inf., desvio médio | 0.00449 | 0 | 0.00449 | ± 0.03000 | sim |
| X 4415 Re 3000000 α de Cl = 0 [°] | -4.2994 | -4.3213 | 0.02189 | ± 0.3000 | sim |
| X 4415 Re 3000000 dCl/dα [1/°] | 0.1125 | 0.1137 | -1.02 % | ± 6 % | sim |
| X 4415 Re 3000000 melhor Cl/Cd | 157.65 | 157.34 | 0.20 % | ± 10 % | sim |
| X 4415 Re 3000000 α do melhor Cl/Cd [°] | 5.3545 | 5.0000 | 0.3545 | ± 1.5000 | sim |
| X 6409 Re 50000 Cl, pior (α 10°) | 1.1316 | 1.1818 | -0.05021 | ± 0.1200 | sim |
| X 6409 Re 50000 Cd, pior (α 9°) | 0.1040 | 0.09699 | 7.19 % | ± 25 % | sim |
| X 6409 Re 50000 Cm, pior (α -3°) | -0.02335 | -0.02940 | 0.00605 | ± 0.02500 | sim |
| X 6409 Re 50000 transição sup., desvio médio | 0.01179 | 0 | 0.01179 | ± 0.1000 | sim |
| X 6409 Re 50000 transição inf., desvio médio | 0.01690 | 0 | 0.01690 | ± 0.1000 | sim |
| X 6409 Re 50000 Cl máximo | 1.4926 | 1.5014 | -0.59 % | ± 12 % | sim |
| X 6409 Re 50000 α de estol [°] | 13.28 | 12.50 | 0.7774 | ± 3.0000 | sim |
| X 6409 Re 50000 α de Cl = 0 [°] | -1.7096 | -1.7642 | 0.05460 | ± 0.6000 | sim |
| X 6409 Re 50000 dCl/dα [1/°] | 0.2044 | 0.1197 | 70.76 % | ± 15 % | **NÃO** |
| X 6409 Re 50000 melhor Cl/Cd | 24.74 | 23.72 | 4.27 % | ± 25 % | sim |
| X 6409 Re 50000 α do melhor Cl/Cd [°] | 11.15 | 11.00 | 0.1468 | ± 2.5000 | sim |
| X 6409 Re 200000 Cl, pior (α -4°) | 0.1979 | 0.2085 | -0.01058 | ± 0.08000 | sim |
| X 6409 Re 200000 Cd, pior (α -4°) | 0.02705 | 0.02530 | 6.92 % | ± 12 % | sim |
| X 6409 Re 200000 Cm, pior (α -4°) | -0.1479 | -0.1497 | 0.00181 | ± 0.01500 | sim |
| X 6409 Re 200000 transição sup., desvio médio | 0.00561 | 0 | 0.00561 | ± 0.05000 | sim |
| X 6409 Re 200000 transição inf., desvio médio | 0.01042 | 0 | 0.01042 | ± 0.05000 | sim |
| X 6409 Re 200000 Cl máximo | 1.4838 | 1.4752 | 0.58 % | ± 7 % | sim |
| X 6409 Re 200000 α de estol [°] | 8.3290 | 8.0000 | 0.3290 | ± 2.0000 | sim |
| X 6409 Re 200000 α de Cl = 0 [°] | -5.1097 | -5.2421 | 0.1324 | ± 0.3000 | sim |
| X 6409 Re 200000 dCl/dα [1/°] | 0.1482 | 0.1275 | 16.27 % | ± 8 % | **NÃO** |
| X 6409 Re 200000 melhor Cl/Cd | 88.57 | 87.93 | 0.74 % | ± 15 % | sim |
| X 6409 Re 200000 α do melhor Cl/Cd [°] | 6.8424 | 6.5000 | 0.3424 | ± 1.5000 | sim |
| X 6409 Re 1000000 Cl, pior (α 7°) | 1.4242 | 1.4142 | 0.01002 | ± 0.05000 | sim |
| X 6409 Re 1000000 Cd, pior (α 1°) | 0.00676 | 0.00716 | -5.54 % | ± 8 % | sim |
| X 6409 Re 1000000 Cm, pior (α 7°) | -0.1442 | -0.1431 | -0.00107 | ± 0.01000 | sim |
| X 6409 Re 1000000 transição sup., desvio médio | 0.00803 | 0 | 0.00803 | ± 0.03000 | sim |
| X 6409 Re 1000000 transição inf., desvio médio | 0.00919 | 0 | 0.00919 | ± 0.03000 | sim |
| X 6409 Re 1000000 Cl máximo | 1.6588 | 1.6580 | 0.05 % | ± 5 % | sim |
| X 6409 Re 1000000 α de estol [°] | 13.84 | 13.00 | 0.8358 | ± 1.5000 | sim |
| X 6409 Re 1000000 α de Cl = 0 [°] | -6.3899 | -6.3333 | -0.05660 | ± 0.3000 | sim |
| X 6409 Re 1000000 dCl/dα [1/°] | 0.1094 | 0.1116 | -1.98 % | ± 6 % | sim |
| X 6409 Re 1000000 melhor Cl/Cd | 152.45 | 152.37 | 0.06 % | ± 10 % | sim |
| X 6409 Re 1000000 α do melhor Cl/Cd [°] | 4.7775 | 4.5000 | 0.2775 | ± 1.5000 | sim |
| X 6409 Re 3000000 Cl, pior (α 6°) | 1.3470 | 1.3396 | 0.00742 | ± 0.05000 | sim |
| X 6409 Re 3000000 Cd, pior (α 2°) | 0.00589 | 0.00616 | -4.40 % | ± 8 % | sim |
| X 6409 Re 3000000 Cm, pior (α 2°) | -0.1565 | -0.1554 | -0.00112 | ± 0.01000 | sim |
| X 6409 Re 3000000 transição sup., desvio médio | 0.00699 | 0 | 0.00699 | ± 0.03000 | sim |
| X 6409 Re 3000000 transição inf., desvio médio | 0.00626 | 0 | 0.00626 | ± 0.03000 | sim |
| X 6409 Re 3000000 Cl máximo | 1.8645 | 1.8754 | -0.58 % | ± 5 % | sim |
| X 6409 Re 3000000 α de estol [°] | 16.21 | 16.50 | -0.2896 | ± 1.5000 | sim |
| X 6409 Re 3000000 α de Cl = 0 [°] | -6.3021 | -6.2942 | -0.00798 | ± 0.3000 | sim |
| X 6409 Re 3000000 dCl/dα [1/°] | 0.1112 | 0.1128 | -1.49 % | ± 6 % | sim |
| X 6409 Re 3000000 melhor Cl/Cd | 192.06 | 196.60 | -2.31 % | ± 10 % | sim |
| X 6409 Re 3000000 α do melhor Cl/Cd [°] | 3.9219 | 4.0000 | -0.07807 | ± 1.5000 | sim |
| X 23012 Re 50000 Cl, pior (α 0°) | 0.06418 | 0.02520 | 0.03898 | ± 0.1200 | sim |
| X 23012 Re 50000 Cd, pior (α -3°) | 0.02143 | 0.02044 | 4.84 % | ± 25 % | sim |
| X 23012 Re 50000 Cm, pior (α 0°) | -0.00930 | -0.00340 | -0.00590 | ± 0.02500 | sim |
| X 23012 Re 50000 transição sup., desvio médio | 0.00306 | 0 | 0.00306 | ± 0.1000 | sim |
| X 23012 Re 50000 transição inf., desvio médio | 0.03545 | 0 | 0.03545 | ± 0.1000 | sim |
| X 23012 Re 50000 Cl máximo | 0.9248 | 0.8968 | 3.12 % | ± 12 % | sim |
| X 23012 Re 50000 α de estol [°] | 7.8104 | 7.5000 | 0.3104 | ± 3.0000 | sim |
| X 23012 Re 50000 α de Cl = 0 [°] | -0.4275 | -2.5096 | 2.0821 | ± 0.6000 | **NÃO** |
| X 23012 Re 50000 dCl/dα [1/°] | 0.1354 | 0.1225 | 10.51 % | ± 15 % | sim |
| X 23012 Re 50000 melhor Cl/Cd | 23.69 | 24.15 | -1.94 % | ± 25 % | sim |
| X 23012 Re 50000 α do melhor Cl/Cd [°] | 4.2776 | 4.0000 | 0.2776 | ± 2.5000 | sim |
| X 23012 Re 200000 Cl, pior (α -4°) | -0.3824 | -0.3994 | 0.01699 | ± 0.08000 | sim |
| X 23012 Re 200000 Cd, pior (α -4°) | 0.01655 | 0.01794 | -7.77 % | ± 12 % | sim |
| X 23012 Re 200000 Cm, pior (α -4°) | 6.96e-4 | 0.00340 | -0.00270 | ± 0.01500 | sim |
| X 23012 Re 200000 transição sup., desvio médio | 0.00848 | 0 | 0.00848 | ± 0.05000 | sim |
| X 23012 Re 200000 transição inf., desvio médio | 0.00344 | 0 | 0.00344 | ± 0.05000 | sim |
| X 23012 Re 200000 Cl máximo | 1.3072 | 1.3109 | -0.29 % | ± 7 % | sim |
| X 23012 Re 200000 α de estol [°] | 14.82 | 14.00 | 0.8243 | ± 2.0000 | sim |
| X 23012 Re 200000 α de Cl = 0 [°] | -1.1713 | -1.1782 | 0.00693 | ± 0.3000 | sim |
| X 23012 Re 200000 dCl/dα [1/°] | 0.1403 | 0.1174 | 19.56 % | ± 8 % | **NÃO** |
| X 23012 Re 200000 melhor Cl/Cd | 52.59 | 50.86 | 3.40 % | ± 15 % | sim |
| X 23012 Re 200000 α do melhor Cl/Cd [°] | 8.2656 | 8.0000 | 0.2656 | ± 1.5000 | sim |
| X 23012 Re 1000000 Cl, pior (α 6°) | 0.8427 | 0.8537 | -0.01098 | ± 0.05000 | sim |
| X 23012 Re 1000000 Cd, pior (α -2°) | 0.00755 | 0.00791 | -4.52 % | ± 8 % | sim |
| X 23012 Re 1000000 Cm, pior (α 6°) | -0.01668 | -0.01880 | 0.00212 | ± 0.01000 | sim |
| X 23012 Re 1000000 transição sup., desvio médio | 0.00592 | 0 | 0.00592 | ± 0.03000 | sim |
| X 23012 Re 1000000 transição inf., desvio médio | 0.00879 | 0 | 0.00879 | ± 0.03000 | sim |
| X 23012 Re 1000000 Cl máximo | 1.5360 | 1.5471 | -0.72 % | ± 5 % | sim |
| X 23012 Re 1000000 α de estol [°] | 15.66 | 16.00 | -0.3417 | ± 1.5000 | sim |
| X 23012 Re 1000000 α de Cl = 0 [°] | -1.2241 | -1.1916 | -0.03254 | ± 0.3000 | sim |
| X 23012 Re 1000000 dCl/dα [1/°] | 0.1186 | 0.1148 | 3.36 % | ± 6 % | sim |
| X 23012 Re 1000000 melhor Cl/Cd | 96.35 | 96.76 | -0.43 % | ± 10 % | sim |
| X 23012 Re 1000000 α do melhor Cl/Cd [°] | 8.0551 | 8.5000 | -0.4449 | ± 1.5000 | sim |
| X 23012 Re 3000000 Cl, pior (α 8°) | 1.0453 | 1.0598 | -0.01452 | ± 0.05000 | sim |
| X 23012 Re 3000000 Cd, pior (α 10°) | 0.01102 | 0.01066 | 3.34 % | ± 8 % | sim |
| X 23012 Re 3000000 Cm, pior (α 8°) | -0.01268 | -0.01600 | 0.00332 | ± 0.01000 | sim |
| X 23012 Re 3000000 transição sup., desvio médio | 0.00757 | 0 | 0.00757 | ± 0.03000 | sim |
| X 23012 Re 3000000 transição inf., desvio médio | 0.00960 | 0 | 0.00960 | ± 0.03000 | sim |
| X 23012 Re 3000000 Cl máximo | 1.7540 | 1.7337 | 1.17 % | ± 5 % | sim |
| X 23012 Re 3000000 α de estol [°] | 17.79 | 17.50 | 0.2878 | ± 1.5000 | sim |
| X 23012 Re 3000000 α de Cl = 0 [°] | -1.2569 | -1.2249 | -0.03203 | ± 0.3000 | sim |
| X 23012 Re 3000000 dCl/dα [1/°] | 0.1111 | 0.1103 | 0.74 % | ± 6 % | sim |
| X 23012 Re 3000000 melhor Cl/Cd | 122.59 | 124.98 | -1.91 % | ± 10 % | sim |
| X 23012 Re 3000000 α do melhor Cl/Cd [°] | 7.8879 | 8.0000 | -0.1121 | ± 1.5000 | sim |
| X 2412 Re 200000 Ncrit 4 Cl, pior (α 1°) | 0.3467 | 0.3387 | 0.00798 | ± 0.08000 | sim |
| X 2412 Re 200000 Ncrit 4 Cd, pior (α 0°) | 0.00951 | 0.00962 | -1.11 % | ± 12 % | sim |
| X 2412 Re 200000 Ncrit 4 Cm, pior (α 1°) | -0.04882 | -0.04710 | -0.00172 | ± 0.01500 | sim |
| X 2412 Re 200000 Ncrit 4 transição sup., desvio médio | 0.00573 | 0 | 0.00573 | ± 0.05000 | sim |
| X 2412 Re 200000 Ncrit 4 transição inf., desvio médio | 0.00926 | 0 | 0.00926 | ± 0.05000 | sim |
| X 2412 Re 200000 Ncrit 4 Cl máximo | 1.2851 | 1.2858 | -0.06 % | ± 7 % | sim |
| X 2412 Re 200000 Ncrit 4 α de estol [°] | 14.49 | 14.00 | 0.4890 | ± 2.0000 | sim |
| X 2412 Re 200000 Ncrit 4 α de Cl = 0 [°] | -2.2053 | -2.1929 | -0.01243 | ± 0.3000 | sim |
| X 2412 Re 200000 Ncrit 4 dCl/dα [1/°] | 0.1151 | 0.1158 | -0.59 % | ± 8 % | sim |
| X 2412 Re 200000 Ncrit 4 melhor Cl/Cd | 60.91 | 60.88 | 0.04 % | ± 15 % | sim |
| X 2412 Re 200000 Ncrit 4 α do melhor Cl/Cd [°] | 5.2121 | 5.0000 | 0.2121 | ± 1.5000 | sim |
| X 0012 fuga fechada Re 3000000 Cl, pior (α 5°) | 0.5139 | 0.5011 | 0.01278 | ± 0.05000 | sim |
| X 0012 fuga fechada Re 3000000 Cd, pior (α 0°) | 0.00512 | 0.00501 | 2.20 % | ± 8 % | sim |
| X 0012 fuga fechada Re 3000000 Cm, pior (α 5°) | 0.01058 | 0.01370 | -0.00312 | ± 0.01000 | sim |
| X 0012 fuga fechada Re 3000000 transição sup., desvio médio | 0.00735 | 0 | 0.00735 | ± 0.03000 | sim |
| X 0012 fuga fechada Re 3000000 transição inf., desvio médio | 0.01046 | 0 | 0.01046 | ± 0.03000 | sim |
| X 0012 fuga fechada Re 3000000 Cl máximo | 1.5805 | 1.5564 | 1.55 % | ± 5 % | sim |
| X 0012 fuga fechada Re 3000000 α de estol [°] | 18.33 | 18.50 | -0.1683 | ± 1.5000 | sim |
| X 0012 fuga fechada Re 3000000 α de Cl = 0 [°] | -5.55e-16 | 0 | -5.55e-16 | ± 0.3000 | sim |
| X 0012 fuga fechada Re 3000000 dCl/dα [1/°] | 0.1085 | 0.1010 | 7.39 % | ± 6 % | **NÃO** |
| X 0012 fuga fechada Re 3000000 melhor Cl/Cd | 98.13 | 98.68 | -0.56 % | ± 10 % | sim |
| X 0012 fuga fechada Re 3000000 α do melhor Cl/Cd [°] | 9.8067 | 10.00 | -0.1933 | ± 1.5000 | sim |
| X 2412 fuga fechada Re 200000 Cl, pior (α 1°) | 0.4613 | 0.4935 | -0.03225 | ± 0.08000 | sim |
| X 2412 fuga fechada Re 200000 Cd, pior (α 9°) | 0.02212 | 0.02118 | 4.46 % | ± 12 % | sim |
| X 2412 fuga fechada Re 200000 Cm, pior (α 2°) | -0.07056 | -0.07720 | 0.00664 | ± 0.01500 | sim |
| X 2412 fuga fechada Re 200000 transição sup., desvio médio | 0.00876 | 0 | 0.00876 | ± 0.05000 | sim |
| X 2412 fuga fechada Re 200000 transição inf., desvio médio | 0.00711 | 0 | 0.00711 | ± 0.05000 | sim |
| X 2412 fuga fechada Re 200000 Cl máximo | 1.2846 | 1.2402 | 3.58 % | ± 7 % | sim |
| X 2412 fuga fechada Re 200000 α de estol [°] | 13.88 | 14.50 | -0.6185 | ± 2.0000 | sim |
| X 2412 fuga fechada Re 200000 α de Cl = 0 [°] | -1.8365 | -1.6622 | -0.1743 | ± 0.3000 | sim |
| X 2412 fuga fechada Re 200000 dCl/dα [1/°] | 0.1500 | 0.1342 | 11.80 % | ± 8 % | **NÃO** |
| X 2412 fuga fechada Re 200000 melhor Cl/Cd | 66.60 | 67.35 | -1.12 % | ± 15 % | sim |
| X 2412 fuga fechada Re 200000 α do melhor Cl/Cd [°] | 5.6113 | 5.5000 | 0.1113 | ± 1.5000 | sim |
| X 2412 fuga fechada Re 3000000 Cl, pior (α 7°) | 1.0133 | 1.0310 | -0.01766 | ± 0.05000 | sim |
| X 2412 fuga fechada Re 3000000 Cd, pior (α 3°) | 0.00519 | 0.00505 | 2.73 % | ± 8 % | sim |
| X 2412 fuga fechada Re 3000000 Cm, pior (α 7°) | -0.04997 | -0.05400 | 0.00403 | ± 0.01000 | sim |
| X 2412 fuga fechada Re 3000000 transição sup., desvio médio | 0.00493 | 0 | 0.00493 | ± 0.03000 | sim |
| X 2412 fuga fechada Re 3000000 transição inf., desvio médio | 0.00727 | 0 | 0.00727 | ± 0.03000 | sim |
| X 2412 fuga fechada Re 3000000 α de Cl = 0 [°] | -2.2342 | -2.2471 | 0.01291 | ± 0.3000 | sim |
| X 2412 fuga fechada Re 3000000 dCl/dα [1/°] | 0.1078 | 0.1008 | 6.95 % | ± 6 % | **NÃO** |
| X 2412 fuga fechada Re 3000000 melhor Cl/Cd | 113.12 | 114.37 | -1.09 % | ± 10 % | sim |
| X 2412 fuga fechada Re 3000000 α do melhor Cl/Cd [°] | 4.5590 | 4.0000 | 0.5590 | ± 1.5000 | sim |
| X 4415 fuga fechada Re 1000000 Cl, pior (α 2°) | 0.6391 | 0.6005 | 0.03864 | ± 0.05000 | sim |
| X 4415 fuga fechada Re 1000000 Cd, pior (α 10°) | 0.01551 | 0.01496 | 3.67 % | ± 8 % | sim |
| X 4415 fuga fechada Re 1000000 Cm, pior (α 2°) | -0.08491 | -0.07640 | -0.00851 | ± 0.01000 | sim |
| X 4415 fuga fechada Re 1000000 transição sup., desvio médio | 0.00924 | 0 | 0.00924 | ± 0.03000 | sim |
| X 4415 fuga fechada Re 1000000 transição inf., desvio médio | 0.00548 | 0 | 0.00548 | ± 0.03000 | sim |
| X 4415 fuga fechada Re 1000000 Cl máximo | 1.5710 | 1.5152 | 3.68 % | ± 5 % | sim |
| X 4415 fuga fechada Re 1000000 α de estol [°] | 16.94 | 16.50 | 0.4427 | ± 1.5000 | sim |
| X 4415 fuga fechada Re 1000000 α de Cl = 0 [°] | -4.3940 | -4.4585 | 0.06454 | ± 0.3000 | sim |
| X 4415 fuga fechada Re 1000000 dCl/dα [1/°] | 0.1242 | 0.09328 | 33.13 % | ± 6 % | **NÃO** |
| X 4415 fuga fechada Re 1000000 melhor Cl/Cd | 121.86 | 120.72 | 0.94 % | ± 10 % | sim |
| X 4415 fuga fechada Re 1000000 α do melhor Cl/Cd [°] | 5.7582 | 5.0000 | 0.7582 | ± 1.5000 | sim |
| I linhas lidas | 58.00 | 58.00 | 0 | ± 0 | sim |
| I colunas: maior diferença para o texto | 0 | 0 | 0 | ± 1.00e-9 | sim |
| I Re | 1000000 | 1000000 | 0 | ± 1.00e-9 | sim |
| I Mach | 0 | 0 | 0 | ± 1.00e-9 | sim |
| I Ncrit | 9.0000 | 9.0000 | 0 | ± 1.00e-9 | sim |
| I girado 2°: ângulos casados | 14.00 | 14.00 | 0 | ± 0 | sim |
| I girado 2°: Cl, pior | 0 | 0 | 0 | ± 0.01000 | sim |
| I girado 2°: Cd, pior [%] | 0 | 0 | 0 | ± 3.0000 | sim |

## 3. Correções no app (27/12/2026, ramo `claude/correcao-aerodinamica`)

Nenhuma tolerância nem referência mudou; os textos acima descrevem o app de antes.

**453 de 478 dentro da tolerância (eram 440); 25 fora.** Saíram da lista 13 casos: 11 de dCl/dα e os 2 do Cl máximo do 4415 em Re 5e4
(agora 0,80 a 11,5°). Continuam fora:

- **dCl/dα do 4415 de fuga fechada, Re 1e6:** +6,4 % (limite 6 %), antes +33 %. É diferença da curva da rede, não da extração.
- **α de Cl = 0 em Re 5e4:** o 0012 agora mostra 0°, o valor certo do simétrico, mas a nossa referência toma o primeiro
  cruzamento (−1,28°) e o caso segue reprovado; a diferença até aumentou. O 23012 não mudou (−0,43°).
- Os 19 de painéis, os 2 de Joukowski e o raio do ataque do 6409, pelos motivos de 2.1.

XFOIL rodado à parte em 14 casos (perfis de 9 a 24 %, Re 2e4 a 5e5): também não acha pico em Re baixo com perfil espesso, e o Cl sobe devagar
como na rede. Por isso a regra não procura o pico: usa o patamar ou o Cl a 12° (`docs/funcional/aerofolios.md` §8.1).
