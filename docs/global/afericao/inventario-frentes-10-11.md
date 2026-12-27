# Aferição — Etapa 0, inventário: frentes 10 e 11

> Plano em `docs/global/pedidos/afericao-calculos.md`. Só leitura do código (27/12/2026).
> **Nada foi aferido, medido nem corrigido.** "Suspeita a conferir" é leitura de código, sem caso rodado.
> Mesmas convenções de `inventario-outras-faces.md`: `indep.` = tabela, solução exata ou conta à mão diferente do código ·
> `própria` = o teste repete a fórmula do código · `—` = sem teste. "indep." não quer dizer aferido.
> Caminhos a partir de `src/`. Gráfico: indica se o número também vira desenho.

## Frente 10 — WJGoldDiamond

Testes em `scripts/teste-joia.ts`.

| Grandeza (unidade) | Onde | Arquivo:linha · função | Fórmula e hipóteses | Faixa | Teste / ref. | Gráfico |
|---|---|---|---|---|---|---|
| Ø interno por tamanho (mm) | painel, ficha | joia/regras.ts:68 `diametroInterno` | BR (40+t)/π; ISO t/π; EUA 11,63+0,8128·t | limites do tamanho só na validação do documento | BR 16, US 7, ISO 52: indep. | geometria do aro |
| Tamanho equivalente BR/ISO/EUA | painel | joia/regras.ts:77 `tamanhos` | inversa da anterior | — | ida e volta BR: própria; ISO/EUA: — | — |
| Densidade das ligas e gemas (g/cm³) | escolha de liga/material | joia/regras.ts:85 `LIGAS`, :96, :98 `MATERIAIS` | tabela fixa "típica; confirmar com o fornecedor" (aviso só no comentário) | — | — | — |
| Proporções da gema (coroa, cintura, pavilhão, total, mm) | geometria, quilates | joia/regras.ts:143 `proporcoes` | frações fixas por lapidação da largura menor; cintura 3 % | — | — | malha da gema |
| Quilates por gema (ct) | ficha, painel | joia/regras.ts:151 `quilates` | k·C·L·profundidade (redonda k·D²·p) × ρ/3,52 | 8 lapidações; fator único por lapidação | redonda 6,5 mm ≈ 1 ct: indep. (tol. 0,03); demais lapidações: —; rubi > diamante: só desigualdade | — |
| Ø pela quilatagem digitada (mm) | campo ct da redonda | joia/regras.ts:159 `diametroPorQuilates`; main.ts:1159 | ∛(ct/(0,0061·0,61)); arredonda a 0,01 mm | só redonda | 1 ct ≈ 6,5 mm: indep. | — |
| Seção do aro ao longo do dedo (w, t, mm) | geometria, verificação | joia/regras.ts:276 `secao`; :282-336 perfis | interpolação (1+cos θ)/2 entre topo e base | — | aliança reta (volume exato): indep.; outros perfis: só desigualdade | geometria |
| Volume do metal (mm³) | ficha, painel | joia/geometria.ts:530 `medidas`; final.ts `construirMalha`; uniao.ts:24 (com esculturas) | B-rep OpenCascade, ou união de malhas `manifold-3d`; se a união falha, NaN | — | aliança reta π((R+t)²−R²)·w: indep.; anel modelo 2,5–3,5 g: faixa | — |
| Área de polimento (mm²) | painel | joia/geometria.ts:531; uniao.ts:51 | área total da casca (inclui assentos e interior) | — | — | — |
| Peso do metal (g) | destaque, barra, ficha | joia/regras.ts:819 `ficha`; main.ts:752 | V/1000·ρ | volume final | só a faixa do anel modelo; conta: — | — |
| Peso com perda (g) | painel, ficha | joia/regras.ts:819 `ficha` | peso·(1+perda/100) | — | — | — |
| Peso do modelo em resina (g) | painel, ficha | joia/regras.ts:96, `ficha` | V/1000·1,15 | — | — | — |
| Quilates total e por linha; nº de pedras | destaque, ficha | joia/regras.ts:819 `ficha` | soma por chave material+lapidação+medidas (2 casas) | — | cópias somam: própria | — |
| Custo do metal, das gemas e total (R$) | painel, ficha | joia/regras.ts:819 `ficha` | peso com perda·cotação; ct·preço por quilate; + mão de obra | preço único por quilate para todas as gemas | — | — |
| Preço de venda (R$) | painel, ficha | joia/regras.ts `ficha` | custo·(1+margem/100) (acréscimo sobre o custo) | — | — | — |
| Contração da fundição (%) | exportação "fundição" | joia/geometria.ts:525 `paraFabricar`; final.ts:72 | escala 1+c/100 a partir do centro | aviso fora de 0–5 % (regras.ts:801) | — | — |
| Canais de alimentação (nº, Ø, comprimento) | exportação | joia/geometria.ts:513-523; final.ts:84 | cilindros na base | — | — | — |
| Canal interno (ocar): parede e profundidade (mm) | peso | joia/geometria.ts:484 | só nas zonas livres; recusa se prof < 0,3 ou larg. < 0,5 | avisa | — | — |
| Zonas livres do aro (°) | ocar, texturas, frisos | joia/regras.ts:651 `intervalosLivres`, :675 `zonasOcupadas` | intervalos angulares | mínimo 10° | conferir no teste (não verificado) | — |
| Avisos de fabricação (espessura, garra, parede, gravação) | painel Verificação | joia/regras.ts:778 `verificar` | limites fixos por liga (`garraMin`, `aroMin`) | — | garra fina e gema livre: própria; demais: — | — |
| Posição do pavé e das gemas livres, colisão, folga e apoio (mm) | vista, avisos | joia/regras.ts:399 `montar`; gemasLivres.ts:136-362 | geometria analítica; avisos de colisão/apoio | apoio até 1,5 mm | vários casos à mão: indep.; pavé sem colisão | vista 3D |
| Área da seção do fio (mm²) e volume do fio | peso dos ornamentos | joia/fios.ts:44 `areaSecao`, :183 `volumeComSinal` | π·l·h/4 (elípticas) ou l·h/2 (faca); polígono escalado à área exata | — | seção e volume ≈ área × comprimento: indep. | — |
| Volume da folha (mm³) | peso | joia/folhas.ts:161 `malhaFolha`, :211 `volumeEsperado` | integral numérica (2000 partes) da seção | — | malha × `volumeEsperado`: própria | — |
| Espessura local da malha (mm) | aviso de parede fina (concordância) | joia/concordancia.ts:332 `espessuras` | raio para dentro a partir do vértice | mínimo dado | folha: indep. | — |
| Acréscimo da concordância (volume) | status/avisos | joia/concordancia.ts:118 `enchimento` | enchimento por voxels | — | só > 0 | — |
| Volume de esculturas (mm³) | peso, avisos | joia/escultura.ts `volumeMalha`; uniao.ts:56 | divergência da malha | malha fechada | esfera 4π/3: indep. | — |
| Escala da foto de referência (mm/px) | guia de modelagem | joia/referencia.ts:78 `escalaPorMedida` | mm/distância entre 2 toques | d > 0,5 px | 8 mm / 400 px: indep. | foto na vista |

## Frente 10 — WJERP

Testes em `scripts/teste-erp.ts` (casos pequenos com o esperado escrito à mão: indep.).

| Grandeza (unidade) | Onde | Arquivo:linha · função | Fórmula e hipóteses | Faixa | Teste / ref. | Gráfico |
|---|---|---|---|---|---|---|
| Saldo por item e armazém (quantidade) | estoque, listas | erp/regras.ts:61 `calcularEstoque`, :107 `saldoDe` | soma em ordem de data; 6 casas | negativo bloqueado, salvo opção | A1, A2, total: indep. | — |
| Custo médio (R$/un) | estoque, OP, MRP, preço sugerido | erp/regras.ts:61; main.ts:122 `medio` | móvel, **um por item** (todos os armazéns); sem movimento, custo padrão | — | 2 entradas: indep. | — |
| Valor do estoque (R$) | kardex, painel | erp/regras.ts:61; main.ts:790 | quantidade × médio a 2 casas; zera quando o item acaba | — | valor total de um item: indep.; soma do painel: — | — |
| Kardex: saldo, valor e médio após cada linha | kardex | erp/regras.ts:61 | idem | — | nº de linhas e um saldo: indep. | — |
| Total do pedido e do orçamento (R$) | listas, painel | erp/main.ts:142 `linhasTotal`, :804-805 | Σ qtd·preço (sem desconto, frete ou imposto) | — | — | — |
| Somas no rodapé das listas (R$) | listas | erp/main.ts:567 | soma das colunas somáveis filtradas | — | — | — |
| Parcelas: valor e vencimento | títulos | erp/regras.ts:111 `parcelas` | divisão em centavos, resto na última; dias corridos em UTC | condição vazia = à vista | 3× e à vista: indep. | — |
| Numeração de documentos | cadastros | erp/regras.ts:124 `proximoNumero` | maior + 1 | 6 dígitos | 1 caso: indep. | — |
| Valor faturado ou recebido parcial (R$) | entrega/recebimento | erp/main.ts:404, :419 | Σ quantidade informada·preço | limitada ao saldo na saída | — | — |
| Quantidade máxima produzível (un) | janela da OP | erp/main.ts:432-433 | mín(falta, saldo do componente/consumo); exibe com 3 casas para baixo | — | — | — |
| Custo da produção apontada (R$) | entrada do produto | erp/main.ts:448 | Σ consumo × médio dos componentes (sem mão de obra) | — | — | — |
| Baixa de título: em aberto e pago (R$) | contas | erp/main.ts:466-476 | valor − pago, 2 casas; aceita até aberto + 0,004 | — | — | — |
| Situação do título e cliente vencido | listas, venda | erp/main.ts:143 `statusTitulo`, :370-371 | vencimento × hoje; em aberto do cliente **por nome** | — | — | — |
| Nível da estrutura | MRP | erp/regras.ts:131 `niveis` | maior profundidade; detecta ciclo | — | níveis e ciclo: indep. | — |
| Necessidade, disponível, quantidade e início (MRP) | MRP | erp/regras.ts:168 `mrp`; main.ts:849-898 | (demanda + mínimo) − (saldo + a receber); lote **mínimo** (não múltiplo); data − prazo em dias corridos; demanda do item agrupada na data mais cedo | — | explosão e lote mínimo: indep.; montagem das demandas na tela: — | — |
| Indicadores: estoque, pedidos em aberto, a receber/pagar 30 dias, vencidos | painel | erp/main.ts:790-809 | somas | 30 dias | — | — |
| Fluxo de caixa: a receber/pagar por semana, saldo, acumulado | tela Fluxo | erp/main.ts:902 `renderizarFluxo` | 12 semanas a partir de hoje; atrasados fora das barras e do acumulado | 12 semanas | — | **barras** |
| Dígitos verificadores (CNPJ/CPF) | cadastro | erp/main.ts:76 | módulo 11 | — | — | — |

## Frente 10 — WJCronProject

Motor em `agenda/agenda.ts`; testes em `scripts/teste-agenda.ts` (datas e folgas escritas à mão: indep.).

| Grandeza (unidade) | Onde | Arquivo:linha · função | Fórmula e hipóteses | Faixa | Teste / ref. | Gráfico |
|---|---|---|---|---|---|---|
| Número de série, data BR, dia da semana | toda a face | agenda/agenda.ts:133-146 | dias desde 1970 em UTC | datas inválidas recusadas | data BR e inválida: indep. | — |
| Páscoa e feriados (nacionais, Sexta Santa, Carnaval, Corpus Christi, exceções) | calendário | agenda.ts:162 `pascoa`, :171 `feriados` | algoritmo gregoriano; móveis = Páscoa −2, −48, −47, +60; 20/11 a partir de 2024 | — | Páscoa 2026 e 2027: indep.; lista de feriados: só Finados (nos casos) | Gantt (dias não úteis) |
| Dias úteis (contagem, somar) | datas | agenda.ts:197 `Calendario` | índice a partir do início do projeto | — | pelos casos de vínculo: indep. | Gantt |
| Duração digitada (dias úteis) | tabela | agenda.ts:276 `lerDuracao` | "sem" = 5; "mês" = 20; "h" ÷ horas por dia; 3 casas | ≥ 0 | 2 sem, 4h, 1,5: indep. | barra |
| Folga/espera do vínculo (dias ou %) | predecessoras | agenda.ts:288, :376 | % sobre a duração da predecessora (0 se for resumo) | — | II+2d, TI−50 %: indep. | setas |
| Início e término (datas) | tabela, Gantt | agenda.ts:347 `calcular` (ida) | TI/II/TT/IT + restrições; ordem topológica | ciclo vira erro | vários casos: indep.; IT: — | **Gantt** |
| Datas mais tardias, folga total e livre (dias), crítica | tabela, detalhe, Gantt | agenda.ts `calcular` (volta, folgas) | crítica: folga ≤ 1e-6 | — | crítica e folga de C: indep. | **Gantt** (vermelho) |
| Término do projeto | resumo | agenda.ts `calcular` | maior término | — | indep. | — |
| Resumo (fase): datas, trabalho, custo, % | linhas-resumo | agenda.ts:~553 | % ponderado pela duração, inteiro | — | datas e EAP: indep.; % e custo: — | barra-resumo |
| Código EAP | tabela | agenda.ts:334 `codigosEAP` | níveis | — | indep. | — |
| Trabalho (h) | tabela, estatísticas, recursos | agenda.ts:~508; cronograma/main.ts:1170 | duração·horas/dia·unidades % (conta repetida nos dois lugares) | — | trabalho A e B: indep. | — |
| Custo da tarefa, do recurso e total (R$) | tabela, recursos | agenda.ts:~510-514; main.ts:1170-1173 | trabalho h·taxa + custo por uso; material quantidade·taxa + uso; "custo" = valor digitado | — | custo A e do projeto: indep. | — |
| Superalocação | recursos, Gantt | agenda.ts:~517-528 | soma de unidades por dia > máximo | por dia | João superalocado: indep. | marca |
| Linha de base: datas, custo, variação (R$) | colunas, Gantt | cronograma/main.ts:1103, :309-320 `baseDe` | cópia; resumo = soma dos filhos; variação = atual − base | — | — | **barra cinza** |
| % concluído do projeto | estatísticas | main.ts:1128-1131 | Σ duração·% / Σ duração | — | — | — |
| ONT, VP, VA, CR, VPR, VC (R$) | estatísticas | main.ts:1113-1149 | VP linear em dias úteis da base até a data de status; VA = base·%; **CR = custo atual·%** (sem apontamento real) | data de status | — | — |
| IDP, IDC, EAT | estatísticas | main.ts:1133, :1150-1152 | VA/VP, VA/CR, ONT/IDC | "—" sem base | — | — |

## Frente 10 — WJPlan (fórmulas)

Testes em `scripts/teste-formulas.ts`. Contagem por script sobre `formulas/funcoes.ts` (nomes registrados; sinônimos em
inglês não contam). "Citada" = o nome aparece numa fórmula do teste; **não** quer dizer que todos os casos foram
conferidos. Comportamento declarado no arquivo: o das planilhas de mercado. Faixa: não declarada (erros `#NÚM!`, `#VALOR!` etc.).

| Grandeza (família de funções) | Onde | Arquivo:linha · função | Fórmula e hipóteses | Funções / citadas no teste | Sem citação no teste | Gráfico |
|---|---|---|---|---|---|---|
| Matemática e trigonometria | célula | formulas/funcoes.ts:189- | `Math.*`, arredondamentos, somas condicionais, combinatória | 33 / 5 | PRODUTO SOMAQUAD ABS SINAL RAIZ POTENCIA EXP LN LOG10 LOG INT TRUNCAR ARREDONDAR.PARA.BAIXO ARREDMULTB TETO ARREDMULTB.BAIXO MDC MMC FATORIAL COMBIN PI ALEATORIO ALEATORIOENTRE SEN ASEN SENH GRAUS ATAN2 | — |
| Estatística | célula | funcoes.ts:282- | média, mediana, desvio e variância (amostral/populacional), condicionais | 19 / 6 | MINIMO MAXIMO MED MODO DESVPADP VAR VARP CONT.NUM CONTAR.VAZIO CONT.SES MEDIASE MEDIASES ORDEM | — |
| Lógica | célula | funcoes.ts:375- | — | 11 / 4 | SES SENAODISP XOU NAO VERDADEIRO FALSO PARAMETRO | — |
| Procura e referência | célula | funcoes.ts:438- | exata e aproximada | 11 / 3 | PROCH INDICE ESCOLHER LIN COL LINS COLS TRANSPOR | — |
| Texto | célula | funcoes.ts:513- | — | 20 / 5 | CONCAT UNIRTEXTO NUM.CARACT MAIUSCULA MINUSCULA PRI.MAIUSCULA ARRUMAR LIMPAR CODIGO CARACT MUDAR REPT EXATO VALOR T | — |
| Data e hora | célula | funcoes.ts:641- | número de série | 12 / 5 | AGORA TEMPO HORA DIA.DA.SEMANA DIAS DATAM FIMMES | — |
| Informação | célula | funcoes.ts:705- | testes de tipo | 13 / 0 | todas | — |
| Financeiras (VPL, VF, VP, PGTO, TIR) | célula | funcoes.ts:728- | juros compostos por período; TIR por Newton (tol. 1e-12) | 5 / 3 | VF VP | — |
| Conversão de unidades (CONVERTER) | célula | funcoes.ts:780-800 | tabela de fatores por grandeza; temperatura à parte | 1 / 1 | cada unidade da tabela: não verificado | — |
| Operadores + − × ÷ ^ %, comparações, & | célula | formulas/avaliar.ts:125-167 | IEEE 754 | — | não verificado | — |
| Leitura de número e data BR, número → texto | digitação, célula | formulas/conversao.ts:6, :22, :62, :68 | vírgula decimal; série de datas | — | não verificado | — |
| Exibição (casas, %, moeda, data, hora) | célula | planilha/formatar.ts:9, :26 | arredonda só na exibição | — | — | — |
| Média, contagem e soma da seleção | barra de status | planilha/main.ts:~140-150 | só células numéricas | — | — | — |

Total: **125 funções** (32 citadas no teste, 93 sem). Recálculo/dependências em `formulas/pasta.ts`; AutoSoma (planilha/main.ts:422) só escreve a fórmula.

## Frente 11 — Gráficos e desenhos com número

O WJPlan não tem gráfico (nenhum `<svg>`/canvas em `planilha/`).

| Gráfico | Onde | Arquivo:linha · função | O que codifica; eixo, escala, legenda | Faixa | Teste / ref. |
|---|---|---|---|---|---|
| Fluxo de caixa em barras | WJERP, Fluxo | erp/main.ts:902-921 `renderizarFluxo` | altura = valor/máximo·120 px; **sem eixo nem valores** (só dica ao passar o mouse: no toque, a tabela abaixo); legenda em texto | 12 semanas | — |
| Gantt: barras, resumos, marcos | WJCronProject | cronograma/main.ts:~730-790 | x = (série − início)·px por dia; 3+ zooms; cabeçalho em 2 linhas | — | — (só o motor) |
| Gantt: % concluído, linha de base, hoje, data de status, dias não úteis | idem | cronograma/main.ts:710-723, :754-769 | largura da barra·% (linear no desenho, inclusive sobre fins de semana) | — | — |
| Barra de tempo por tipo de caminho | WJSlicer3D, resultado | slicer/main.ts:895 | largura ∝ tempo de cada parte; legenda = tabela | — | — |
| Tabela junto da barra: tempo, %, material (g) | idem | slicer/main.ts:~885-894 | tempo × fator de calibração; g = volume·densidade | — | motor: frente 9; tela: — |
| Prévia de camadas e caminhos, cores e legenda | WJSlicer3D, vista | slicer/vista.ts:741-782; main.ts:1378 | caminhos do motor na altura da camada; legenda só das partes com volume | camada do controle | — |
| Joia 3D, gemas e foto de referência | WJGoldDiamond | joia/vista.ts; referencia.ts:78-136 | projeção ortográfica; escala da foto por 2 pontos | — | escala e projeção: indep. |

Fora daqui: gráficos de aeronave, WJFlow e WJCalcEng (outras conversas).

## Totais

| Seção | Linhas | Sem teste |
|---|---|---|
| Frente 10 — WJGoldDiamond | 27 | 10 |
| Frente 10 — WJERP | 18 | 10 |
| Frente 10 — WJCronProject | 17 | 4 |
| Frente 10 — WJPlan (fórmulas) | 13 | 93 das 125 funções |
| Frente 11 — Gráficos e desenhos com número | 7 | 5 |

**82 linhas** ao todo. Fora o WJPlan: 69 grandezas/gráficos, 29 sem teste nenhum. Teste só parcial ou `própria` não entra em "sem teste".

## Grandezas sem teste

- **WJGoldDiamond** (10): Densidade das ligas e gemas (g/cm³); Proporções da gema (coroa, cintura, pavilhão, total, mm); Área de polimento (mm²); Peso com perda (g); Peso do modelo em resina (g); Custo do metal, das gemas e total (R$); Preço de venda (R$); Contração da fundição (%); Canais de alimentação (nº, Ø, comprimento); Canal interno (ocar): parede e profundidade (mm).
- **WJERP** (10): Total do pedido e do orçamento (R$); Somas no rodapé das listas (R$); Valor faturado ou recebido parcial (R$); Quantidade máxima produzível (un); Custo da produção apontada (R$); Baixa de título: em aberto e pago (R$); Situação do título e cliente vencido; Indicadores: estoque, pedidos em aberto, a receber/pagar 30 dias, vencidos; Fluxo de caixa: a receber/pagar por semana, saldo, acumulado; Dígitos verificadores (CNPJ/CPF).
- **WJCronProject** (4): Linha de base: datas, custo, variação (R$); % concluído do projeto; ONT, VP, VA, CR, VPR, VC (R$); IDP, IDC, EAT.
- **Gráficos** (5): Fluxo de caixa em barras; Gantt: barras, resumos, marcos; Gantt: % concluído, linha de base, hoje, data de status, dias não úteis; Barra de tempo por tipo de caminho; Prévia de camadas e caminhos, cores e legenda.
- **WJPlan**: as 93 funções listadas na tabela, a exibição e a barra de status.

## Suspeitas a conferir (leitura de código; nenhuma rodada)

1. `cronograma/main.ts:1119-1121` — CR soma também as tarefas **sem** linha de base, mas VA, VP e ONT só as com base: tarefa criada depois da base piora VC, IDC e EAT sem motivo.
2. `cronograma/main.ts:1147` — CR é custo atual × %: não há custo real apontado, então VC só mede mudança de planejamento (a dica na tela diz a conta).
3. `agenda/agenda.ts:376` — folga em % com predecessora que é resumo vira 0, sem aviso.
4. `agenda/agenda.ts:276` — "sem" = 5 e "mês" = 20 dias mesmo com calendário de 6 dias.
5. `erp/regras.ts:61` — custo médio é por item, o valor é guardado por armazém: valor de um armazém pode sobrar ou ficar negativo com saldo zero enquanto o item não zera; com negativo permitido, médio e valor ficam sem sentido.
6. `erp/regras.ts` `mrp` — sem demanda, a data usa `toISOString` (UTC): à noite no Brasil cai no dia seguinte; a tela usa `hoje()` local. Demandas de datas diferentes saem todas na mais cedo.
7. `erp/main.ts:902-917` — atrasados ficam fora das barras e do "acumulado" (avisado em texto); o acumulado não parte de saldo em caixa.
8. `joia/geometria.ts:525` e `final.ts` — contração aplicada como 1+c/100; a compensação exata é 1/(1−c/100) (diferença ≈ 0,04 % em 2 %). Conferir a definição que o fundidor usa.
9. `joia/regras.ts:85-127` — densidades "típicas; confirmar com o fornecedor" só em comentário; peso e preço aparecem sem a ressalva.
10. `joia/uniao.ts:57` — se a união com esculturas falha, volume `NaN`: conferir o que painel, barra (`main.ts:752`) e ficha mostram. Antes da malha final, `main.ts:614` usa volume 0.
11. `joia/regras.ts:151` — fator de quilates e proporções fixos por lapidação, sem fonte; 7 das 8 lapidações sem teste.
12. `joia/regras.ts` `ficha` — um só preço por quilate para qualquer material de gema (diamante e rubi iguais).

## As 5 de maior risco

1. **Peso do metal (g)** — decide compra de ouro e preço; volume de várias origens, densidade sem fonte, sem teste da conta.
2. **Custo e preço de venda da joia (R$)** — sem teste algum; vai para o cliente.
3. **Valor agregado do cronograma (VC, IDC, EAT)** — suspeita 1, sem teste.
4. **Custo médio e valor do estoque por armazém** — suspeita 5; base do custo de produção e do MRP.
5. **Funções do WJPlan sem teste (93 de 125)** — o usuário confia no número sem como notar o erro; começar por VF, VP, estatísticas condicionais e arredondamentos.
