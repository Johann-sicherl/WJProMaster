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
