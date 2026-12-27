# Escolha do perfil pela missão (F6c)

> Especificação levantada em 26/12/2026 sobre o `main` 6f9e27f. **Entregues em 26/12/2026: F6c-1 (motor puro, §15),
> F6c-2 (Worker e guarda, §16) e F6c-3 (tela, §17).** Complementa
> [aerofolios.md](aerofolios.md) §5 (seletor), §8 (polares) e §9 (assistente). Itens com **[F6a]** dependem do motor das
> polares, em desenvolvimento no ramo `claude/aerofolios-f6a-polares` (lido no commit 820a9cd; os nomes podem mudar até
> ele entrar no `main`). Só aeromodelo e drone. Rótulo fixo na tela: **"Pré-dimensionamento"**.

## 1. Objetivo

O usuário informa a missão do aeromodelo e o app lista os **10 melhores perfis do catálogo dele** (NACA de fábrica +
importados), cada um com a nota, os números que a explicam e uma frase com o motivo.

## 2. Mudanças sobre a proposta inicial

| Proposta | Como fica | Por quê |
|---|---|---|
| Um Reynolds | **Dois:** no estol (Cl máximo e ângulo) e no cruzeiro (arrasto e momento) | No estol o Re é bem menor (no treinador do §9.1: 129 mil contra 227 mil), e o Cl máximo cai com ele |
| Ordenar pelo arrasto total | Ordenar pelo **Cd do perfil**; o total só é mostrado | O induzido CL²/(π·e·AR) é igual para todos os perfis: não muda a ordem |
| Limite de bordo de fuga | **Desligado de fábrica** (0 mm) | A Asa já engrossa a fuga para 0,8 mm (decisão 5); eliminar pela fuga original tiraria quase todo o catálogo |
| Ângulo do nariz | Curva do perfil + ângulo induzido − **incidência da asa** (campo novo) | Perfil 2D e asa 3D têm ângulos diferentes: a diferença chega a 4° no treinador do §9.1 |
| Polares de todo o catálogo | Cortes geométricos **antes**; o cruzeiro só é calculado para quem passou no estol | Poupa boa parte do tempo de cálculo |

## 3. Entradas

| Campo | Unidade | Inicial | Faixa válida | Obrigatório |
|---|---|---|---|---|
| Massa em voo | kg | vazio | 0,05 a 25 | sim |
| Velocidade de cruzeiro (Vc) | m/s ou km/h | a do seletor (15 m/s) | 3 a 60 m/s | sim |
| Velocidade de estol (Vs) | m/s ou km/h | vazio | 2 a 40 m/s, menor que Vc | sim |
| Área da asa (S) | dm² | vazio (ver abaixo) | 2 a 500 dm² | sim |
| Alongamento (AR) | — | 6 | 2 a 30 | sim (vem preenchido) |
| Ângulo máximo do nariz | ° | 12 | 3 a 25 | sim (vem preenchido) |
| Temperatura | °C | a do seletor (20) | −20 a 50 | sim (vem preenchido) |
| Altitude | m | a do seletor (0) | 0 a 5.000 | sim (vem preenchido) |
| Incidência da asa (i) | ° | 0 | −5 a 10 | avançado |
| Fator de Oswald (e) | — | 0,8 | 0,5 a 1 | avançado |
| Espessura mínima | % da corda (mostra mm) | 7 | 0 (desligado) a 25 | avançado |
| Bordo de fuga mínimo original | mm na corda média | 0 (desligado) | 0 a 5 | avançado |

- Todo campo numérico tem a calculadora do app. Não há variável global (a janela não pertence a um recurso).
- Fora da faixa ou Vs ≥ Vc: mensagem no próprio campo e **Calcular** desligado. Vc < 1,3·Vs: só aviso.
- Os valores ficam guardados no aparelho (`localStorage["wj:aerofolios"].missao`). Velocidade, altitude e temperatura são
  as mesmas da condição de voo do seletor.
- Abaixo dos campos, ao vivo e sem polares: envergadura b = √(AR·S), corda média c = √(S/AR), **carga alar** em g/dm²,
  Re no estol e no cruzeiro, CL no estol e no cruzeiro.

**Quando ele ainda não sabe a área:** botão **Calcular pela velocidade de estol**, ao lado do campo, com "CL máximo da
asa" = 1,0 (editável, 0,6 a 1,4): S = 2·m·g / (ρ·Vs²·CL). No exemplo do treinador dá 42,7 dm². O campo passa a mostrar
"calculada"; digitar por cima volta a ser manual. Pela mesma caixa dá para informar a **envergadura** em vez da área
(S = b²/AR).

## 4. Cálculo

ρ e μ vêm de `propriedadesAr(temperatura, altitude)` (`src/comum/ar.ts`); g = 9,80665 m/s².

| Grandeza | Expressão |
|---|---|
| Peso | W = m·g |
| Corda média geométrica | c = √(S / AR) |
| Envergadura | b = √(AR·S) |
| Reynolds | Re = ρ·V·c / μ, com V = Vs e V = Vc |
| CL no estol (o CL máximo exigido da asa) | CL_s = 2W / (ρ·Vs²·S) |
| CL de cruzeiro | CL_c = 2W / (ρ·Vc²·S) |
| Cl máximo exigido do perfil | CL_s / 0,9 |
| Folga de estol | margem = 0,9·Clmáx / CL_s − 1 |
| Ângulo do nariz no estol (graus) | θ = α2D(CL_s) + (180/π)·CL_s / (π·e·AR) − i |
| Arrasto da asa no cruzeiro | CD = Cd(CL_c) + CL_c² / (π·e·AR); D = ½ρVc²·S·CD |

- **α2D(CL_s)** é o ângulo em que a polar **do perfil** (2D), no Re do estol, atinge Cl = CL_s, no trecho que sobe entre
  Cl = 0 e o estol, por interpolação linear.
- **θ é o ângulo da asa 3D menos a incidência:** quanto a fuselagem fica com o nariz para cima, voando nivelado, na
  velocidade de estol. A tela mostra os dois: "perfil 6,2° · avião 8,4°".

**Aproximações, ditas na dica "Como isto é calculado":**

1. Corda constante (a média). Com afilamento, a ponta voa em Re menor e pode estolar antes.
2. Cl máximo da asa = 0,9 do perfil (o mesmo do §9 de `aerofolios.md`).
3. Asa **sem flape** e sem aileron caído.
4. Seção voando no Cl da asa (Cl ≈ CL); distribuição real na envergadura fica para a malha de vórtices.
5. Sem fuselagem, cauda, trem ou hélice: o L/D mostrado é **"só da asa"** e é otimista.
6. A polar é **estimada** (a referência da rede é o XFOIL, não túnel) **[F6a]**.
7. Sustentação sem a parcela da cauda (compensação).

## 5. Seleção

### 5.1 Cortes, nesta ordem

| # | Corte | Regra | Precisa de polar |
|---|---|---|---|
| 1 | Espessura | espessura < mínima | não |
| 2 | Bordo de fuga | (bordoFuga %)·c < mínimo, se ligado | não |
| 3 | Sem polar | a rede recusou o contorno **[F6a]** | — |
| 4 | Estol | 0,9·Clmáx(Re do estol) < CL_s | estol |
| 5 | Ângulo do nariz | θ > máximo | estol |
| 6 | Cruzeiro | a polar não chega a CL_c | cruzeiro |

- Cada perfil conta **uma vez**, no primeiro corte que o tira. A tela mostra: "1.734 perfis → espessura 212 · estol 640 ·
  ângulo 45 · **837 aprovados**".
- Polar sem o pico do estol na faixa (`clMax.noLimite` **[F6a]**): vale a estimativa segura (começo do patamar ou o Cl a
  12°; `aerofolios.md` §8.1), não o maior Cl lido. Se passa, passa, com a folga marcada "≈"; se não passa, conta no corte
  de estol.

### 5.2 Nota (0 a 100) entre os aprovados

Cada critério vira um número de 0 a 1. A escala é **fixa**, menos a do arrasto, que é relativa ao melhor aprovado; assim
um perfil estranho no catálogo não muda a ordem dos outros.

| Critério | Normalização |
|---|---|
| Arrasto | n_D = menor Cd(CL_c) entre os aprovados / Cd(CL_c) do perfil |
| Folga de estol | n_E = margem / 0,30, limitada a 0…1 (acima de 30 % de folga não soma) |
| Momento | n_M = 1 − abs(Cm em CL_c) / 0,15, limitada a 0…1 (menos momento = cauda menor) |
| Estrutura | n_T = (espessura % − 6) / 9, limitada a 0…1 (6 % = 0; 15 % ou mais = 1) |

nota = 100 · Σ(peso·n) / Σ(peso) · f_conf

Pesos (editáveis de 0 a 100; soma livre; todos 0 não calcula):

| Conjunto | Arrasto | Estol | Momento | Estrutura |
|---|---|---|---|---|
| Equilibrado (inicial) | 50 | 30 | 10 | 10 |
| Treinador | 25 | 50 | 10 | 15 |
| Planador | 65 | 20 | 10 | 5 |

Mudar pesos ou os campos do ângulo, da espessura ou da fuga **não recalcula as polares**: só corta e ordena de novo.
Empate (diferença < 0,05 para o primeiro do grupo): menor Cd, depois o nome. Aparecem os **10 primeiros**; "Ver mais 10" mostra os seguintes.

### 5.3 A frase do motivo

Montada por regra, sempre igual para os mesmos números:

- **Pontos fortes:** os dois maiores n entre os critérios com peso > 0 (empate: o de maior peso), **só se n ≥ 0,5**: sem
  isso um perfil de 7 % sairia como "espesso". Pode sobrar um só, ou nenhum (a frase é só a ressalva).
- **Ressalva:** o menor n dos quatro critérios, se for < 0,5.

| Critério | Forte | Ressalva |
|---|---|---|
| Arrasto | "o menor arrasto no cruzeiro" (n = 1) ou "arrasto X % acima do menor" | "arrasto X % acima do menor" |
| Estol | "estol com X % de folga" | "pouca folga de estol (X %)" |
| Momento | "momento baixo (Cm y)" | "pede mais do estabilizador (Cm y)" |
| Estrutura | "espesso (x %), bom para a longarina" | "fino (x %), longarina apertada" |

Exemplo: "Espesso (15 %), bom para a longarina, e estol com 22 % de folga; pede mais do estabilizador (Cm −0,095)."

### 5.4 Nenhum perfil passa

Em vez de lista vazia: os contadores, o corte que mais tirou e o que mudar, com botão que aplica o valor:

- **Estol:** "O melhor perfil aceita Vs ≥ 6,4 m/s (ou área ≥ N dm²)", com Vs_min = √(2W / (ρ·S·0,9·Clmáx_melhor)).
  Se nesse CL o ângulo do nariz passar do limite, vale o maior CL em que os dois cortes passam. O valor é arredondado
  **para cima** (Vs em 0,01 m/s, área em 0,1 dm²); o que sair da faixa do campo, ou Vs ≥ Vc, não é oferecido.
- **Ângulo:** "O menor ângulo encontrado é X°. Aumente o limite ou a incidência."
- **Espessura / fuga:** "Baixe para X".

Para 1 a 9 aprovados, mostra os que houver, com os mesmos contadores.

## 6. Confiança das polares

- **Confiança do perfil** C = o menor entre a confiança no ponto de cruzeiro e no ponto do Cl máximo do estol **[F6a]**.
- **Fator na nota:** f_conf = 0,7 + 0,3·min(1, C / 0,9). Com C ≥ 0,9 (`CONFIANCA_BAIXA`) não há desconto; o pior caso
  perde 30 %. É um valor de partida: rever com uso real.
- C < 0,9: selo **"confiança baixa"** na linha e a frase ganha "(estimativa incerta neste Re)".
- **Re do estol < 50.000** (`RE_BAIXO`): faixa de aviso no topo da lista: "Reynolds muito baixo: a ordem pode não se
  confirmar no voo". Abaixo de 20.000 a mesma faixa diz para usar os resultados só como triagem.
- **Mach > 0,3:** aviso (não deve acontecer em aeromodelo).
- **Re fora de 1.000 a 10⁹:** o motor recusa; a mensagem aponta corda e velocidade.
- Perfil importado com forma aproximada (desvio do ajuste > 0,5 % da corda, aviso do motor): selo "forma aproximada".
- Polares **importadas** do XFOIL/XFLR5 não entram na escolha: só existem para alguns perfis e a comparação ficaria injusta.

## 7. Desempenho, guarda e offline

- Tudo de polar roda no **Worker** das polares (`src/aerofolios/polaresWorker.ts`), com `varrerPerfis` **[F6a]**: lotes de 25,
  barra "Perfil N de M", **Cancelar** entre lotes e `ceder()` para a tela e o cancelar responderem. As coordenadas são
  lidas sob demanda.
- **Medido** no Node desta nuvem com o motor do ramo F6a: 1.650 perfis × 27 ângulos em **4,5 s** (2,7 ms por perfil).
  A F6c-2 mediu a escolha inteira no navegador (§16). No tablet **não foi medido**.
- **Guarda:** por perfil, o resumo e as curvas de cada Reynolds, no aparelho (IndexedDB `wjpolares`, separado do catálogo), com a chave
  versão dos pesos + Ncrit + Reynolds + forma do perfil. O Reynolds de cálculo é **arredondado em degraus de 5 %**, para
  pequenas mudanças de massa ou velocidade aproveitarem a conta; a tela mostra o valor exato. Ficam as 4 condições mais
  recentes (≈ 0,6 KB por perfil, perto de 1 MB cada). Importar catálogo não apaga o que vale: a chave segue a forma do perfil.
- **Resultados em parte:** durante o cálculo a lista já mostra os melhores até ali, marcada "parcial". Cancelar mantém o
  parcial com essa marca.
- **Offline:** os pesos (≈ 280 KB) precisam de internet só no primeiro uso **[F6a]**; depois tudo é local.
- **Sem os pesos** (nunca baixados ou publicação sem eles): a janela mostra a mensagem do motor (`PesosAusentes`), calcula
  o que não depende deles (área, corda, Re, CL, Cl exigido) e aplica só os cortes geométricos, **sem nota nem top 10**,
  com o botão "Tentar de novo".

## 8. Tela

### 8.1 Onde fica

No seletor de perfis (Toolbox → Perfis aerodinâmicos, e de dentro da Asa), botão **Pela missão** no topo, ao lado de
"Importar catálogo". Ele troca o conteúdo da mesma janela; **Lista completa** volta. Os atalhos "Escolher pela
necessidade" continuam como estão. No Corpo aerodinâmico o botão não aparece.

### 8.2 Tablet (1280×800) e computador

```
┌ Perfil pela missão · Pré-dimensionamento ─────────────── [Lista completa] [✕] ┐
│ Missão (360 px, rola)      │ 1.734 → espessura 212 · estol 640 · ângulo 45     │
│  Massa, Vc, Vs             │ ┌ 1  T2 (§9.1)        73   [Usar este perfil] ┐  │
│  Área  [Calcular]          │ │ Cd 0,0165 · folga 22 % · nariz 8,4° · t 15 % │  │
│  Alongamento, nariz        │ │ Espesso, bom para a longarina, e estol…      │  │
│  Temperatura, altitude     │ └──────────────────────────────────────────────┘  │
│  b, c, carga, Re, CL       │  2 …                                              │
│  Prioridade [Equilibrado▾] │  (10 linhas; "Ver mais 10")                       │
│  ▸ Avançado                │                                                   │
│  [Calcular]                │                                                   │
└────────────────────────────┴───────────────────────────────────────────────────┘
```

- Alvos ≥ 44 px; nada depende de passar o mouse. Caneta, dedo e mouse.
- Tocar na linha abre o detalhe (desenho, grandezas, polares da F6b quando existir) por cima da lista, com **Voltar**;
  **Comparar** (até 4) e **Favoritar** como no seletor.
- Computador: o mesmo, com botões compactos; Enter calcula, Esc fecha.
- Celular: duas telas (Missão / Resultados).
- Entrada alterada depois do cálculo: a lista fica esmaecida com "desatualizado" até Calcular de novo (pesos e cortes
  atualizam na hora).

### 8.3 Usar este perfil

- **Aberto de uma estação da Asa:** devolve o perfil para aquela estação; não mexe em corda nem envergadura. Se a corda da
  asa diferir mais de 25 % da corda média da missão, avisa antes.
- **Aberto pela Toolbox:** cria a asa retangular com a **envergadura, a corda e a incidência da missão** (hoje o Usar cria
  1000 × 200).
- O perfil entra nos usados recentemente e vai com as coordenadas dentro da peça, como hoje.

## 9. Exemplos para os testes

Os perfis e os valores de polar abaixo são **hipóteses**, não perfis reais nem saída da rede. No teste, cada polar é uma
tabela em α de −8° a 18° (grau em grau): Cl = a0·(α − αL0); Cd, Cm e confiança constantes; Clmáx dado. e = 0,8.

### 9.1 Treinador

m = 1,5 kg · Vc = 14 m/s · Vs = 8 m/s · S = 42 dm² · AR = 5,5 · 25 °C · 800 m · i = 2° · nariz ≤ 12° · espessura ≥ 7 % ·
pesos Treinador.

Calculado: ρ = 1,0759 kg/m³ · μ = 1,8371·10⁻⁵ Pa·s · b = 1,520 m · c = 276,3 mm · carga 35,7 g/dm² · Re 129.463 (estol) e
226.560 (cruzeiro) · CL_s = 1,0173 · Cl exigido 1,1304 · CL_c = 0,3322 · CD induzido 0,00798.

| Perfil | t % | Clmáx | αL0 ° | a0 /° | Cd | Cm | C | Folga % | Nariz ° | Resultado |
|---|---|---|---|---|---|---|---|---|---|---|
| T1 | 12 | 1,30 | −2 | 0,105 | 0,0130 | −0,045 | 0,95 | 15,0 | 9,91 | 2º, nota 64,7 |
| T2 | 15 | 1,38 | −4 | 0,100 | 0,0165 | −0,095 | 0,93 | 22,1 | 8,39 | **1º, nota 73,4** |
| T3 | 9 | 1,05 | −2 | 0,108 | 0,0105 | −0,040 | 0,95 | −7,1 | 9,64 | corte: estol |
| T4 | 6 | 1,20 | −3 | 0,105 | 0,0110 | −0,070 | 0,90 | 6,2 | 8,91 | corte: espessura |
| T5 | 12 | 1,20 | 0 | 0,100 | 0,0120 | 0 | 0,96 | 6,2 | 12,39 | corte: ângulo |
| T6 | 11 | 1,25 | −2,5 | 0,105 | 0,0118 | −0,060 | 0,60 | 10,6 | 9,41 | 3º, nota 51,3 (f = 0,900) |

n (arrasto, estol, momento, estrutura): T2 = 0,715 / 0,736 / 0,367 / 1,000 · T1 = 0,908 / 0,500 / 0,700 / 0,667 ·
T6 = 1,000 / 0,353 / 0,600 / 0,556. Arrasto da asa (T2): CD 0,0245, D = 1,08 N, L/D só da asa 13,6.

### 9.2 Planador

m = 1,2 kg · Vc = 10 m/s · Vs = 7 m/s · S = 40 dm² · AR = 12 · 20 °C · 0 m · i = 2° · nariz ≤ 12° · espessura ≥ 7 % ·
pesos Planador.

Calculado: ρ = 1,2041 · μ = 1,8133·10⁻⁵ · b = 2,191 m · c = 182,6 mm · carga 30 g/dm² · Re 84.866 e 121.237 ·
CL_s = 0,9973 · Cl exigido 1,1081 · CL_c = 0,4887 · CD induzido 0,00792.

| Perfil | t % | Clmáx | αL0 ° | a0 /° | Cd | Cm | C | Folga % | Nariz ° | Resultado |
|---|---|---|---|---|---|---|---|---|---|---|
| P1 | 8,5 | 1,25 | −2,5 | 0,105 | 0,0121 | −0,055 | 0,93 | 12,8 | 6,89 | **1º, nota 79,7** |
| P2 | 9,6 | 1,35 | −3,5 | 0,105 | 0,0135 | −0,085 | 0,90 | 21,8 | 5,89 | 2º, nota 77,7 |
| P3 | 12 | 1,30 | −2 | 0,105 | 0,0165 | −0,045 | 0,95 | 17,3 | 7,39 | 4º, nota 68,4 |
| P4 | 7,5 | 1,08 | −2 | 0,108 | 0,0105 | −0,030 | 0,90 | −2,5 | 7,13 | corte: estol |
| P5 | 8,0 | 1,22 | −3 | 0,105 | 0,0118 | −0,070 | 0,72 | 10,1 | 6,39 | 3º, nota 73,5 (f = 0,940) |

P4 tem o menor Cd e fica de fora pelo estol: por isso o arrasto é relativo ao melhor **aprovado** (P5).

### 9.3 Variações

- Planador com **Vs = 5,5 m/s**: CL_s = 1,615 (exige Cl 1,795); os cinco caem no estol; o mínimo pelo Clmáx 1,35 do
  P2 é 6,3418 m/s e a tela propõe **Vs ≥ 6,35 m/s** (ou área ≥ 53,2 dm²). Arredondar para 6,34 não serviria:
  CL_s = 1,2157, e o P2 aceita 0,9 × 1,35 = 1,2150.
- Área calculada com CL = 1,0: treinador **42,73 dm²**; planador **39,89 dm²**.

## 10. Critérios de aceite

**Motor (Node, no `pnpm teste`, sem pesos da rede):**

1. Os dois exemplos: ρ, μ, b, c, Re, CL e CD com erro < 0,1 %; θ a ±0,01°; notas a ±0,1; mesma ordem.
2. Contadores: treinador 6 → espessura 1, estol 1, ângulo 1, aprovados 3; planador 5 → estol 1, aprovados 4.
3. Variações do §9.3: valores propostos conferidos, e aplicar o proposto aprova ao menos um.
4. Entradas inválidas (vazias, fora da faixa, Vs ≥ Vc, pesos todos 0) devolvem mensagem por campo, sem exceção.
5. A frase sai igual para os mesmos números, com as regras do §5.3.
6. Polar sem pico de estol, polar que não chega a CL_c e perfil com erro contam no corte certo.

**Com a rede (pula com aviso se não houver pesos) [F6a]:**

7. Catálogo NACA de fábrica nos dois exemplos: roda inteiro, sem erro não tratado, e cancelar para no lote seguinte.
8. Segunda execução igual usa a guarda (nenhuma polar recalculada).

**Interface (Playwright, tablet 1280×800 com toque; computador e celular):**

9. Abrir pela Toolbox, preencher sem teclado físico, calcular, ver 10 linhas, **Usar este perfil** e a asa sair com b e c
   da missão.
10. Abrir por uma estação da Asa: só o perfil muda; ↶ desfaz.
11. Progresso e Cancelar durante o cálculo; a janela responde (nenhuma tarefa longa > 200 ms na thread da tela).
12. Sem rede e sem pesos: mensagem, cortes geométricos e nenhum top 10. Sem rede com pesos guardados: tudo funciona.
13. Alvos ≥ 44 px e sem rolagem lateral nas três larguras.
14. Registrar no PR o tempo do catálogo inteiro (cloud; no tablet real, se ele testar).

## 11. Ligação com a Aeronave e a malha de vórtices

Só o que precisa nascer compartilhado; nada além disso na F6c.

- **Condição de voo e missão** (`Missao`: massa, velocidades, S, AR, ar, incidência, e) num tipo puro em
  `src/aerofolios/missao.ts`, que o Assistente de aeronave (§9 de `aerofolios.md`, F7) reaproveita como entradas, somando
  o que é dele (envergadura máxima, cauda, fuselagem).
- **Polares guardadas** (§7) num módulo sem tela, para a malha de vórtices ([WJFlow](../global/wjflow.md), nível 1 do plano
  de 26/12/2026) ler o mesmo Cl, Cd e Cm por seção sem recalcular.
- A malha de vórtices substituirá as aproximações 1, 2, 4 e 7 do §4 para **uma asa escolhida**; a triagem do catálogo
  continua com esta conta simples (rodar vórtices em 1.700 perfis não muda a ordem e custa muito mais).
- O Assistente recebe o perfil pelo mesmo `PerfilAero`; não há formato novo.

## 12. Fatias

| Fatia | Conteúdo | Arquivos | Modelo | Depende de |
|---|---|---|---|---|
| **F6c-1** ✅ | Motor puro: entradas e validação, §4, cortes, nota, frase, "nenhum passa", área; testes dos §9 | `src/aerofolios/missao.ts`, `scripts/teste-missao.ts`, `package.json` | Opus | F6a no `main` (tipos `CurvasPolar`/`ResumoPolar`) |
| **F6c-2** ✅ | Varredura da missão no Worker em dois estágios, guarda no aparelho, progresso, cancelar, sem pesos; medida de tempo | `src/aerofolios/varreduraMissao.ts`, `guardaPolares.ts`, `polaresWorker.ts`, `polaresCliente.ts`, `armazenamento.ts`, `scripts/teste-varredura-missao.ts` | Opus | F6c-1 |
| **F6c-3** ✅ | Tela, "Usar este perfil" e roteiro nos três aparelhos | `src/ui/painelMissao.ts` + `.css` (novos), `src/ui/seletorPerfis.ts`, `src/main.ts`, `scripts/roteiro-missao.cjs` | Sonnet | F6c-2 e a tela das polares (F6b) publicada |

Em paralelo: **F6c-1 pode andar junto com a F6b** (arquivos diferentes). F6c-2 e F6c-3 **não**: mexem no Worker e no
seletor, os mesmos da F6b. Cada fatia atualiza este arquivo, a skill do mapa e, quando houver decisão, `regras/wjcad.md`.

## 13. Riscos

| Risco | O que se faz |
|---|---|
| Cl máximo estimado em Re baixo erra, e é ele que corta | Selo de confiança, aviso de Re, texto "estimado"; folga de 10 % já embutida |
| A nota parece mais precisa do que é (diferenças de 1 ponto) | Mostrar a nota **sem casas** e os números que a formam; dica "diferenças pequenas não decidem" |
| Coordenadas ruins num catálogo importado geram polar ótima e falsa | Aviso de forma aproximada; o desenho do perfil no detalhe; fator de confiança |
| Tempo no tablet acima do estimado | Cortes antes das polares, guarda, parcial na tela; se preciso, ângulos a cada 2° na triagem e 1° nos 30 melhores |
| Muitos aprovados quase iguais (variantes da mesma série) | Aceito na primeira versão; se incomodar, agrupar "parecidos" |
| Asa real afilada ou elíptica estola diferente | Dito na tela (aproximação 1); malha de vórtices depois |

## 14. Decisões do Johann (26/12/2026: "Usar as recomendadas")

1. **Ângulo máximo do nariz** (ele pediu "ângulo máximo de decolagem"): quanto o avião fica de nariz alto voando na
   velocidade de estol, já descontada a incidência.
2. **Prioridades da nota:** três conjuntos prontos (Equilibrado, Treinador, Planador), com pesos editáveis.
3. **Sem saber a área:** o app calcula pela velocidade de estol (CL 1,0 editável) ou pela envergadura.
4. **"Usar este perfil" pela Toolbox:** cria a asa com a envergadura e a corda da missão.

## 15. Como ficou a F6c-1 (26/12/2026)

`src/aerofolios/missao.ts`, puro: `CAMPOS_MISSAO` (rótulo, unidade, inicial e faixa do §3), `validarMissao`,
`calcularMissao`, `areaPeloEstol`, `areaPelaEnvergadura`, `avisosDaMissao`, `CONJUNTOS_PESOS` e `selecionarPerfis`.
Teste: `scripts/teste-missao.ts` (critérios 1 a 6 do §10; com os pesos, também 9 NACA pela rede).

- **Duas fases:** `selecionarPerfis` aceita candidatos sem polar e devolve em `faltam.estol` e `faltam.cruzeiro` os ids a
  calcular. O Worker chama, calcula o estol, chama de novo, calcula o cruzeiro de quem passou e chama a última vez. No
  meio do caminho o mesmo retorno é o resultado parcial.
- **"Não recalcula" (§5.2) vale para pesos e para apertar limites.** Afrouxar espessura, fuga ou ângulo pode trazer de
  volta perfis cortados antes da polar: eles aparecem em `faltam`, e só esses precisam de conta.
- **α:** a incidência é medida da corda, então as polares precisam vir com α da corda. As calculadas já vêm (o contorno é
  normalizado antes da rede). As importadas teriam de passar por `noAlfaDaCorda`, mas não entram na escolha (§6).
- **"Sem polar"** inclui erro no estol ou no cruzeiro, curva que não sobe e polar sem Cm ou sem confiança.
- **Espessura mínima** compara o valor com 1 casa, como os filtros do seletor (11,96 % vale 12,0 %).
- **Forma aproximada:** o motor recebe `desvioForma` por candidato, mas `varrerPerfis` ainda não devolve o desvio do ajuste
  (`AjusteKulfan.erro`): a F6c-2 acrescentou `desvioForma` ao `ResultadoVarredura`.
- **Sugestões** (§5.4): uma por corte que tirou alguém, do maior ao menor; os valores de cada uma são alternativas (aplicar
  um só). Vs e área supõem o Cl máximo do Reynolds atual: depois de aplicar, o estol é recalculado no Reynolds novo.

## 16. Como ficou a F6c-2 (26/12/2026)

`src/aerofolios/varreduraMissao.ts` (sem DOM) junta o motor, a rede e a guarda; roda em `polaresWorker.ts`. A tela chama
`MotorPolares.missao` (`polaresCliente.ts`):

```ts
const r = await motor.missao({ missao, limites, pesos, perfis }, { sinal, aoAndar: ({ selecao, feitos, total }) => … });
```

- **Entrada:** `missao`, `limites` e `pesos` já passados por `validarMissao`; `perfis` = `{ id, nome, espessura, bordoFuga }`
  de cada `ItemIndice` (as duas últimas de `grandezas`). A tela pode mandar só os que passam nos filtros dela.
- **`r.estado`:** `completa`; `cancelada` (a seleção vale para os `feitos` de `total`: mostrar "parcial"); `semPesos` (só os
  cortes geométricos, sem aprovados nem sugestões, com a mensagem em `r.aviso`; "Tentar de novo" = chamar outra vez). Só
  rejeita em defeito de verdade.
- **Dois estágios por lote, não no catálogo inteiro:** em cada 25 perfis, o estol e em seguida o cruzeiro de quem passou.
  O número de contas é o mesmo, a barra é uma só ("Perfil N de M") e a lista parcial tem notas desde o primeiro lote. As
  notas parciais podem mudar: o menor arrasto é o dos perfis já vistos.
- **M conta só os perfis que precisam de conta.** Com tudo na guarda, `total` é 0 e `aoAndar` nem é chamado. Por isso
  mudar pesos ou limites é só chamar `missao` de novo.
- **Cancelar** (`AbortController`) para no lote seguinte e não espera o download dos pesos; o que já foi calculado fica na
  guarda. Pedir outra missão cancela a que estiver andando, que volta como `cancelada`.
- **Guarda** (`guardaPolares.ts`): um registro por condição, com Cl, Cd, Cm, confiança e desvio de cada forma em 32 bits;
  a conta nova passa pela mesma precisão, então a segunda vez dá a mesma lista. A chave da forma é a designação nos NACA e
  um resumo das coordenadas nos importados, gravado junto do índice ao importar (os importados antigos são completados na
  primeira escolha). Perfil editado muda de forma e é recalculado. Saem as condições além das 4 mais recentes e as de
  outra versão da rede. Mudou o ajuste de Kulfan, a fórmula dos NACA ou os ângulos: subir `VERSAO_GUARDA`.
- **Aparelho cheio, bloqueado, lento (4 s) ou com registro estragado:** nada falha; a memória do Worker serve enquanto ele
  viver. Erro de leitura de coordenadas não vai para a guarda.
- **O Reynolds em degraus** muda o de cálculo em até 2,5 %; os números mostrados (`selecao.numeros`) são os exatos.
- **Tempo** (`scripts/roteiro-missao-worker.cjs`, Chromium desta nuvem, tela de tablet simulada, **não é o tablet**): 1.650
  NACA, 1.578 depois da geometria, quase todos passando ao cruzeiro (o pior caso): **30 s**, primeira lista em 0,4 s,
  pausa máxima da tela de 11 ms. Mudar os pesos: 0,1 s. Reabrir com a guarda: 0,2 s. Se o tablet for de 3 a 5 vezes mais
  lento, o catálogo inteiro leva de 1,5 a 2,5 min na primeira vez, acima da estimativa inicial. Saídas, se incomodar:
  triagem com ângulos de 2 em 2° (§13) ou filtrar a família antes.

## 17. Como ficou a F6c-3 (26/12/2026)

`src/ui/painelMissao.ts` + `.css`, dentro da janela do seletor (`seletorPerfis.ts`): botão **Pela missão**, campos com
erro por campo, área calculada pelo estol ou pela envergadura, pesos editáveis, progresso com cancelar e continuar,
lista parcial, "desatualizado", 10 linhas e "Ver mais 10", detalhe por cima da lista, sugestões quando nenhum perfil
passa e "sem pesos" com "Tentar de novo".

**Escolhas da sessão** (não são frase do Johann; mudam se ele pedir):

- O botão **Pela missão** não aparece para quem abre o seletor com `somenteSimetricos` definido, ligado ou não: Corpo
  aerodinâmico, fuselagem e perfil no esboço.
- **Usar este perfil:** as medidas viajam junto no perfil devolvido e `asaRetangular` aplica envergadura, corda e
  incidência.
- Abrir o detalhe de um perfil põe a corda da missão na condição de voo do seletor (desenho, polares e mm).
- Mudar um peso ou um limite depois de **Cancelar** retoma a conta.
- A área marcada como "calculada" acompanha a massa e a Vs até ser digitada.
- **Usar** numa lista desatualizada usa as medidas da missão que foi calculada, não as dos campos.
- Aberto por uma estação da Asa: aviso antes de usar se a corda da estação diferir mais de 25 % da corda da missão.

**Conferido** por `scripts/roteiro-missao.cjs` (`pnpm pesos`; `pnpm dev --port 5199`; `node scripts/roteiro-missao.cjs`):
Chromium desta nuvem em tablet 1280×800 com toque, computador e celular; capturas em `docs/global/capturas/missao/`.
**Não foi medido em tablet real** (tempo de cálculo e conforto do toque).
