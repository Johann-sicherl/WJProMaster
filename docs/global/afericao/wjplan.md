# Aferição — WJPlan (fórmulas)

Conferente independente (não escreveu o código aferido). Inventário: `inventario-frentes-10-11.md`, "Frente 10 — WJPlan".
Teste: `scripts/afericao-wjplan.ts`. **A seção 1 e a lista de casos (anexo) foram gravadas em commit próprio antes de rodar
qualquer caso no app; esperado e tolerância não mudam depois.** Ressalva: para montar os casos foi lido o código das fórmulas,
então parte das reprovações já era previsível; por isso cada esperado tem origem fora do app.

## 1. Método (fixado antes da comparação)

**Origem do esperado**
- **M** conta à mão · **I** identidade ou ida e volta · **A** algoritmo próprio, escrito no teste sem importar o motor: saldo mês a
  mês (PGTO, VF, VP), bisseção (TIR), calendário dia a dia e Zeller (datas), triângulo de Pascal, inteiros para arredondar.
- **C** convenção de planilha (vazio, texto, critério, erro). A documentação oficial não abriu daqui (rede bloqueada), então só
  entrou convenção **confirmada em outro programa, o LibreOffice Calc 24.2**, com o arquivo em `.xlsx` e idioma pt-BR
  (`--calc` refaz a conferência, sem tocar no app). Onde o Calc não confirmou, o caso foi retirado e está em "não aferidas".
- **D** comportamento que o próprio app declara (sintaxe ou descrição da função, ou o cabeçalho do motor).

**Conferência do esperado no Calc:** 410 de 433 iguais. As 23 diferenças: 20 são unidades que o Calc não tem ou guarda com fator
arredondado (o esperado usa as definições exatas); FIN21, em que o Calc não converge e a conta à mão é direta; EST22, porque o
Calc não tem tipo lógico; TXT42, em que o Calc mostra 28 % e o esperado é a coerência com o ARRED do próprio app.

**Tolerância:** 10⁻⁹ relativa (muito abaixo do centavo e da leitura de engenharia); texto, lógico e erro, exatos. Exceções:
varreduras de PGTO/VF/VP e TIR longa 10⁻⁸; TIR sorteada 10⁻⁷ (0,00001 ponto percentual); mmHg 10⁻⁶ (duas definições em uso);
OPE12 tem de dar zero exato. "Algum erro": o código (#NÚM!, #VALOR!…) varia entre programas e não é julgado. Cada fórmula é
calculada numa célula (A1000), como na tela, e o relógio fica fixo.

## 2. Resultado

**416 de 476 casos aprovados e 60 reprovados**, que vêm de 12 causas (27/12/2026, depois da correção das causas 1 a 5 e 7, seção 3.1; a
primeira rodada deu 396 aprovados e 80 reprovados, de 18 causas). As 140 funções registradas no app têm ao menos um caso (o inventário
contou 125 por outro critério); isso não quer dizer que todo uso delas foi conferido. Os 60 estão em `CONHECIDOS`, no teste:
seguem aparecendo na saída, e o teste falha se surgir um novo.

**Passaram inteiros:** PGTO, VF e VP (900 sorteios contra o saldo mês a mês), VPL (7 casos), ARRED, ARREDONDAR e TRUNCAR (12 mil valores), TETO,
todas as datas de 1900 a 2100, DATAM, FIMMÊS, dias úteis com feriados, horas, variância, desvio e mediana, trigonometria, as 46 unidades
do CONVERTER, PROCX, e SOMASES/CONT.SES sem erro nos dados.

## 3. Reprovações por causa (as 12 que faltam)

As causas 1 a 5 e 7 saíram da tabela (seção 3.1); a numeração segue a da primeira rodada: a tabela começa na 6 e continua na 8.
Os números de linha são os da primeira rodada.

| Peso | Casos | Onde (em `src/`) | Efeito prático | Correção proposta |
|---|---|---|---|---|
| alta | MAT3 MAT4 MAT5 EST4 EST22 EST23 | `formulas/funcoes.ts:27` | Célula apontada sozinha é tratada como valor digitado: `=SOMA(A1;A4)` com texto ou `""` em A4 dá #VALOR!, e texto "30" entra na soma (em `A1:A4` não entra) | marcar no avaliador o argumento que é referência e aplicar a regra do intervalo |
| média | OPE27 OPE28 OPE30 | `formulas/funcoes.ts:376` | SE, SEERRO e funções de um número só olham o 1º item da matriz: `=SOMA(SE(B1:B8>4;B1:B8;0))` dá 0 em vez de 26 | aplicar elemento a elemento, ou recusar com erro |
| média | DAT26 DAT27 DAT29 VAR25 | `formulas/conversao.ts:68`, `formulas/conversao.ts:6` | 31/02/2026 digitado vira 03/03/2026 e 12:75 vira 13:15; `-R$ 10,50` digitado fica como texto | conferir o dia contra o mês e minuto/segundo < 60; aceitar o sinal antes de R$ |
| média | PRO6 PRO9 PRO11 OPE10 PRO23 PRO27 PRO30 PRO31 CRI17 | `formulas/funcoes.ts:142`, `formulas/funcoes.ts:483`, `formulas/funcoes.ts:493`, `formulas/conversao.ts:93` | PROCV por faixa falha com o cabeçalho incluído; procurado com erro devolve a última faixa (0,15); acento é ignorado ("Pé" acha "Pe"); ÍNDICE e ESCOLHER de célula vazia dão erro; ESCOLHER(0;…) devolve 0; SOMASE com só a 1ª célula da soma pega uma linha | propagar erro do procurado; pular tipos diferentes; `sensitivity: "accent"`; separar vazia de inexistente; completar o intervalo de soma |
| média | TXT41 TXT43 TXT44 TXT45 TXT47 TXT48 TXT49 TXT50 TXT52 TXT53 | `formulas/funcoes.ts:164` | TEXTO só acerta os formatos da descrição; nos outros devolve texto **errado sem avisar**: "000" → 7, "mmmm" → 1212, "d/m" → d/m, "R$ #.##0,00" perde o R$ | leitor de formato por partes, ou #VALOR! no que não conhece |
| média | OPE11 OPE12 MAT27 | `formulas/avaliar.ts:135`, `formulas/funcoes.ts:225` | `=0,1+0,2=0,3` dá FALSO (SE de conferência de total falha); `INT(LOG(1000))` = 2 | comparar com 15 dígitos e zerar sobra da subtração; `Math.log10` na base 10 |
| média | MAT43 MAT45 | `formulas/funcoes.ts:268` | COMBIN com n > 170 dá #NÚM! (200;2 = 19.900); não trunca decimais (COMBIN(5,2;2,9) = 30 em vez de 10) | produto passo a passo, truncando antes |
| média | DAT14 DAT15 | `formulas/funcoes.ts:657` | Tipo 11 a 17 e tipo inexistente são calculados como tipo 1, sem aviso | implementar 11–17 e recusar o resto |
| média | PRO34 PRO35 PRO38 | `formulas/funcoes.ts:498`, `formulas/funcoes.ts:506` | LIN() e COL() sem argumento dão #VALOR!, embora a sintaxe mostrada permita; LINS(A:A) devolve só o trecho usado | passar a célula atual no contexto; LINS e COLS pela referência |
| baixa | TXT42 VAR24 | `planilha/formatar.ts:39`, `formulas/funcoes.ts:174` | 0,285 em porcentagem sem casas aparece 28 % e ARRED(0,285;2) dá 0,29. **O Calc também mostra 28 %**: é incoerência interna, não erro contra a referência | arredondar com a rotina do ARRED antes de exibir |
| baixa | OPE18 | `formulas/conversao.ts:24` | Número de 16 dígitos ou mais perde dígitos (sobram 10) ao virar texto | 15 dígitos significativos |
| baixa | MAT9 MAT36 EST18 EST19 EST25 CRI9 CRI35 LOG28 INF16 INF17 TXT24 TXT25 TXT28 TXT29 TXT31 | `formulas/funcoes.ts:194` e as funções de cada caso | Bordas: PRODUTO sem números dá 1; MDC aceita negativo; DESVPAD de um valor dá #NÚM! em vez de #DIV/0!; CONT.VALORES não conta `""`; critério `>12` conta o texto "20"; PARÂMETRO, ÉPAR e ÉÍMPAR engolem erro; SUBSTITUIR ocorrência 0 e MUDAR início 0 devolvem texto embaralhado | validar a entrada em cada função |

Os números de linha apontam o começo da função. As causas foram lidas no código; só a da TIR e os limites de linhas foram medidos
à parte, em Node (no navegador o limite da pilha pode ser outro). As correções são proposta, não testadas.

### 3.1 Corrigidas (27/12/2026)

| Causa | Casos | O que mudou |
|---|---|---|
| 1 | MAT12 | `formulas/avaliar.ts`, `mapear2`: só posição **inexistente** dá #N/D; célula vazia segue como vazia (0 na conta, "" no texto) |
| 2 | CRI19 CRI22 CRI28 CRI30 | `formulas/funcoes.ts`, `numerosOnde`: SOMASE, SOMASES, MÉDIASE e MÉDIASES devolvem o erro da posição que passa no critério; erro fora do critério não atrapalha |
| 3 | CRI12 CRI14 | `formulas/funcoes.ts`, `criterio`: data ou hora escrita no critério vira número de série |
| 4 | ARR31 ARR32 VAR4 VAR5 | `formulas/funcoes.ts`, `quociente`: 15 dígitos antes de arredondar, no ARREDMULTB, ARREDMULTB.BAIXO e também no TETO (`TETO(-5,1;0,01)` dava −5,09) |
| 5 | FIN21 VAR7 VAR8 | `formulas/funcoes.ts`, `tirCercada`: se Newton falha ou sai de taxa > −100 %, a raiz é cercada e fechada por bisseção |
| 7 | MAT34 MAT35 TXT13 VAR21 VAR22 VAR23 | `formulas/pasta.ts`: exceção vira erro só da célula; coluna encadeada longa **calcula** (ao passar de 256 células de fundo, refaz o caminho da mais funda para a pedida). MDC e MMC de intervalo vazio dão 0, CARACT inválido dá #VALOR!, MÍNIMO e MÁXIMO por laço |

**TIR com mais de uma raiz:** sai a que Newton alcança a partir da estimativa (10 % se omitida); se ele falha, a mais próxima da estimativa,
medida em ln(1 + taxa), porque a estimativa é o meio de o usuário escolher. Limite: duas raízes muito juntas podem escapar da busca (#NÚM!).

**Medido em Node (causas 4, 5 e 7):** motor novo igual ao antigo em 265.600 células sorteadas (68 % circulares), só com a causa 7. Em 6.000 fluxos
sorteados, das 4.943 TIR que já saíam 2 mudaram (fluxos de várias trocas de sinal em que Newton passava por baixo de −100 % e voltava), 477
passaram a sair, e toda taxa devolvida zera o fluxo. Recálculo de 60 mil fórmulas: 379 ms antes, 364 e 408 ms depois (oscilação da
medida); encadeada de 1.400 linhas, 1,5 → 3,5 ms; de 20 mil, exceção → 82 ms; de 100 mil, 0,5 s.

Esperados e tolerâncias não mudaram, e nenhum caso que passava reprovou. Escolhas da causa 3, sem caso na aferição (cobertas em
`scripts/teste-formulas.ts`): com data no critério, `>`, `>=`, `<` e `<=` só olham números; `=` e `<>` também reconhecem a data guardada
como texto, que já era achada antes. Data impossível no critério (31/02/2026) vira 03/03/2026, igual à digitada na célula: é a causa 9.

**Conferido no navegador** (build, tablet 1280×800, toque duplo na célula e fórmula digitada): dez fórmulas das três causas com o
valor da conta à mão, e o recálculo ao trocar o `=1/0` por 40. Sem erro de página.

### 3.2 Causa 7 na tela (antes e depois da correção)

Chromium, tablet simulado 1280×800 com toque, perfil tablet. **Antes** (build de 27/12/2026), uma célula com exceção apagava o
resto da planilha (células seguintes, cabeçalhos e marca da seleção), e recarregar não resolvia. **Depois** (build de 28/12/2026,
com a correção da seção 3.1), conferido pelas capturas, sem erro de página:

| Situação | Antes | Depois (visto) |
|---|---|---|
| `=MDC(Y1:Y3)` e `=MMC(Y1:Y3)` com o intervalo vazio | grade apagada a partir da célula | 0; a grade continua desenhada, também depois de recarregar |
| `=CARACT(2000000)` | grade apagada a partir da célula | #VALOR!; `=CARACT(-1)` também |
| Coluna encadeada, indo direto à última linha pela caixa de nome | 2.000, 5.000 e 20.000 linhas apagavam a grade | 500, 1.000, 2.000, 5.000 e 20.000 mostram o número da linha |
| MÍNIMO e MÁXIMO de lista longa | 135 mil e 160 mil linhas apagavam a grade | 100 mil, 135 mil e 160 mil: 1 e o total de linhas |

As quatro primeiras fórmulas foram digitadas na célula (toque duplo). As colunas e listas longas entraram pelo salvamento automático
do navegador, como um documento reaberto.

## 4. Não aferido

- **Por falta de referência independente** (o Calc não confirma ou diverge, e a documentação não abriu): ARREDMULTB com sinais trocados,
  ATAN2(0;0), CONT.SE por número contra texto numérico e curinga sobre número, forma "1E+20", raiz cúbica de negativo por potência,
  CARACT(0) e a faixa 128–159, ÉPAR de vazia, valor do MMC de intervalo vazio, qual código de erro (18 casos só exigem "algum erro").
- **Lógico dentro de intervalo** (14 casos D, com PROCX e LIN): conferido só contra o que o app declara.
- **PROCX:** o 6º argumento (ordem de busca) é aceito e ignorado, e curinga vale até no modo exato; visto no código, sem caso.
- **Tela:** no navegador só foi visto o que está em 3.1 e 3.2. Média, contagem e soma da barra de status (`src/planilha/main.ts`), AutoSoma,
  ordenar e remover duplicatas ficaram fora. A exibição foi testada só pela função, com 14 valores.
- Ajuste de referências ao copiar ou inserir linhas, CSV, datas antes de 01/03/1900 e anos abaixo de 1900.

## Anexo — lista de casos

| Caso | Fórmula ou varredura | Esperado | Origem | Nota |
|---|---|---|---|---|
| FIN1 | `=PGTO(0,01;12;10000)` | -888,487886783 | A | saldo mês a mês chega a zero |
| FIN2 | `=PGTO(0,01;12;10000;0;1)` | -879,690977013 | A | pagamento no começo |
| FIN3 | `=PGTO(0,015;48;80000;-20000)` | -2062,49997649 | A | com valor residual |
| FIN4 | `=PGTO(0;10;1000)` | -100 | M | taxa zero |
| FIN5 | `=PGTO(0,01;0;1000)` | #NÚM! | C | zero períodos |
| FIN6 | `=VF(0,005;24;-200;-1000)` | 6213,55082442 | A |  |
| FIN7 | `=VF(0,005;24;-200;-1000;1)` | 6238,98277966 | A |  |
| FIN8 | `=VF(0,1;2;0;-100)` | 121 | M |  |
| FIN9 | `=VF(0;5;-10;-100)` | 150 | M |  |
| FIN10 | `=VP(0,01;36;-500)` | 15053,7525186 | A |  |
| FIN11 | `=VP(0,01;36;-500;-3000;1)` | 17301,0648926 | A |  |
| FIN12 | `=VP(0,1;1;0;-110)` | 100 | M |  |
| FIN13 | `=VP(0;4;-25)` | 100 | M |  |
| FIN14 | `=PGTO(0,02;30;VP(0,02;30;-750))` | -750 | I | ida e volta |
| FIN15 | `=VPL(0,1;110;121)` | 200 | M | 110/1,1 + 121/1,21 |
| FIN16 | `=VPL(0,08;D!C2:C5)+D!C1` | 164,635396968 | A |  |
| FIN17 | `=VPL(0;D!C1:C5)` | 400 | M |  |
| FIN18 | `=VPL(0,1;D!A1:A8)` | 21,8632607062 | D | só números; no Calc o lógico conta como 1 |
| FIN19 | `=VPL(-1;100)` | algum erro | C | divide por zero |
| FIN20 | `=TIR(D!C1:C5)` | 0,153221378772 | A |  |
| FIN21 | `=TIR(D!C1:C2)` | -0,7 | M | −1000 e +300: 300/1000 − 1 |
| FIN22 | `=TIR(D!F2:F6)` | algum erro | C | só entradas: não existe taxa |
| FIN23 | `=VPL(TIR(D!C1:C5);D!C2:C5)` | 1000 | I | TIR zera o VPL |
| FIN24 | `=PGTO("abc";12;1000)` | #VALOR! | C |  |
| FIN25 | `=PGTO(D!K2;12;1000)` | #DIV/0! | C | erro se propaga |
| ARR1 | `=ARRED(2,5;0)` | 3 | M |  |
| ARR2 | `=ARRED(-2,5;0)` | -3 | M |  |
| ARR3 | `=ARRED(1,005;2)` | 1,01 | M |  |
| ARR4 | `=ARRED(1234,5678;2)` | 1234,57 | M |  |
| ARR5 | `=ARRED(1250;-2)` | 1300 | M |  |
| ARR6 | `=ARRED(0,5;0)` | 1 | M |  |
| ARR7 | `=ARRED(0,49999;0)` | 0 | M |  |
| ARR8 | `=ARREDONDAR.PARA.CIMA(3,2;0)` | 4 | M |  |
| ARR9 | `=ARREDONDAR.PARA.CIMA(-3,2;0)` | -4 | M |  |
| ARR10 | `=ARREDONDAR.PARA.CIMA(2,1;1)` | 2,1 | M |  |
| ARR11 | `=ARREDONDAR.PARA.BAIXO(3,99;0)` | 3 | M |  |
| ARR12 | `=ARREDONDAR.PARA.BAIXO(-3,99;0)` | -3 | M |  |
| ARR13 | `=ARREDONDAR.PARA.BAIXO(1299;-2)` | 1200 | M |  |
| ARR14 | `=TRUNCAR(8,9)` | 8 | M |  |
| ARR15 | `=TRUNCAR(-8,9)` | -8 | M |  |
| ARR16 | `=TRUNCAR(3,14159;3)` | 3,141 | M |  |
| ARR17 | `=INT(8,9)` | 8 | M |  |
| ARR18 | `=INT(-8,9)` | -9 | M |  |
| ARR19 | `=INT(-0,2)` | -1 | M |  |
| ARR20 | `=RESTO(7;3)` | 1 | M |  |
| ARR21 | `=RESTO(-7;3)` | 2 | M |  |
| ARR22 | `=RESTO(7;-3)` | -2 | M |  |
| ARR23 | `=RESTO(-7;-3)` | -1 | M |  |
| ARR24 | `=RESTO(5,5;2)` | 1,5 | M |  |
| ARR25 | `=TETO(10,1;5)` | 15 | M |  |
| ARR26 | `=TETO(1,1;0,1)` | 1,1 | M |  |
| ARR27 | `=TETO(2,3;0,1)` | 2,3 | M |  |
| ARR28 | `=TETO(15;5)` | 15 | M |  |
| ARR29 | `=TETO(-2,5;1)` | -2 | M |  |
| ARR30 | `=ARREDMULTB.BAIXO(14,9;5)` | 10 | M |  |
| ARR31 | `=ARREDMULTB.BAIXO(0,6;0,1)` | 0,6 | M |  |
| ARR32 | `=ARREDMULTB.BAIXO(0,3;0,1)` | 0,3 | M |  |
| ARR33 | `=ARREDMULTB(10;3)` | 9 | M |  |
| ARR34 | `=ARREDMULTB(7,5;5)` | 10 | M |  |
| ARR35 | `=ARREDMULTB(1,3;0,2)` | 1,4 | M |  |
| ARR36 | `=ARREDMULTB(-10;-3)` | -9 | M |  |
| ARR37 | `=ARREDMULTB(0;3)` | 0 | M |  |
| ARR40 | `=RESTO(7;0)` | #DIV/0! | M |  |
| ARR42 | `=TETO(5;0)` | 0 | C |  |
| ARR43 | `=ARRED("abc";2)` | #VALOR! | C |  |
| ARR44 | `=ARRED(D!A3;2)` | 0 | C | célula vazia vale 0 |
| ARR45 | `=ARRED(2,99;1,9)` | 3 | C | dígitos truncados para 1 |
| MAT1 | `=SOMA(D!B1:B8)` | 40 | M |  |
| MAT2 | `=SOMA(D!A1:A8)` | 25 | D | só números; no Calc o lógico conta como 1 |
| MAT3 | `=SOMA(D!A1;D!A4;D!A2)` | 30 | C | célula com texto apontada sozinha também fica fora |
| MAT4 | `=SOMA(D!A1;D!A6)` | 10 | C | célula com o texto "30" fica fora |
| MAT5 | `=SOMA(D!A1;D!A7)` | 10 | C | célula com fórmula que dá "" |
| MAT6 | `=SOMA(1;"2";VERDADEIRO)` | 4 | D | valores escritos na fórmula são convertidos |
| MAT7 | `=SOMA(D!K1:K3)` | #DIV/0! | C | erro se propaga |
| MAT8 | `=PRODUTO(D!A1:A2;0,5)` | 100 | M |  |
| MAT9 | `=PRODUTO(D!A3:A4)` | 0 | C | nenhum número no intervalo |
| MAT10 | `=SOMAQUAD(3;4)` | 25 | M |  |
| MAT11 | `=SOMARPRODUTO(D!F2:F6;D!G2:G6)` | 675,5 | M |  |
| MAT12 | `=SOMARPRODUTO((D!H2:H6="a")*D!F2:F6)` | 140 | M |  |
| MAT13 | `=SOMARPRODUTO(D!F2:F6;D!G2:G5)` | #VALOR! | C | tamanhos diferentes |
| MAT14 | `=SOMARPRODUTO(D!A1:A2;D!A4:A5)` | 0 | D | só números; no Calc o lógico conta como 1 |
| MAT15 | `=ABS(-3,5)` | 3,5 | M |  |
| MAT16 | `=SINAL(-3)+SINAL(0)+SINAL(9)*10` | 9 | M |  |
| MAT17 | `=RAIZ(2)^2` | 2 | I |  |
| MAT18 | `=RAIZ(-1)` | algum erro | C |  |
| MAT19 | `=POTÊNCIA(2;10)` | 1024 | M |  |
| MAT20 | `=POTÊNCIA(4;-0,5)` | 0,5 | M |  |
| MAT21 | `=EXP(1)` | 2,71828182846 | A | série de Taylor |
| MAT22 | `=LN(EXP(3,7))` | 3,7 | I |  |
| MAT23 | `=LN(0)` | algum erro | C |  |
| MAT24 | `=EXP(1000)` | #NÚM! | C |  |
| MAT25 | `=LOG10(1000)` | 3 | M |  |
| MAT26 | `=LOG(8;2)` | 3 | M |  |
| MAT27 | `=INT(LOG(1000))` | 3 | M | número de casas de 1000 |
| MAT28 | `=LOG(100)` | 2 | D | base 10 se omitida |
| MAT29 | `=LOG(-1)` | algum erro | C |  |
| MAT30 | `=MDC(48;36;60)` | 12 | M |  |
| MAT31 | `=MMC(4;6;10)` | 60 | M |  |
| MAT32 | `=MDC(7;0)` | 7 | M |  |
| MAT33 | `=MMC(5;0)` | 0 | C |  |
| MAT34 | `=MDC(D!Y1:Y3)` | 0 | C | intervalo vazio |
| MAT35 | `=ÉERROS(MMC(D!Y1:Y3))` | FALSO | C | intervalo vazio dá um número (qual, varia) |
| MAT36 | `=MDC(-4;6)` | algum erro | C | negativo |
| MAT37 | `=FATORIAL(10)` | 3628800 | M |  |
| MAT38 | `=FATORIAL(0)` | 1 | M |  |
| MAT39 | `=FATORIAL(-1)` | algum erro | C |  |
| MAT40 | `=FATORIAL(4,9)` | 24 | C | trunca |
| MAT41 | `=FATORIAL(171)` | algum erro | C | passa do maior número |
| MAT42 | `=COMBIN(6;2)` | 15 | M |  |
| MAT43 | `=COMBIN(200;2)` | 19900 | M | 200·199/2 |
| MAT44 | `=COMBIN(2;3)` | algum erro | C |  |
| MAT45 | `=COMBIN(5,2;2,9)` | 10 | C | trunca os dois |
| MAT46 | `=PI()` | 3,14159265359 | A | fórmula de Machin |
| MAT47 | `=SEN(PI()/6)` | 0,5 | M |  |
| MAT48 | `=COS(PI()/3)` | 0,5 | M |  |
| MAT49 | `=TAN(PI()/4)` | 1 | M |  |
| MAT50 | `=GRAUS(ASEN(0,5))` | 30 | M |  |
| MAT51 | `=GRAUS(ACOS(0,5))` | 60 | M |  |
| MAT52 | `=GRAUS(ATAN(1))` | 45 | M |  |
| MAT53 | `=RADIANOS(180)/PI()` | 1 | M |  |
| MAT54 | `=GRAUS(ATAN2(-1;1))` | 135 | M | x = −1, y = 1 |
| MAT56 | `=ASEN(2)` | #NÚM! | C |  |
| MAT57 | `=SENH(LN(2))` | 0,75 | M | (2 − ½)/2 |
| MAT58 | `=COSH(LN(2))` | 1,25 | M |  |
| MAT59 | `=TANH(LN(2))` | 0,6 | M |  |
| EST1 | `=MÉDIA(D!B1:B8)` | 5 | M |  |
| EST2 | `=MÉDIA(D!A1:A8)` | 8,33333333333 | D | só números; no Calc o lógico conta como 1 |
| EST3 | `=MÉDIA(D!Y1:Y3)` | #DIV/0! | C |  |
| EST4 | `=MÉDIA(D!A1;D!A4)` | 10 | C | célula de texto fica fora |
| EST5 | `=MED(D!B1:B8)` | 4,5 | M |  |
| EST6 | `=MED(3;1;2)` | 2 | M |  |
| EST7 | `=MED(D!Y1:Y3)` | algum erro | C |  |
| EST8 | `=MODO(D!B1:B8)` | 4 | M |  |
| EST9 | `=MODO(1;2;3)` | algum erro | C |  |
| EST10 | `=MÍNIMO(D!A1:A8)` | -5 | M |  |
| EST11 | `=MÁXIMO(D!A1:A8)` | 20 | M |  |
| EST12 | `=MÁXIMO(D!Y1:Y3)` | 0 | C |  |
| EST13 | `=MÍNIMO(D!Y1:Y3)` | 0 | C |  |
| EST14 | `=VAR(D!B1:B8)` | 4,57142857143 | M |  |
| EST15 | `=VARP(D!B1:B8)` | 4 | M |  |
| EST16 | `=DESVPAD(D!B1:B8)` | 2,1380899353 | M |  |
| EST17 | `=DESVPADP(D!B1:B8)` | 2 | M |  |
| EST18 | `=DESVPAD(5)` | #DIV/0! | C | amostra de um só |
| EST19 | `=VAR(5)` | #DIV/0! | C |  |
| EST20 | `=VARP(5)` | 0 | M |  |
| EST21 | `=CONT.NÚM(D!A1:A8)` | 3 | D | só números; no Calc o lógico conta como 1 |
| EST22 | `=CONT.NÚM(D!A5)` | 0 | I | igual a CONT.NÚM(A5:A5): VERDADEIRO não é número |
| EST23 | `=CONT.NÚM(D!A6)` | 0 | C | célula com o texto "30" |
| EST24 | `=CONT.NÚM(1;"2";"x")` | 2 | C |  |
| EST25 | `=CONT.VALORES(D!A1:A8)` | 7 | C | a fórmula que dá "" conta; só a vazia não |
| EST26 | `=CONTAR.VAZIO(D!A1:A8)` | 2 | C | vazia e "" |
| EST27 | `=CONT.VALORES(D!Y1:Y3)` | 0 | M |  |
| EST28 | `=MAIOR(D!B1:B8;2)` | 7 | M |  |
| EST29 | `=MENOR(D!B1:B8;2)` | 4 | M |  |
| EST30 | `=MAIOR(D!B1:B8;9)` | algum erro | C |  |
| EST31 | `=MENOR(D!B1:B8;0)` | algum erro | C |  |
| EST32 | `=ORDEM(7;D!B1:B8)` | 2 | M |  |
| EST33 | `=ORDEM(4;D!B1:B8;1)` | 2 | M | empate: menor posição |
| EST34 | `=ORDEM(6;D!B1:B8)` | #N/D | C |  |
| CRI1 | `=CONT.SE(D!F2:F6;">=40")` | 3 | M |  |
| CRI2 | `=CONT.SE(D!F2:F6;100)` | 2 | M |  |
| CRI3 | `=CONT.SE(D!E2:E6;"parafuso*")` | 2 | M | curinga, sem diferenciar maiúscula |
| CRI4 | `=CONT.SE(D!E2:E6;"*M?")` | 4 | M |  |
| CRI5 | `=CONT.SE(D!H2:H6;"<>a")` | 3 | C | vazia também é diferente |
| CRI6 | `=CONT.SE(D!H2:H6;"<>")` | 4 | C | não vazias |
| CRI7 | `=CONT.SE(D!H2:H6;"")` | 1 | C | vazias |
| CRI8 | `=CONT.SE(D!F2:F6;">"&D!F6)` | 3 | M |  |
| CRI9 | `=CONT.SE(D!W1:W5;">12")` | 1 | C | o texto "20" não é número |
| CRI12 | `=CONT.SE(D!M1:M4;">=01/02/2026")` | 2 | C | data escrita no critério |
| CRI13 | `=CONT.SE(D!M1:M4;">="&DATA(2026;2;1))` | 2 | M |  |
| CRI14 | `=CONT.SE(D!M1:M4;"31/01/2026")` | 1 | C |  |
| CRI15 | `=SOMASE(D!E2:E6;"Parafuso*";D!F2:F6)` | 140 | M |  |
| CRI16 | `=SOMASE(D!F2:F6;">10")` | 240 | M |  |
| CRI17 | `=SOMASE(D!H2:H6;"a";D!F2)` | 140 | C | só a 1ª célula da soma: o intervalo se completa |
| CRI18 | `=SOMASE(D!E2:E6;"nada";D!F2:F6)` | 0 | M |  |
| CRI19 | `=SOMASE(D!L1:L3;"x";D!K1:K3)` | #DIV/0! | C | erro dentro do que é somado |
| CRI20 | `=SOMASE(D!L1:L3;"y";D!K1:K3)` | 3 | C | erro fora do que é somado |
| CRI21 | `=SOMASES(D!F2:F6;D!H2:H6;"a";D!G2:G6;">0,5")` | 40 | M |  |
| CRI22 | `=SOMASES(D!K1:K3;D!L1:L3;"x")` | #DIV/0! | C |  |
| CRI23 | `=SOMASES(D!F2:F6;D!H2:H5;"a")` | #VALOR! | C | tamanhos diferentes |
| CRI24 | `=CONT.SES(D!H2:H6;"a";D!F2:F6;">50")` | 1 | M |  |
| CRI25 | `=CONT.SES(D!F2:F6;">=4";D!F2:F6;"<=40")` | 2 | M |  |
| CRI26 | `=MÉDIASE(D!H2:H6;"a";D!F2:F6)` | 70 | M |  |
| CRI27 | `=MÉDIASE(D!H2:H6;"z";D!F2:F6)` | #DIV/0! | C |  |
| CRI28 | `=MÉDIASE(D!L1:L3;"x";D!K1:K3)` | #DIV/0! | C | erro no que entra na média |
| CRI29 | `=MÉDIASES(D!G2:G6;D!F2:F6;"100")` | 0,235 | M |  |
| CRI30 | `=MÉDIASES(D!K1:K3;D!L1:L3;"x")` | #DIV/0! | C |  |
| CRI31 | `=CONT.SE(D!V1:V2;"Pe")` | 1 | C | acento diferencia |
| CRI32 | `=CONT.SE(D!A1:A8;VERDADEIRO)` | 1 | C |  |
| CRI33 | `=CONT.SE(D!K1:K3;">0")` | 2 | C | erro não atende |
| CRI34 | `=CONT.SE(D!E2:E6;"~*")` | 0 | C | ~ tira o curinga |
| CRI35 | `=CONT.SE(D!I2:I5;D!Y1)` | 1 | C | critério em célula vazia vale 0 |
| DAT1 | `=DATA(2026;12;27)` | 46383 | A |  |
| DAT2 | `=DATA(2026;14;1)` | 46419 | C | mês 14 |
| DAT3 | `=DATA(2026;3;0)` | 46081 | C | dia 0 = último do mês anterior |
| DAT4 | `=DATA(2024;2;29)-DATA(2024;2;28)` | 1 | M |  |
| DAT5 | `=DIA(D!M3)*10000+MÊS(D!M3)*100+ANO(D!M3)-2000` | 280226 | A |  |
| DAT6 | `=DIAS(DATA(2027;1;1);DATA(2026;1;1))` | 365 | M |  |
| DAT7 | `=DATAM(DATA(2026;1;31);1)` | 46081 | M |  |
| DAT8 | `=DATAM(DATA(2024;2;29);-12)` | 44985 | M |  |
| DAT9 | `=FIMMÊS(DATA(2024;1;15);1)` | 45351 | M |  |
| DAT10 | `=FIMMÊS(DATA(2026;12;27);0)` | 46387 | M |  |
| DAT11 | `=DIA.DA.SEMANA(DATA(2026;12;27))` | 1 | A | Zeller |
| DAT12 | `=DIA.DA.SEMANA(DATA(2026;12;28);2)` | 1 | A | segunda = 1 |
| DAT13 | `=DIA.DA.SEMANA(DATA(2026;12;27);3)` | 6 | C | tipo 3: segunda = 0 |
| DAT14 | `=DIA.DA.SEMANA(DATA(2026;12;28);11)` | 1 | C | tipo 11: segunda = 1 |
| DAT15 | `=DIA.DA.SEMANA(DATA(2026;12;28);99)` | algum erro | C | tipo que não existe |
| DAT16 | `=DIATRABALHOTOTAL(DATA(2026;12;21);DATA(2027;1;3))` | 10 | M | seg 21/12 a dom 03/01 |
| DAT17 | `=DIATRABALHOTOTAL(DATA(2026;12;21);DATA(2027;1;3);DATA(2026;12;25))` | 9 | M | Natal na sexta |
| DAT18 | `=DIATRABALHOTOTAL(DATA(2027;1;3);DATA(2026;12;21))` | -10 | C | datas trocadas |
| DAT19 | `=DIATRABALHO(DATA(2026;12;24);1;DATA(2026;12;25))` | 46384 | M | quinta + 1, com feriado na sexta |
| DAT20 | `=DIATRABALHO(DATA(2026;12;28);-1)` | 46381 | M |  |
| DAT21 | `=DIATRABALHO(DATA(2026;12;27);0)` | 46383 | C |  |
| DAT22 | `=TEMPO(14;30;0)` | 0,604166666667 | M |  |
| DAT23 | `=TEMPO(27;0;0)` | 0,125 | C | passa de um dia |
| DAT24 | `=HORA(TEMPO(23;59;58))*10000+MINUTO(TEMPO(23;59;58))*100+SEGUNDO(TEMPO(23;59;58))` | 235958 | I |  |
| DAT25 | `=VALOR("15/01/2026")` | 46037 | C |  |
| DAT26 | `=VALOR("31/02/2026")` | #VALOR! | C | data que não existe |
| DAT27 | `=DIA("31/04/2026")` | #VALOR! | C | data que não existe |
| DAT28 | `=DIAS("10/03/2026";"10/02/2026")` | 28 | M |  |
| DAT29 | `=VALOR("12:75")` | #VALOR! | C | 75 minutos |
| PRO1 | `=PROCV("Chapa 2 mm";D!E2:G6;3;FALSO)` | 185,5 | M |  |
| PRO2 | `=PROCV("não tem";D!E2:G6;3;FALSO)` | #N/D | C |  |
| PRO3 | `=PROCV(7000;D!I2:J5;2)` | 0,1 | M | faixa |
| PRO4 | `=PROCV(-1;D!I2:J5;2)` | #N/D | C | abaixo da 1ª faixa |
| PRO5 | `=PROCV(10000;D!I2:J5;2;VERDADEIRO)` | 0,15 | M |  |
| PRO6 | `=PROCV(7000;D!I1:J5;2)` | 0,1 | C | faixa com o cabeçalho incluído |
| PRO7 | `=PROCV(7000;D!I2:J5;5)` | algum erro | C |  |
| PRO8 | `=PROCV("parafuso*";D!E2:G6;2;0)` | 100 | C | curinga |
| PRO9 | `=PROCV(D!K2;D!I2:J5;2)` | #DIV/0! | C | procurado é erro |
| PRO10 | `=PROCV("Chapa 2 mm";D!E2:H6;4;0)` | 0 | C | resultado é célula vazia |
| PRO11 | `=PROCV("Pé";D!V1:V2;1;0)` | “Pé” | C | acento diferencia |
| PRO12 | `=PROCH(2;D!R1:T2;2;FALSO)` | “dois” | M |  |
| PRO13 | `=PROCH(2,9;D!R1:T2;2)` | “dois” | M |  |
| PRO14 | `=PROCH(9;D!R1:T2;2;0)` | #N/D | C |  |
| PRO15 | `=PROCH(1;D!R1:T2;3;0)` | algum erro | C |  |
| PRO16 | `=CORRESP(4;D!B1:B8;0)` | 2 | M |  |
| PRO17 | `=CORRESP(6;D!B1:B8)` | 6 | M |  |
| PRO18 | `=CORRESP(25;D!P1:P4;-1)` | 2 | M | decrescente: menor ≥ 25 |
| PRO19 | `=CORRESP(1;D!B1:B8;1)` | #N/D | C |  |
| PRO20 | `=ÍNDICE(D!E2:G6;3;2)` | 3 | M |  |
| PRO21 | `=ÍNDICE(D!B1:B8;7)` | 7 | M |  |
| PRO22 | `=ÍNDICE(D!E2:G6;9;1)` | #REF! | C |  |
| PRO23 | `=ÍNDICE(D!E2:H6;3;4)` | 0 | C | célula vazia dentro da matriz |
| PRO24 | `=SOMA(ÍNDICE(D!F2:G6;0;1))` | 247 | C | linha 0 = coluna inteira |
| PRO25 | `=ÍNDICE(D!G2:G6;CORRESP("Porca M6";D!E2:E6;0))` | 0,12 | M |  |
| PRO26 | `=ÍNDICE(D!R2:T2;3)` | “três” | C | uma linha só: o índice é a coluna |
| PRO27 | `=ÍNDICE(D!F2:G6;9;0)` | #REF! | C |  |
| PRO28 | `=ESCOLHER(2;"a";"b";"c")` | “b” | M |  |
| PRO29 | `=ESCOLHER(4;"a";"b";"c")` | #VALOR! | C |  |
| PRO30 | `=ESCOLHER(0;"a";"b")` | #VALOR! | C |  |
| PRO31 | `=ESCOLHER(1;D!A3)` | 0 | C | opção é célula vazia |
| PRO32 | `=LIN(D!C7)` | 7 | M |  |
| PRO33 | `=COL(D!C7)` | 3 | M |  |
| PRO34 | `=LIN()` | 1000 | D | sintaxe do app: LIN([ref]); fórmula na linha 1000 |
| PRO35 | `=COL()` | 1 | D | sintaxe do app: COL([ref]); fórmula na coluna A |
| PRO36 | `=LINS(D!A1:C5)` | 5 | M |  |
| PRO37 | `=COLS(D!A1:C5)` | 3 | M |  |
| PRO38 | `=LINS(D!A:A)` | 1048576 | C | coluna inteira |
| PRO39 | `=ÍNDICE(TRANSPOR(D!E2:G6);2;3)` | 3 | M |  |
| PRO40 | `=PROCX("Porca M6";D!E2:E6;D!G2:G6)` | 0,12 | M |  |
| PRO41 | `=PROCX("nada";D!E2:E6;D!G2:G6;"sem")` | “sem” | D |  |
| PRO42 | `=PROCX("nada";D!E2:E6;D!G2:G6)` | #N/D | D |  |
| PRO43 | `=PROCX(7000;D!I2:I5;D!J2:J5;;-1)` | 0,1 | M | exata ou próximo menor |
| PRO44 | `=PROCX(7000;D!I2:I5;D!J2:J5;;1)` | 0,15 | M | exata ou próximo maior |
| PRO45 | `=PROCX(3;D!R1:T1;D!R2:T2)` | “três” | M | horizontal |
| LOG1 | `=SE(2>1;"s";"n")` | “s” | M |  |
| LOG2 | `=SE(D!A3;"s";"n")` | “n” | C | vazia = FALSO |
| LOG3 | `=SE(FALSO;1)` | FALSO | C |  |
| LOG4 | `=SE(VERDADEIRO;1;1/0)` | 1 | C | o outro lado não conta |
| LOG5 | `=SE("abc";1;2)` | #VALOR! | C |  |
| LOG6 | `=SE(D!K2>0;1;2)` | #DIV/0! | C |  |
| LOG7 | `=SE(D!A3=0;"zero";"n")` | “zero” | C |  |
| LOG8 | `=SE(D!A3="";"vazia";"n")` | “vazia” | C |  |
| LOG9 | `=SES(1>2;10;3>2;20)` | 20 | M |  |
| LOG10 | `=SES(1>2;10)` | #N/D | C |  |
| LOG11 | `=SEERRO(1/0;-1)` | -1 | M |  |
| LOG12 | `=SEERRO(5;-1)` | 5 | M |  |
| LOG13 | `=SENÃODISP(NÃO.DISP();7)` | 7 | M |  |
| LOG14 | `=SENÃODISP(1/0;7)` | #DIV/0! | C |  |
| LOG15 | `=E(VERDADEIRO;1;2>1)` | VERDADEIRO | M |  |
| LOG16 | `=E(VERDADEIRO;0)` | FALSO | M |  |
| LOG17 | `=OU(FALSO;0;3>2)` | VERDADEIRO | M |  |
| LOG18 | `=OU(D!Y1:Y3)` | #VALOR! | C | nada para testar |
| LOG19 | `=XOU(VERDADEIRO;VERDADEIRO;VERDADEIRO)` | VERDADEIRO | M |  |
| LOG20 | `=XOU(VERDADEIRO;VERDADEIRO)` | FALSO | M |  |
| LOG21 | `=NÃO(0)` | VERDADEIRO | M |  |
| LOG22 | `=E(D!K1:K3)` | #DIV/0! | C |  |
| LOG23 | `=VERDADEIRO()` | VERDADEIRO | M |  |
| LOG24 | `=FALSO()` | FALSO | M |  |
| LOG25 | `=PARÂMETRO(2;1;"um";2;"dois";"outro")` | “dois” | M |  |
| LOG26 | `=PARÂMETRO(9;1;"um";2;"dois";"outro")` | “outro” | M |  |
| LOG27 | `=PARÂMETRO(9;1;"um")` | #N/D | C |  |
| LOG28 | `=PARÂMETRO(1/0;1;"um";"outro")` | #DIV/0! | C | expressão com erro |
| OPE1 | `=2+3*4^2` | 50 | M |  |
| OPE2 | `=-2^2` | 4 | C | o sinal vem antes da potência |
| OPE3 | `=2^3^2` | 64 | C | da esquerda para a direita |
| OPE4 | `=200*15%` | 30 | M |  |
| OPE5 | `=1/0` | #DIV/0! | M |  |
| OPE6 | `="5"+3` | 8 | C |  |
| OPE7 | `="a"+1` | #VALOR! | C |  |
| OPE8 | `="5"=5` | FALSO | C | texto não é número |
| OPE9 | `="a"="A"` | VERDADEIRO | C |  |
| OPE10 | `="pé"="pe"` | FALSO | C | acento diferencia |
| OPE11 | `=0,1+0,2=0,3` | VERDADEIRO | C | sobra binária (15 dígitos) |
| OPE12 | `=(0,1+0,2)-0,3` | 0 | C | idem na subtração final |
| OPE13 | `=1,5&" kg"` | “1,5 kg” | C |  |
| OPE14 | `=1/3&""` | “0,333333333333333” | C | 15 dígitos |
| OPE15 | `=0,1+0,2&""` | “0,3” | C |  |
| OPE16 | `=VERDADEIRO&""` | “VERDADEIRO” | D |  |
| OPE18 | `=VALOR(1234567890123456&"")` | 1234567890120000 | I | ida e volta por texto, 15 dígitos |
| OPE20 | `="b">"a"` | VERDADEIRO | M |  |
| OPE21 | `="a">1` | VERDADEIRO | C | texto > número |
| OPE22 | `=FALSO>"z"` | VERDADEIRO | D | lógico > texto |
| OPE23 | `=10%^2` | 0,01 | M |  |
| OPE24 | `=D!K2&"x"` | #DIV/0! | C |  |
| OPE25 | `=D!A3+1` | 1 | C |  |
| OPE26 | `=1E308*10` | #NÚM! | C | estouro |
| OPE27 | `=SOMA(SE(D!B1:B8>4;D!B1:B8;0))` | 26 | M | SE elemento a elemento (fórmula matricial) |
| OPE28 | `=SOMA(SEERRO(D!K1:K3;0))` | 4 | M | SEERRO elemento a elemento (fórmula matricial) |
| OPE29 | `=SOMA(D!F2:F6*D!G2:G6)` | 675,5 | M | fórmula matricial |
| OPE30 | `=SOMA(ARRED(D!G2:G6;0))` | 199 | M | arredondar elemento a elemento (fórmula matricial) |
| TXT1 | `=CONCAT("a";1,5;D!E1)` | “a1,5Item” | C |  |
| TXT2 | `=UNIRTEXTO("; ";VERDADEIRO;D!H2:H6)` | “a; b; a; c” | M |  |
| TXT3 | `=UNIRTEXTO("-";FALSO;D!H3:H5)` | “b--a” | M |  |
| TXT4 | `=NUM.CARACT("aço 1020")` | 8 | M |  |
| TXT5 | `=MAIÚSCULA("ação")` | “AÇÃO” | M |  |
| TXT6 | `=MINÚSCULA("AÇÃO")` | “ação” | M |  |
| TXT7 | `=PRI.MAIÚSCULA("joão da SILVA")` | “João Da Silva” | C |  |
| TXT8 | `=ARRUMAR("  a   b ")` | “a b” | M |  |
| TXT9 | `=LIMPAR("a"&CARACT(10)&"b")` | “ab” | M |  |
| TXT10 | `=CÓDIGO("A")` | 65 | M |  |
| TXT11 | `=CARACT(65)` | “A” | M |  |
| TXT13 | `=CARACT(2000000)` | #VALOR! | C | código que não existe |
| TXT14 | `=ESQUERDA("abcdef";3)` | “abc” | M |  |
| TXT15 | `=ESQUERDA("abc")` | “a” | M |  |
| TXT16 | `=DIREITA("abcdef";2)` | “ef” | M |  |
| TXT17 | `=DIREITA("abc";0)` | “” | M |  |
| TXT18 | `=EXT.TEXTO("abcdef";3;2)` | “cd” | M |  |
| TXT19 | `=EXT.TEXTO("abc";0;2)` | #VALOR! | C |  |
| TXT20 | `=ESQUERDA("abc";-1)` | #VALOR! | C |  |
| TXT21 | `=PROCURAR("c";"abcabc";4)` | 6 | M |  |
| TXT22 | `=PROCURAR("A";"abc")` | #VALOR! | M |  |
| TXT23 | `=LOCALIZAR("B?";"abcabd")` | 2 | M |  |
| TXT24 | `=LOCALIZAR("~?";"a?b")` | 2 | C | ~ tira o curinga |
| TXT25 | `=PROCURAR("a";"abc";0)` | #VALOR! | C |  |
| TXT26 | `=SUBSTITUIR("1-2-3";"-";"/")` | “1/2/3” | M |  |
| TXT27 | `=SUBSTITUIR("1-2-3";"-";"/";2)` | “1-2/3” | M |  |
| TXT28 | `=SUBSTITUIR("1-2-3";"-";"/";0)` | #VALOR! | C |  |
| TXT29 | `=SUBSTITUIR("aaaa";"aa";"b";2)` | “aab” | C | ocorrências não se sobrepõem |
| TXT30 | `=MUDAR("abcdef";2;3;"X")` | “aXef” | M |  |
| TXT31 | `=MUDAR("abc";0;1;"X")` | #VALOR! | C |  |
| TXT32 | `=REPT("ab";3)` | “ababab” | M |  |
| TXT33 | `=REPT("a";-1)` | #VALOR! | C |  |
| TXT34 | `=EXATO("a";"A")` | FALSO | M |  |
| TXT35 | `=VALOR("1.234,56")` | 1234,56 | M |  |
| TXT36 | `=VALOR("abc")` | #VALOR! | C |  |
| TXT37 | `=T(5)&T("x")` | “x” | C |  |
| TXT38 | `=VALOR("12,5%")` | 0,125 | M |  |
| TXT40 | `=TEXTO(1234,5;"#.##0,00")` | “1.234,50” | C |  |
| TXT41 | `=TEXTO(7;"000")` | “007” | C | zeros à esquerda (código de peça) |
| TXT42 | `=TEXTO(0,285;"0%")` | “29%” | I | igual a ARRED(0,285;2); o Calc mostra 28% |
| TXT43 | `=TEXTO(0,5;"0,0#")` | “0,5” | C | # não mostra zero |
| TXT44 | `=TEXTO(1234,5;"R$ #.##0,00")` | “R$ 1.234,50” | C | texto fixo no formato |
| TXT45 | `=TEXTO(12;"0"" kg""")` | “12 kg” | C | texto entre aspas |
| TXT46 | `=TEXTO(46383;"dd/mm/aaaa")` | “27/12/2026” | C |  |
| TXT47 | `=TEXTO(46383;"d/m/aa")` | “27/12/26” | C |  |
| TXT48 | `=TEXTO(46037;"d/m")` | “15/1” | C |  |
| TXT49 | `=TEXTO(46383;"mmmm")` | “dezembro” | C | mês por extenso |
| TXT50 | `=TEXTO(46383;"dddd")` | “domingo” | C | dia por extenso |
| TXT51 | `=TEXTO(0,604166666666667;"hh:mm")` | “14:30” | C |  |
| TXT52 | `=TEXTO(1,5;"[h]:mm")` | “36:00” | C | horas acumuladas |
| TXT53 | `=TEXTO(1234,5;"0,00E+00")` | “1,23E+03” | C | científico (1,2345) |
| TXT54 | `=TEXTO(1,005;"0,00")` | “1,01” | C |  |
| TXT55 | `=TEXTO(-1234,5;"#.##0,0")` | “-1.234,5” | C |  |
| TXT56 | `=TEXTO("abc";"0,00")` | “abc” | C |  |
| INF1 | `=ÉCÉL.VAZIA(D!A3)` | VERDADEIRO | C |  |
| INF2 | `=ÉCÉL.VAZIA(D!A7)` | FALSO | C | fórmula que dá "" |
| INF3 | `=ÉNÚM(D!A1)` | VERDADEIRO | C |  |
| INF4 | `=ÉNÚM(D!A6)` | FALSO | C | texto "30" |
| INF5 | `=ÉTEXTO(D!A4)` | VERDADEIRO | C |  |
| INF6 | `=ENÃO.TEXTO(D!A3)` | VERDADEIRO | C |  |
| INF7 | `=ÉLÓGICO(D!A5)` | VERDADEIRO | C |  |
| INF8 | `=ÉERRO(NÃO.DISP())` | FALSO | C | exceto #N/D |
| INF9 | `=ÉERRO(1/0)` | VERDADEIRO | C |  |
| INF10 | `=ÉERROS(NÃO.DISP())` | VERDADEIRO | C |  |
| INF11 | `=ENÃO.DISP(NÃO.DISP())` | VERDADEIRO | C |  |
| INF12 | `=ENÃO.DISP(1/0)` | FALSO | C |  |
| INF13 | `=ÉPAR(-4)` | VERDADEIRO | C |  |
| INF14 | `=ÉÍMPAR(-3)` | VERDADEIRO | C |  |
| INF15 | `=ÉPAR(2,9)` | VERDADEIRO | C | trunca |
| INF16 | `=ÉPAR("abc")` | algum erro | C |  |
| INF17 | `=ÉÍMPAR(D!K2)` | #DIV/0! | C | erro se propaga |
| INF18 | `=N(VERDADEIRO)` | 1 | C |  |
| INF19 | `=N("abc")` | 0 | C |  |
| INF20 | `=TIPO(1)` | 1 | C |  |
| INF21 | `=TIPO("a")` | 2 | C |  |
| INF22 | `=TIPO(VERDADEIRO)` | 4 | D | descrição do app |
| INF23 | `=TIPO(1/0)` | 16 | C |  |
| INF24 | `=NÃO.DISP()` | #N/D | C |  |
| UNI1 | `=CONVERTER(3;"mm";"m")` | 0,003 | M |  |
| UNI2 | `=CONVERTER(3;"cm";"m")` | 0,03 | M |  |
| UNI3 | `=CONVERTER(3;"km";"m")` | 3000 | M |  |
| UNI4 | `=CONVERTER(3;"in";"m")` | 0,0762 | M |  |
| UNI5 | `=CONVERTER(3;"pol";"m")` | 0,0762 | M |  |
| UNI6 | `=CONVERTER(3;"ft";"m")` | 0,9144 | M |  |
| UNI7 | `=CONVERTER(3;"yd";"m")` | 2,7432 | M |  |
| UNI8 | `=CONVERTER(3;"mi";"m")` | 4828,032 | M |  |
| UNI9 | `=CONVERTER(3;"g";"kg")` | 0,003 | M |  |
| UNI10 | `=CONVERTER(3;"t";"kg")` | 3000 | M |  |
| UNI11 | `=CONVERTER(3;"lbm";"kg")` | 1,36077711 | M |  |
| UNI12 | `=CONVERTER(3;"ozm";"kg")` | 0,085048569375 | M |  |
| UNI13 | `=CONVERTER(3;"kN";"N")` | 3000 | M |  |
| UNI14 | `=CONVERTER(3;"kgf";"N")` | 29,41995 | M |  |
| UNI15 | `=CONVERTER(3;"lbf";"N")` | 13,3446648458 | M |  |
| UNI16 | `=CONVERTER(3;"dyn";"N")` | 0,00003 | M |  |
| UNI17 | `=CONVERTER(3;"kPa";"Pa")` | 3000 | M |  |
| UNI18 | `=CONVERTER(3;"MPa";"Pa")` | 3000000 | M |  |
| UNI19 | `=CONVERTER(3;"GPa";"Pa")` | 3000000000 | M |  |
| UNI20 | `=CONVERTER(3;"bar";"Pa")` | 300000 | M |  |
| UNI21 | `=CONVERTER(3;"psi";"Pa")` | 20684,2718795 | M |  |
| UNI22 | `=CONVERTER(3;"atm";"Pa")` | 303975 | M |  |
| UNI23 | `=CONVERTER(3;"mmHg";"Pa")` | 399,967162245 | M | coluna de mercúrio; o torr (atm/760) difere 1,4·10⁻⁷: tolerância 10⁻⁶ |
| UNI24 | `=CONVERTER(3;"kJ";"J")` | 3000 | M |  |
| UNI25 | `=CONVERTER(3;"cal";"J")` | 12,5604 | M | caloria internacional; a termoquímica (4,184) é outra |
| UNI26 | `=CONVERTER(3;"kcal";"J")` | 12560,4 | M |  |
| UNI27 | `=CONVERTER(3;"Wh";"J")` | 10800 | M |  |
| UNI28 | `=CONVERTER(3;"kWh";"J")` | 10800000 | M |  |
| UNI29 | `=CONVERTER(3;"kW";"W")` | 3000 | M |  |
| UNI30 | `=CONVERTER(3;"HP";"W")` | 2237,09961475 | M | 550 ft·lbf/s |
| UNI31 | `=CONVERTER(3;"cv";"W")` | 2206,49625 | M | 75 kgf·m/s |
| UNI32 | `=CONVERTER(3;"min";"s")` | 180 | M |  |
| UNI33 | `=CONVERTER(3;"h";"s")` | 10800 | M |  |
| UNI34 | `=CONVERTER(3;"dia";"s")` | 259200 | M |  |
| UNI35 | `=CONVERTER(3;"d";"s")` | 259200 | M |  |
| UNI36 | `=CONVERTER(3;"l";"m3")` | 0,003 | M |  |
| UNI37 | `=CONVERTER(3;"L";"m3")` | 0,003 | M |  |
| UNI38 | `=CONVERTER(3;"ml";"m3")` | 0,000003 | M |  |
| UNI39 | `=CONVERTER(3;"gal";"m3")` | 0,011356235352 | M | galão americano, 231 in³ |
| UNI40 | `=CONVERTER(3;"mm2";"m2")` | 0,000003 | M |  |
| UNI41 | `=CONVERTER(3;"cm2";"m2")` | 0,0003 | M |  |
| UNI42 | `=CONVERTER(3;"ha";"m2")` | 30000 | M |  |
| UNI43 | `=CONVERTER(3;"Nm";"N.m")` | 3 | M |  |
| UNI44 | `=CONVERTER(3;"kgf.m";"N.m")` | 29,41995 | M |  |
| UNI45 | `=CONVERTER(3;"grau";"rad")` | 0,0523598775598 | M |  |
| UNI46 | `=CONVERTER(3;"deg";"rad")` | 0,0523598775598 | M |  |
| UNI60 | `=CONVERTER(100;"C";"F")` | 212 | M |  |
| UNI61 | `=CONVERTER(-40;"F";"C")` | -40 | M |  |
| UNI62 | `=CONVERTER(25;"C";"K")` | 298,15 | M |  |
| UNI63 | `=CONVERTER(1;"kg";"m")` | algum erro | C |  |
| UNI64 | `=CONVERTER(1;"MPa";"psi")` | 145,03773773 | M |  |
| VAR1 | ARRED(k/1000; 2), k de −3000 a 3000 | nenhuma divergência em 6.001 | A | |
| VAR2 | ARREDONDAR.PARA.CIMA, .BAIXO e TRUNCAR de k/1000 com 2 casas | nenhuma divergência em 6.003 | A | |
| VAR3 | TETO(k/100; 0,05), k de 0 a 1000 | nenhuma divergência em 1.001 | A | |
| VAR4 | ARREDMULTB.BAIXO(k/100; 0,05), k de 0 a 1000 | nenhuma divergência em 1.001 | A | |
| VAR5 | ARREDMULTB(k/100; 0,1), k de 0 a 1000 | nenhuma divergência em 1.001 | A | |
| VAR6 | PGTO, VF e VP sorteados (taxa 0 a 5 %, 1 a 120 períodos) contra o saldo mês a mês | nenhuma divergência em 900 | A | |
| VAR7 | TIR de 400 investimentos sorteados (uma saída, 2 a 24 entradas; taxa de −60 % a +100 %) contra bisseção | nenhuma divergência em 400 | A | |
| VAR8 | TIR de financiamentos longos (120, 240, 360 e 420 meses; 0,3 % a 2 % ao mês) | nenhuma divergência em 16 | A | |
| VAR9 | VAR, VARP, DESVPAD e MED de 100 amostras contra diferenças aos pares e ordenação | nenhuma divergência em 400 | I | |
| VAR10 | todos os dias de 01/03/1900 a 31/12/2100: ANO, MÊS, DIA, DIA.DA.SEMANA e DATA | nenhuma divergência em 366.725 | A | |
| VAR11 | DATAM e FIMMÊS: 300 datas sorteadas × −14 a +14 meses | nenhuma divergência em 17.400 | A | |
| VAR12 | dias úteis: 300 pares com 5 feriados (contagem dia a dia) e DIATRABALHO de volta | nenhuma divergência em 600 | A | |
| VAR13 | HORA, MINUTO e SEGUNDO de cada segundo do dia (com data) | nenhuma divergência em 259.200 | A | |
| VAR14 | COMBIN(n; k) para n até 60 contra o triângulo de Pascal | nenhuma divergência em 1.891 | A | |
| VAR15 | MDC e MMC de 1 a 40 por busca direta | nenhuma divergência em 3.200 | A | |
| VAR16 | PROCV por faixa e CORRESP exata: 300 tabelas sorteadas contra varredura linear | nenhuma divergência em 600 | A | |
| VAR17 | SOMASES, CONT.SES e MÉDIASES: 200 listas sorteadas contra laço direto | nenhuma divergência em 600 | A | |
| VAR18 | trigonometria: cos² + sen² = 1, TAN = SEN/COS, ACOS e ATAN2 de volta, 200 ângulos | nenhuma divergência em 800 | I | |
| VAR19 | ALEATÓRIO em [0; 1) e ALEATÓRIOENTRE(1; 6): 6000 sorteios, cada face entre 850 e 1150 | nenhuma divergência em 6.000 | M | |
| VAR20 | HOJE e AGORA com o relógio em 27/12/2026 14:30:15 | nenhuma divergência em 2 | A | |
| VAR21 | saldo acumulado de 2.000 linhas (A2 = A1 + 1 …), pedido pela última | nenhuma divergência em 1 | M | |
| VAR22 | saldo acumulado de 20.000 linhas, pedido pela última | nenhuma divergência em 1 | M | |
| VAR23 | SOMA, MÍNIMO e MÁXIMO de 200.000 linhas | nenhuma divergência em 3 | M | |
| VAR24 | exibição na célula | nenhuma divergência em 14 | M | |
| VAR25 | número e data digitados | nenhuma divergência em 13 | M | |
