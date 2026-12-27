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
| Trabalho (h) | tabela, estatísticas, recursos | agenda.ts:~508; cronograma/main.ts:1170 | duração·horas/dia·unidades % (conta repetida nos dois lugares) | — | ver nota | — |
| Custo da tarefa, do recurso e total (R$) | tabela, recursos | agenda.ts:~510-514; main.ts:1170-1173 | trabalho h·taxa + custo por uso; material quantidade·taxa + uso; "custo" = valor digitado | — | ver nota | — |
| Superalocação | recursos, Gantt | agenda.ts:~517-528 | soma de unidades por dia > máximo | por dia | ver nota | marca |
| Linha de base: datas, custo, variação (R$) | colunas, Gantt | cronograma/main.ts:1103, :309-320 `baseDe` | cópia; resumo = soma dos filhos; variação = atual − base | — | — | **barra cinza** |
| % concluído do projeto | estatísticas | main.ts:1128-1131 | Σ duração·% / Σ duração | — | — | — |
| ONT, VP, VA, CR, VPR, VC (R$) | estatísticas | main.ts:1113-1149 | VP linear em dias úteis da base até a data de status; VA = base·%; **CR = custo atual·%** (sem apontamento real) | data de status | — | — |
| IDP, IDC, EAT | estatísticas | main.ts:1133, :1150-1152 | VA/VP, VA/CR, ONT/IDC | "—" sem base | — | — |

