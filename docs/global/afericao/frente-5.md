# Aferição — frente 5: geometria e massa do WJCAD

Conferência independente: quem aferiu não escreveu o código. Inventário e suspeitas: `inventario-frentes-5-6.md`. Teste:
`scripts/afericao-frente-5.ts` (roda o **worker real** do kernel no Node, `src/kernel/worker.ts`, e as contas de
`src/kernel/avaliar.ts` e `src/montagem/modelo.ts`). O código do app não foi alterado.

## 1. Método (escrito e gravado no git antes da primeira comparação)

**Referências**, nenhuma vinda do código do app:
- sólidos simples: fórmulas fechadas (cone, tronco, esfera, meia esfera, toro, tubo, cilindro inclinado com
  J = Ix(1 − nnᵀ) + Ia·nnᵀ, bloco furado por Steiner; lente de duas esferas; cilindros em cruz = 16r³/3);
- perfil NACA: fórmula de 4 dígitos escrita no próprio teste (20 000 trechos por lado), com área, momentos e perímetro por
  polígono; loft = tronco de cone generalizado; revolução = soma de troncos de cone;
- medidas: a posição com que o próprio caso foi construído;
- 4.9 (aeronave) é **comparação interna**: Montagem × Peça. A da Peça tem referência própria em `teste-uniao-aeronave.ts`.

**Tolerâncias:**

| Nome | Valor | Motivo |
|---|---|---|
| fechado | 0,001 % | plano, cilindro, cone, esfera e toro: o próprio código diz que a conta do kernel é exata neles; 0,001 % é 100 × menor que o efeito de qualquer tolerância de fabricação |
| livre | 0,1 % | superfície livre: a mesma que o app já promete para o volume (`teste-medida-volume.ts`); cobre a curva que passa pelos pontos do perfil |
| módulo W | 0,5 % | entra direto na tensão; fator de segurança se lê com 2 algarismos |
| comprimento | 0,0006 mm | a tela mostra 3 casas: meio dígito, mais folga de arredondamento |
| ângulo | 0,006° | a tela mostra 2 casas: idem |
| exato | — | contagem, ou "avisa / não avisa" |

**Convenção do ângulo:** `docs/global/regras/wjcad.md` (03/12/2026) fixa 0°–90° entre **planos**, "o mesmo critério do
Medir". Para **face × aresta não há convenção escrita** (`docs/funcional/avaliar.md` §1 só diz "ângulo entre
faces/arestas/planos"). Usei a definição da geometria: ângulo entre reta e plano, 0° quando a reta é paralela ao plano.

**Centro a centro:** a documentação não define o termo para faces cilíndricas no Medir. Na Montagem, `montagem.md` usa
"centro a centro" para a distância entre os **eixos**. Usei a mesma: entre eixos paralelos, a distância perpendicular. Entre
bordas circulares, a distância no espaço entre os centros.

**Falha do booleano (1.16):** provocada, trocando no kernel o construtor do comum por um que lança. Mostra o que o app faz
**se** falhar. Os casos 1.1 a 1.14 procuram falhas naturais nas situações difíceis para booleano: faces coincidentes, corpos
repetidos, tangência, quase coincidência.

**Grupos de casos:** 1 interferência · 2 ângulos · 3 centro a centro · 4 massa da montagem e corpos STL · 5 superfície livre
(área, interferência, seção) · 6 seções planas · 7 sólidos de solução fechada · 8 distâncias.

## 2. Resultado: 123 de 143 casos dentro da tolerância, 20 reprovados

### As cinco suspeitas

| # | Veredito | Números |
|---|---|---|
| 1. Falha do booleano vira "Nenhuma interferência" | **confirmada, também sem provocar** | falha provocada: lista vazia, sem aviso (1.16). Natural: esferas R20 e R15 com a segunda em (20; −15; 0), 2408,6 mm³ em comum, o app não lista nada (1.17); ali o kernel não lança erro, devolve volume 0 |
| 2. Face × aresta dá o ângulo com a normal | **confirmada** | aresta paralela à face: 90° (certo 0°); perpendicular: 0° (certo 90°); rampa de 30°: 60°. Não há convenção escrita para este par. Face × face e aresta × aresta certos |
| 3. "Centro a centro" soma desvio axial | **confirmada** | entre eixos 30: furos cegos de faces opostas em placa de 40 → 50; pinos em planos a 25 → 39,051; cilindros coaxiais → 20 (certo 0). Mesma face: certo |
| 4. Componente sem sólido some da massa | **confirmada** | pino + peça só de STL: 12,57 g em vez de 72,57 g (−82,7 %), "Componentes: 1", sem aviso (pela leitura de `montagem/main.ts`, a janela só avisa peça sem material) |
| 5. Área e volume de interferência em perfil fino | **metade** | **área: não procede** nos casos medidos (erro ≤ 0,003 % nos casos da tabela). **Interferência: confirmada e pequena**: +0,113 % no NACA 0009 inteiro, −1,10 % no 0003 (varredura, §4) |
| 6. W pela fibra em 17 pontos (extra) | **confirmada** | círculo com a emenda girada 11,25°: W 1,96 % alto, contra a segurança (6.4). No NACA 2412: +0,34 %, dentro |

### Achados novos

1. **Booleano com esferas sai errado (1.8, 1.17, 1.18), o mais grave.** Esferas R20 a 10 mm em X: comum 33 510 mm³ (a esfera
   inteira) em vez de 21 206. No corte, a esfera R20 menos outra em (−10; 0; 0) fica **sem corte nenhum**. Causa medida: o comum bruto
   sai certo e válido; depois de `SimplifyResult(true, true, 1e-3)` (`src/kernel/booleanas.ts:25`) o sólido fica **inválido**.
   A mesma chamada está em `src/kernel/regenerar.ts:326`, que **não executei**.
2. **Um componente STL derruba a Interferência da montagem inteira (4.7):** "Peça ainda não calculada no kernel", mesmo com dois
   sólidos se atravessando.
3. **Peça com sólido e corpo STL juntos (4.8):** Propriedades de massa ignora o STL (−82,7 % no caso), sem campo de aviso.
4. **Aeronave na Montagem (4.9):** as partes não são unidas e o material comum conta em dobro: +16,0 % de volume contra a mesma
   peça aberta na Peça (7183 × 6191 cm³, partes maciças). Comparação interna.
5. **"Distância normal" some em faces paralelas giradas (8.6):** em 8 de 50 posições. Causa provável: o limite de 1e−6° em
   `avaliar.ts` é menor que o arredondamento do `acos`. A barra de status usa 0,01°.
6. **Centro de esfera incompleta (3.7):** usa o centro da superfície: 100,499 em vez de 100.

O resto passou: volume, área, centro e inércia dos sólidos fechados com diferença abaixo de 0,00001 %, STL fechado, seções (inclusive Iuv,
I1, I2 e ângulo) e distâncias mínimas.

## 3. Correções propostas (nada foi corrigido)

| Onde | Proposta |
|---|---|
| `booleanas.ts:25`, `regenerar.ts:326` | medir ou validar antes e depois de simplificar; se ficar inválido ou o volume mudar, ficar com o bruto. Para a interferência, nem simplificar. Testar tempo e nomes de faces |
| `worker.ts` interferência | devolver também os pares que falharam; a janela lista "não verificado". Volume 0 com caixas sobrepostas: conferir com o bruto. Pular peça sem sólido e dizer qual. Medir com `volumeFino` |
| `avaliar.ts` ângulo | face × aresta: 90° menos o ângulo com a normal. **Escrever a convenção** em `regras/wjcad.md` |
| `avaliar.ts` centro a centro | dois cilindros paralelos: distância perpendicular entre eixos; não paralelos: menor distância entre as retas, com rótulo próprio. Esfera: centro da superfície do kernel |
| `avaliar.ts` distância normal | limite de 0,01°, como a barra de status |
| `avaliar.ts` W | extremo exato em arco e refino em torno do pior ponto nas outras curvas |
| `worker.ts` `massaPecas` + `montagem/main.ts` | usar as malhas do componente (`massaDaMalha`) e a versão unida da aeronave; o que faltar aparece pelo nome |
| `avaliar.ts` `massa` | somar sólido e malhas, ou avisar que o STL ficou fora |

## 4. O que foi feito depois da primeira rodada

- **3.3 corrigido no teste, não na tolerância:** a primeira versão escolhia as duas metades do mesmo pino e lia 0 mm; agora pega um
  cilindro de cada pino. O caso reprova igual, com 39,051.
- **1.17 e 1.18 acrescentados** ao investigar o 1.8, nas mesmas tolerâncias.
- **Varreduras fora da tabela** (scripts descartados):
  - esferas R20 × R15 numa grade de 5 mm: 122 de 398 posições com volume errado, 1 sem listar nada;
  - bruto × simplificado, 40 posições ao acaso por par: o volume mudou em toro × cilindro (corte em 35), esfera × esfera (corte em 8) e
    esfera × cilindro (comum em 1); não mudou em esfera × caixa, toro × caixa e cilindro × cilindro. Aqui a comparação é entre as
    duas saídas do kernel, **sem fórmula**. Cone × cilindro não terminou no tempo;
  - interferência de perfis inteiros: 0003 −1,10 %, 0004 −0,59 %, 0005 −0,18 %, 0008 +0,16 %, 0012 −0,01 %; a área ficou em até 0,013 %.

## 4-A. Corrigido depois (27/12/2026, ramo `claude/correcao-interferencia-massa`)

Passam agora, com as mesmas tolerâncias: **1.16, 4.5, 4.6, 4.7, 4.8 e 4.9** (129 de 143). A tabela do §6 é a da aferição original.

- Interferência (`src/kernel/conjunto.ts`): o par que falha ou não pode ser conferido volta com `volume: null` e o motivo. Conta sólido
  a sólido, porque com corpos sobrepostos na mesma peça (partes da Aeronave) o comum do conjunto saía vazio: 0 em vez de 6000 mm³.
- Par com malha STL: só é dado como conferido quando as caixas não se cruzam; senão, não verificado.
- Massa: malha fechada somada; o que fica fora é citado pelo nome. Peça com sólido e STL: soma os dois, inércia por Steiner.
- Aeronave: unida ao abrir Propriedades de massa da Montagem, uma vez por conteúdo. No convencional de 1000 mm, no Node: cerca de 8 s,
  mais 6 s se outra peça foi calculada depois dela.
- 1.8, 1.17 e 1.18 (booleano com esferas): corrigidos depois, no §8.

## 5. Não verificado

A tela (janelas não abertas no navegador nem no tablet: li o worker e as contas; o texto das janelas foi só lido); o erro do
booleano pelos recursos da Peça; tabela de densidades; massa por item da lista de materiais; espessura mínima, inclinação e
curvatura; Verificar; volume por região; lista de corte; área e interferência de fuselagem e asa completas.

## 6. Correções no Medir e na seção (27/12/2026)

Corrigidos em `src/kernel/avaliar.ts`, sem mudar tolerância nem referência: **2.1, 2.2, 2.3, 3.2, 3.3, 3.4, 3.7, 6.4 e 8.6**. Agora
**132 de 143** passam; os outros 11 continuam em `REPROVADOS` (interferência, booleano e massa). O extremo refinado também aproximou da
referência o Wu do 5.1 (0,034 → 0,003 %), do 5.2 (0,019 → 0,006 %), do 5.3 (0,341 → 0,007 %) e do 6.5 (0,008 → 0 %). Convenções em
`regras/wjcad.md`; regressão em `scripts/teste-recursos.ts`; tela em `scripts/roteiro-medir.cjs` (tablet).

### 6.1 Segunda rodada (27/12/2026, ramo `claude/correcao-medir-2`)

**Centro a centro de um cilindro com outra coisa.** O centro do cilindro era a origem do eixo, um ponto qualquer dele, e o desvio
ao longo do eixo entrava na conta: cilindro na origem × ponto (30; 40; 70) dava 86,023 em vez de 50. Agora:

- com ponto, borda circular, esfera ou outro centro: distância do centro ao **eixo** (reta sem fim);
- com cone: eixo com eixo, na regra de cilindro × cilindro (paralelos: "Centro a centro"; senão "Menor distância entre eixos"). O eixo
  do cone sai dos centros de dois paralelos da superfície, porque o kernel compilado não expõe `gp_Cone`.

Casos 3.8 a 3.15, nas tolerâncias do §1: 14 linhas, todas reprovadas antes da correção e aprovadas depois.

**Ângulo do eixo principal com I1 = I2.** Em círculo, tubo, quadrado e flange de furos iguais, Iu − Iv e Iuv são só ruído, e o
ângulo saía dele: 26,57° num círculo R0,5, 76,72° num quadrado girado 17°. Ali qualquer eixo do centroide é principal, e o app
devolve **0** quando (I1 − I2)/I ≤ **1e−6**. Ruído medido: 1e−16 a 8e−9 até 1,2 m da origem, 1,5e−7 num R0,5 a 12 m. Uma elipse Ø40
com 0,0002 mm entre os eixos (1e−5) ainda mostra o ângulo certo.

Casos 6.6 a 6.11 (reprovados antes, aprovados depois, exatos) e 6.12 a 6.15 (quase circulares, iguais antes e depois). Total sem o
4.9: **165 de 170**; os 5 que faltam são interferência e booleano.

**Volume de esfera recortada: a medição está certa, o erro é do booleano** (`booleanas.ts`, corrigido em outro ramo). Esfera R20 ∩
caixa x ≥ 15, calota de 5 mm: πh²(3R − h)/3 = 1439,897 mm³. O bruto dá 1439,897 e é válido; depois do `SimplifyResult`, 0 e inválido.
Só com a calota para +X e menor que a meia esfera, entre os casos medidos (R20, h de 5 a 35, seis direções).

**Ainda igual:** cone e toro **sem cilindro no par** (cone × cone, cone × ponto) usam o centro da área da face.

## 7. Tabela completa da aferição (antes das correções)

Gerada por `tsx scripts/afericao-frente-5.ts --tabela`. No `pnpm teste` o arquivo roda sem o 4.9 (demorado) e só falha se um caso
aprovado reprovar; os reprovados estão em `REPROVADOS` e avisam quando passarem.

| # | Caso | App | Referência | Diferença | Tolerância | Passou |
|---|---|---|---|---|---|---|
| 1.1 | Interferência: cubos de 20 mm sobrepostos em 10×10×10 [mm³] | 1000 | 1000 | -0.00000 % | 0.001 % | sim |
| 1.2 | Interferência: cubo repetido no mesmo lugar [mm³] | 8000 | 8000 | -0.00000 % | 0.001 % | sim |
| 1.3 | Interferência: cubo repetido a 0,00001 mm [mm³] | 7999.988 | 8000 | -0.00015 % | 0.001 % | sim |
| 1.4 | Interferência: cilindro repetido no mesmo lugar [mm³] | 18849.56 | 18849.56 | 0.00000 % | 0.001 % | sim |
| 1.5 | Interferência: cilindros Ø20 em cruz a 90° [mm³] | 5333.333 | 5333.333 | 0.00000 % | 0.001 % | sim |
| 1.6 | Interferência: cilindros coaxiais, 10 mm em comum [mm³] | 3141.593 | 3141.593 | 0.00000 % | 0.001 % | sim |
| 1.7 | Interferência: cilindro Ø20 tangente por dentro de Ø40 [mm³] | 9424.778 | 9424.778 | 0.00000 % | 0.001 % | sim |
| 1.8 | Interferência: esferas R20 a 10 mm (lente) [mm³] | 33510.32 | 21205.75 | 58.02469 % | 0.001 % | **não** |
| 1.9 | Interferência: esfera repetida, girada 30° [mm³] | 33510.32 | 33510.32 | 0.00000 % | 0.001 % | sim |
| 1.10 | Interferência: toro repetido, girado 37° no eixo [mm³] | 78956.84 | 78956.84 | -0.00000 % | 0.001 % | sim |
| 1.11 | Interferência: cone repetido, girado 45° no eixo [mm³] | 56548.67 | 56548.67 | 0.00000 % | 0.001 % | sim |
| 1.12 | Interferência: eixo Ø10,02 em furo Ø10 [mm³] | 6.289468 | 6.289468 | -0.00000 % | 0.1 % | sim |
| 1.13 | Interferência: asa NACA 0009 repetida no mesmo lugar [mm³] | 30863.58 | 30828.75 | 0.11299 % | 0.1 % | **não** |
| 1.14 | Interferência: asa NACA 0009 repetida a 0,001 mm [mm³] | 30858.55 | 30828.75 | 0.09667 % | 0.1 % | sim |
| 1.15 | Interferência: cubos só encostados | 0 par(es) | 0 par(es) | — | exato | sim |
| 1.16 | Interferência: booleano do par falha (provocado; comum real 1000 mm³) | lista vazia, sem aviso | par marcado como não verificado | — | exato | **não** |
| 1.17 | Interferência: esferas R20 e R15, a segunda em (20; −15; 0) [mm³] | não informado | 2408.554 | — | 0.001 % | **não** |
| 1.18 | Corte: esfera R20 menos outra igual em (−10; 0; 0) [mm³] | 33510.32 | 12304.57 | 172.34043 % | 0.001 % | **não** |
| 2.1 | Ângulo face × aresta paralela a ela | 90 ° | 0 ° | 90.00000 | 0.006 ° | **não** |
| 2.2 | Ângulo face × aresta perpendicular | 0 ° | 90 ° | -90.00000 | 0.006 ° | **não** |
| 2.3 | Ângulo face da base × aresta da rampa de 30° | 60 ° | 30 ° | 30.00000 | 0.006 ° | **não** |
| 2.4 | Ângulo base × rampa de 30° (faces) | 30 ° | 30 ° | 0.00000 | 0.006 ° | sim |
| 2.5 | Ângulo fundo vertical × rampa (faces) | 60 ° | 60 ° | 0.00000 | 0.006 ° | sim |
| 2.6 | Ângulo aresta × aresta, 30° | 30 ° | 30 ° | 0.00000 | 0.006 ° | sim |
| 3.1 | Centro a centro: dois furos da mesma face, entre eixos 30 | 30 mm | 30 mm | 0.00000 | 0.0006 mm | sim |
| 3.2 | Centro a centro: furos cegos de faces opostas (placa de 40), entre eixos 30 | 50 mm | 30 mm | 20.00000 | 0.0006 mm | **não** |
| 3.3 | Centro a centro: dois pinos por Extrusão, esboços em z = 0 e z = 25, entre eixos 30 | 39.051 mm | 30 mm | 9.05100 | 0.0006 mm | **não** |
| 3.4 | Centro a centro: dois diâmetros do mesmo eixo (coaxiais) | 20 mm | 0 mm | 20.00000 | 0.0006 mm | **não** |
| 3.5 | Centro a centro: bordas circulares na mesma face | 30 mm | 30 mm | 0.00000 | 0.0006 mm | sim |
| 3.6 | Centro a centro: bordas circulares em faces opostas (distância no espaço, 30 e 40) | 50 mm | 50 mm | 0.00000 | 0.0006 mm | sim |
| 3.7 | Centro a centro: meia esfera R20 na origem × ponto (100; 0; 0) | 100.499 mm | 100 mm | 0.49900 | 0.0006 mm | **não** |
| 4.1 | Massa da montagem: dois pinos [g] | 25.13274 | 25.13274 | 0.00000 % | 0.001 % | sim |
| 4.2 | Centro de massa X: pino em pé na origem + pino deitado em x = 100 | 60 mm | 60 mm | -0.00000 | 0.0006 mm | sim |
| 4.3 | Centro de massa Z do mesmo conjunto | 10 mm | 10 mm | 0.00000 | 0.0006 mm | sim |
| 4.4 | Volume do componente STL na reconstrução | 60000 mm³ | 60000 mm³ | 0.00000 | 0.01 mm³ | sim |
| 4.5 | Massa da montagem: pino + peça só de malha STL [g] | 12.56637 | 72.56637 | -82.68293 % | 0.001 % | **não** |
| 4.6 | Componentes somados nesse conjunto | 1 | 2 (ou aviso do que ficou fora) | — | exato | **não** |
| 4.7 | Interferência com um componente STL na montagem (os outros dois têm 1000 mm³ em comum) | Peça ainda não calculada no kernel. | 1 par | — | exato | **não** |
| 4.8 | Volume em Propriedades de massa: peça com sólido e corpo STL [mm³] | 12566.37 | 72566.37 | -82.68293 % | 0.001 % | **não** |
| 4.9 | Aeronave convencional de 1000 mm: volume na Montagem × na Peça (partes unidas) [mm³] | 7183097.7 | 6190738.0 | 16.02975 % | 0.1 % | **não** |
| 4.10a | Malha STL 50×40×30 fora da origem, faces para fora: volume [mm³] | 60000 | 60000 | 0.00000 % | 0.001 % | sim |
| 4.10b | área [mm²] | 9400 | 9400 | 0.00000 % | 0.001 % | sim |
| 4.10c | centro X | 125 mm | 125 mm | 0.00000 | 0.0006 mm | sim |
| 4.10d | Lxx [mm⁵] | 12500000.0 | 12500000.0 | 0.00000 % | 0.001 % | sim |
| 4.10e | Lzz [mm⁵] | 20500000.0 | 20500000.0 | 0.00000 % | 0.001 % | sim |
| 4.11a | Malha STL 50×40×30 fora da origem, faces para dentro: volume [mm³] | 60000 | 60000 | 0.00000 % | 0.001 % | sim |
| 4.11b | área [mm²] | 9400 | 9400 | 0.00000 % | 0.001 % | sim |
| 4.11c | centro X | 125 mm | 125 mm | 0.00000 | 0.0006 mm | sim |
| 4.11d | Lxx [mm⁵] | 12500000.0 | 12500000.0 | 0.00000 % | 0.001 % | sim |
| 4.11e | Lzz [mm⁵] | 20500000.0 | 20500000.0 | 0.00000 % | 0.001 % | sim |
| 5.1a | Extrusão NACA 0006, corda 100 × 50: área de superfície [mm²] | 10889.71 | 10889.98 | -0.00246 % | 0.1 % | sim |
| 5.1b | interferência com um bloco que a contém [mm³] | 20567.38 | 20552.5 | 0.07240 % | 0.1 % | sim |
| 5.1c | interferência com um bloco de x 30 a 70, z 10 a 40 [mm³] | 6172.195 | 6172.196 | -0.00001 % | 0.1 % | sim |
| 5.1d | seção: área [mm²] | 410.99 | 411.05 | -0.01459 % | 0.1 % | sim |
| 5.1e | seção: Iu = ∫y² [mm⁴] | 851.2243 | 851.2011 | 0.00273 % | 0.1 % | sim |
| 5.1f | seção: Iv = ∫x² [mm⁴] | 226864.5 | 226917.7 | -0.02343 % | 0.1 % | sim |
| 5.1g | seção: Iuv, em % de Iv [mm⁴] | -1.455192e-11 | -8.389374e-13 | -0.00000 % | 0.1 % | sim |
| 5.1h | seção: Wu [mm³] | 283.7486 | 283.652 | 0.03403 % | 0.5 % | sim |
| 5.1i | seção: Wv [mm³] | 3914.318 | 3915.314 | -0.02543 % | 0.5 % | sim |
| 5.2a | Extrusão NACA 0009, corda 100 × 50: área de superfície [mm²] | 11364.52 | 11364.5 | 0.00017 % | 0.1 % | sim |
| 5.2b | interferência com um bloco que a contém [mm³] | 30863.58 | 30828.75 | 0.11299 % | 0.1 % | **não** |
| 5.2c | interferência com um bloco de x 30 a 70, z 10 a 40 [mm³] | 9258.294 | 9258.294 | -0.00000 % | 0.1 % | sim |
| 5.2d | seção: área [mm²] | 616.582 | 616.575 | 0.00114 % | 0.1 % | sim |
| 5.2e | seção: Iu = ∫y² [mm⁴] | 2872.98 | 2872.804 | 0.00614 % | 0.1 % | sim |
| 5.2f | seção: Iv = ∫x² [mm⁴] | 340382.8 | 340376.6 | 0.00184 % | 0.1 % | sim |
| 5.2g | seção: Iuv, em % de Iv [mm⁴] | -2.910383e-11 | 1.23748e-12 | -0.00000 % | 0.1 % | sim |
| 5.2h | seção: Wu [mm³] | 638.3404 | 638.2171 | 0.01933 % | 0.5 % | sim |
| 5.2i | seção: Wv [mm³] | 5873.097 | 5872.971 | 0.00215 % | 0.5 % | sim |
| 5.3a | Extrusão NACA 2412, corda 100 × 50: área de superfície [mm²] | 11865.37 | 11865.25 | 0.00102 % | 0.1 % | sim |
| 5.3b | interferência com um bloco que a contém [mm³] | 41139.12 | 41141.05 | -0.00469 % | 0.1 % | sim |
| 5.3c | interferência com um bloco de x 30 a 70, z 10 a 40 [mm³] | 12346.15 | 12346.16 | -0.00012 % | 0.1 % | sim |
| 5.3d | seção: área [mm²] | 822.8543 | 822.8209 | 0.00406 % | 0.1 % | sim |
| 5.3e | seção: Iu = ∫y² [mm⁴] | 6995.823 | 6995.298 | 0.00749 % | 0.1 % | sim |
| 5.3f | seção: Iv = ∫x² [mm⁴] | 454649.5 | 454619.9 | 0.00650 % | 0.1 % | sim |
| 5.3g | seção: Iuv, em % de Iv [mm⁴] | 712.8804 | 713.2638 | -0.00008 % | 0.1 % | sim |
| 5.3h | seção: Wu [mm³] | 1103.09 | 1099.342 | 0.34095 % | 0.5 % | sim |
| 5.3i | seção: Wv [mm³] | 7841.892 | 7841.321 | 0.00728 % | 0.5 % | sim |
| 5.4a | Loft NACA 2412, corda 100 → 60 em 80 mm: área [mm²] | 14216.2 | 14216.15 | 0.00032 % | 0.1 % | sim |
| 5.4b | interferência com um bloco que o contém [mm³] | 42974.15 | 43006.11 | -0.07431 % | 0.1 % | sim |
| 5.5a | Revolução da metade do NACA 0009, corda 100: área [mm²] | 1946.48 | 1946.504 | -0.00122 % | 0.1 % | sim |
| 5.5b | interferência com um bloco que a contém [mm³] | 3503.122 | 3503.876 | -0.02152 % | 0.1 % | sim |
| 6.1a | Retângulo 30×50 girado 30°: Iu [mm⁴] | 262500.0 | 262500.0 | 0.00000 % | 0.001 % | sim |
| 6.1b | Iv [mm⁴] | 162500.0 | 162500.0 | -0.00000 % | 0.001 % | sim |
| 6.1c | Iuv [mm⁴] | -86602.54 | -86602.54 | -0.00000 % | 0.001 % | sim |
| 6.1d | I1 [mm⁴] | 312500.0 | 312500.0 | 0.00000 % | 0.001 % | sim |
| 6.1e | I2 [mm⁴] | 112500.0 | 112500.0 | -0.00000 % | 0.001 % | sim |
| 6.1f | ângulo do eixo 1 | 30 ° | 30 ° | 0.00000 | 0.006 ° | sim |
| 6.1g | Wu [mm³] | 9004.95 | 9004.95 | 0.00000 % | 0.5 % | sim |
| 6.2a | Cantoneira 60×40×5: área [mm²] | 475 | 475 | -0.00000 % | 0.001 % | sim |
| 6.2b | centroide X | 9.868421 mm | 9.868421 mm | 0.00000 | 0.0006 mm | sim |
| 6.2c | centroide Y | 19.86842 mm | 19.86842 mm | 0.00000 | 0.0006 mm | sim |
| 6.2d | Iu [mm⁴] | 173950.1 | 173950.1 | -0.00000 % | 0.001 % | sim |
| 6.2e | Iv [mm⁴] | 62700.11 | 62700.11 | 0.00000 % | 0.001 % | sim |
| 6.2f | Iuv [mm⁴] | -60789.47 | -60789.47 | -0.00000 % | 0.001 % | sim |
| 6.2g | I2 (eixo fraco) [mm⁴] | 35926.68 | 35926.68 | -0.00000 % | 0.001 % | sim |
| 6.2h | Wu [mm³] | 4334.495 | 4334.495 | -0.00000 % | 0.5 % | sim |
| 6.3a | Círculo R20: Iu [mm⁴] | 125663.7 | 125663.7 | 0.00000 % | 0.001 % | sim |
| 6.3b | J [mm⁴] | 251327.4 | 251327.4 | 0.00000 % | 0.001 % | sim |
| 6.3c | Wu [mm³] | 6283.185 | 6283.185 | 0.00000 % | 0.5 % | sim |
| 6.4 | Círculo R20 com a emenda girada 11,25°: Wu [mm³] | 6406.28 | 6283.185 | 1.95912 % | 0.5 % | **não** |
| 6.5a | Elipse 40×10 girada 20°: Iu [mm⁴] | 86540.41 | 86540.41 | -0.00000 % | 0.1 % | sim |
| 6.5b | Wu [mm³] | 5214.588 | 5214.161 | 0.00821 % | 0.5 % | sim |
| 7.1a | Cone R30 × 60: volume [mm³] | 56548.67 | 56548.67 | 0.00000 % | 0.001 % | sim |
| 7.1b | área [mm²] | 9149.767 | 9149.767 | 0.00000 % | 0.001 % | sim |
| 7.1c | centro (pior coordenada, X) | 1.286672e-15 mm | 0 mm | 0.00000 | 0.0006 mm | sim |
| 7.1d | tensor de inércia (pior termo, Lxx) [mm⁵] | 15268140.3 | 15268140.3 | 0.00000 % | 0.001 % | sim |
| 7.2a | Tronco de cone R30 → R15 × 40: volume [mm³] | 65973.45 | 65973.45 | 0.00000 % | 0.001 % | sim |
| 7.2b | área [mm²] | 9573.692 | 9573.692 | 0.00000 % | 0.001 % | sim |
| 7.2c | centro (pior coordenada, Z) | 15.71429 mm | 15.71429 mm | 0.00000 | 0.0006 mm | sim |
| 7.2d | tensor de inércia (pior termo, Lxx) [mm⁵] | 17696703.6 | 17696703.6 | 0.00000 % | 0.001 % | sim |
| 7.3a | Esfera R25 em (10; −20; 30): volume [mm³] | 65449.85 | 65449.85 | 0.00000 % | 0.001 % | sim |
| 7.3b | área [mm²] | 7853.982 | 7853.982 | 0.00000 % | 0.001 % | sim |
| 7.3c | centro (pior coordenada, X) | 10 mm | 10 mm | 0.00000 | 0.0006 mm | sim |
| 7.3d | tensor de inércia (pior termo, Lxx) [mm⁵] | 16362461.7 | 16362461.7 | 0.00000 % | 0.001 % | sim |
| 7.4a | Meia esfera R25: volume [mm³] | 32724.92 | 32724.92 | 0.00000 % | 0.001 % | sim |
| 7.4b | área [mm²] | 5890.486 | 5890.486 | -0.00000 % | 0.001 % | sim |
| 7.4c | centro (pior coordenada, Z) | 9.375 mm | 9.375 mm | -0.00000 | 0.0006 mm | sim |
| 7.4d | tensor de inércia (pior termo, Lxx) [mm⁵] | 5305016.9 | 5305016.9 | 0.00000 % | 0.001 % | sim |
| 7.5a | Toro R40, r10: volume [mm³] | 78956.84 | 78956.84 | -0.00000 % | 0.001 % | sim |
| 7.5b | área [mm²] | 15791.37 | 15791.37 | 0.00000 % | 0.001 % | sim |
| 7.5c | centro (pior coordenada, X) | -3.552714e-15 mm | 0 mm | -0.00000 | 0.0006 mm | sim |
| 7.5d | tensor de inércia (pior termo, Lzz) [mm⁵] | 132252699.0 | 132252699.0 | -0.00000 % | 0.001 % | sim |
| 7.6a | Tubo Ø60/Ø40 × 100: volume [mm³] | 157079.6 | 157079.6 | 0.00000 % | 0.001 % | sim |
| 7.6b | área [mm²] | 34557.52 | 34557.52 | 0.00000 % | 0.001 % | sim |
| 7.6c | centro (pior coordenada, X) | -2.223369e-15 mm | 0 mm | -0.00000 | 0.0006 mm | sim |
| 7.6d | tensor de inércia (pior termo, Lxx) [mm⁵] | 181950574.5 | 181950574.5 | 0.00000 % | 0.001 % | sim |
| 7.7a | Cilindro R10 × 80 no eixo (1; 2; 2): volume [mm³] | 25132.74 | 25132.74 | -0.00000 % | 0.001 % | sim |
| 7.7b | área [mm²] | 5654.867 | 5654.867 | 0.00000 % | 0.001 % | sim |
| 7.7c | centro (pior coordenada, Z) | 31.66667 mm | 31.66667 mm | -0.00000 | 0.0006 mm | sim |
| 7.7d | tensor de inércia (pior termo, Lyy) [mm⁵] | 8354309.4 | 8354309.4 | 0.00000 % | 0.001 % | sim |
| 7.7e | menor momento principal [mm⁵] | 1256637.1 | 1256637.1 | 0.00000 % | 0.001 % | sim |
| 7.7f | maior momento principal [mm⁵] | 14032447.2 | 14032447.2 | 0.00000 % | 0.001 % | sim |
| 7.7g | eixo principal 1 × eixo do cilindro | 0 ° | 0 ° | 0.00000 | 0.006 ° | sim |
| 7.8a | Bloco 100×60×20 com furo Ø20 fora do centro: volume [mm³] | 113716.8 | 113716.8 | 0.00000 % | 0.001 % | sim |
| 7.8b | área [mm²] | 19028.32 | 19028.32 | 0.00000 % | 0.001 % | sim |
| 7.8c | centro (pior coordenada, Z) | 10 mm | 10 mm | -0.00000 | 0.0006 mm | sim |
| 7.8d | tensor de inércia (pior termo, Lzz) [mm⁵] | 130878837.3 | 130878837.3 | -0.00000 % | 0.001 % | sim |
| 8.1 | Distância mínima entre faces de duas caixas (3; 4; 0) | 5 mm | 5 mm | 0.00000 | 0.0006 mm | sim |
| 8.2 | Distância normal entre as mesmas faces | 3 mm | 3 mm | 0.00000 | 0.0006 mm | sim |
| 8.3 | Distância mínima esfera R15 (centro a 40) × plano | 25 mm | 25 mm | 0.00000 | 0.0006 mm | sim |
| 8.4 | Distância mínima entre cilindros reversos R5 e R8, eixos a 30 | 17 mm | 17 mm | 0.00000 | 0.0006 mm | sim |
| 8.5 | Distância de ponto a face inclinada (12,5 na normal) | 12.5 mm | 12.5 mm | 0.00000 | 0.0006 mm | sim |
| 8.6 | Faces paralelas a 20 mm num bloco girado em 50 posições: quantas mostram a distância normal | 42 de 50 | 50 de 50 | -8.00000 | 0 de 50 | **não** |

## 8. Booleano com faces curvas (27/12/2026, ramo `claude/correcao-booleano-esferas`)

Passam agora, com as mesmas tolerâncias: **1.8, 1.17 e 1.18**. Continuam reprovados só o 1.13 e o 5.2b (medida de superfície livre). Código:
`src/kernel/booleanas.ts`; teste: `scripts/teste-booleanas.ts` (33 verificações; 18 das 26 primeiras falhavam antes).

**Causas, medidas contra a fórmula da lente e uma integral própria:**

1. **Quase sempre o resultado bruto do kernel está certo e a simplificação o estraga.** Não é só a calota de esfera: acontece com toro,
   cone e cilindros cruzados (volume errado, sólido inválido, volume negativo), e a peça de entrada fica estragada para a operação seguinte.
   Num toro inteiro ela apaga a borda da face: volume certo, malha com 0 triângulos (some da tela e do STL).
2. **Mais raro, a interseção se perde já no bruto:** círculo tangente à emenda, ou laço de interseção inteiro dentro de uma face.
3. Uma operação perdida muda as entradas e estraga as seguintes.

**Correção:** a simplificação é ensaiada numa cópia e só vale se o sólido sair válido, com o mesmo volume e com borda em todas as faces; senão
fica o bruto (mais faces, forma certa). Em par de faces curvas arriscado, o resultado é comparado com as entradas por raios e por volume, sem
booleana; reprovado, tenta de novo com a emenda da esfera noutro lugar e com deslocamentos de até 0,00005 mm. Sem saída, o recurso dá erro.

**Medido:** varredura ao acaso, 10 pares de sólidos, 1.824 operações: nenhum volume errado; 4 recusadas com erro, todas com toro.

| Tempo por operação (ms, no Node) | Antes | Depois |
|---|---|---|
| Bloco − cilindro | 4,4 | 2,4 |
| Placa de 40 furos − furo | 21 | 15 |
| Bloco furado − furo cruzado | 73 | 51 a 62 |
| Esfera − esfera | 30 | 46 a 58 |
| Placa de 40 furos − esfera | 17 | 28 a 33 |
| Placa de 40 furos − furo transversal | 220 | 223 a 277 |

**Conferido no lote (28/12/2026)**, alternando com o `main` (lote: 3 rodadas, `main`: 2; mediana de cada rodada, ms, com pouca carga na máquina).
Esta medida vale mais que a tabela acima no caso "placa − esfera":

| Operação | `main` | Lote |
|---|---|---|
| Bloco − cilindro | 5,2 a 5,8 | 2,9 a 3,6 |
| Placa de 40 furos − furo | 22 a 23 | 15 a 16 |
| Esfera − esfera | 22 | 39 a 49 |
| Placa de 40 furos − esfera | 75 a 97 | 198 a 209 |
| Placa de 40 furos − furo transversal | 382 a 492 | 448 a 468 |
| Peça de exemplo inteira | 31 a 38 | 30 a 31 |
| Aeronave convencional, unir ao exportar | 1579 a 1635 | 1493 a 1700 |

Corte com esfera custa cerca do dobro (é a conferência que evita o volume errado); peça de exemplo e aeronave ficam no mesmo tempo.

O ganho nas comuns vem de não calcular duas vezes: o construtor com dois sólidos já faz a conta, e o `Build()` seguinte a repetia.

**Limites conhecidos:** toro inteiro com cilindro ou esfera, quando o laço fica dentro da face, ainda pode ser recusado (cerca de 2 em cada mil
operações da varredura); mudar 0,01 mm não resolve. Superfície livre (asa, loft) não entra na conferência. A medida de volume comum
(`avaliar.ts`) ainda erra até 0,03 % em esfera recortada, mais em toro recortado: é da medida, não da forma.
