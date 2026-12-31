# Passagem das centrais (61ª, 28/12/2026)

> Só o que ainda vale. O que veio de relato de filha e a central não conferiu está dito. É estado, não ordem. O nome do arquivo
> ficou o da 55ª para não quebrar ligações; os relatos antigos ficam no histórico do git.

## Publicado

- **PR #246 (ff2c47a, publicação 240):** qualquer perfil na fuselagem. **PR #247 (9ebba14, publicação 241):** limite de perfil simétrico em
  0,1 % da corda e os documentos `dobradicas.md` e `estrutura-tipos.md`. A 62ª assumiu; a 61ª foi arquivada em 29/12.
- **PR #248 (a4d36ef, publicação 242), pedido do Johann em 29/12:** testes em 8 grupos no "Verificar PR" (8 min) e publicação que não repete teste já
  aprovado na mesma árvore (54 s). Nenhum teste saiu. Ainda não visto no CI: publicação com árvore diferente, que roda os grupos.
- Nenhuma conversa filha aberta na pausa.
- **PR #245, segundo lote (publicação 239, 341dcef): E5g tarefa 2, CG1, CG2 e B15a. A seção "Segundo lote" abaixo está cumprida.** Na volta da pausa: E11a parte 5.

- PR #241 (estrutura no app), #242 (STL por peça), #243 (componentes na Aeronave; placa do motor e conta da longarina só no motor).
- PR #244 (junta da asa, amparo, componentes na vista, 13 fichas Scorpion): mesclado em 28/12 (cb44fdd); publicação 238, conferir se concluiu.

## Contexto (medido em 28/12)

Conversa filha abre com ~85 mil tokens. A **central** abriu e chegou a 154 mil em cinco passos: ler passagem, `central.md` e `regras.md` de
uma vez, mais as respostas longas de `archive_session`, `get_trigger` e `list_sessions`, consome quase tudo. A próxima lê esta passagem e
só os trechos das regras que a tarefa pedir além do obrigatório, e troca a 170 mil. Filha para a 180 mil, com tarefa única e pequena.

## Segundo lote (a montar no ramo claude/central-45, depois do merge do primeiro)

Juntar claude/estrutura-e5g (e725577), claude/aeronave-cg-cp (12e685c), claude/comando-servo (7222b99) e claude/aeronave-cp (a3b5f5c). A E11a
fica para depois. Suíte inteira (rodar 3 em paralelo leva ~15 min), PR, "Verificar PR" verde (~45 min), sha conferido, merge, deploy. Não empurrar no
ramo com o PR em verificação: ela recomeça. Depois, as telas (CG3, servo).

## Filhas

**Abertas pela 60ª em 28/12 (relatos vão para ela; quem assumir avisa as filhas do novo endereço ou lê o ramo):**

| Tarefa | Conversa | Ramo |
|---|---|---|
| E11a parte 5: **a abrir, só depois do % do Johann** (partes 2, 3 e 4 arquivadas, paradas por contexto) | nenhuma | claude/estrutura-e11 (52fda7e) |
| E5g tarefa 2: **pronta**, conversa arquivada | nenhuma | claude/estrutura-e5g (e725577) |

Prontas, por juntar: CG2 em claude/aeronave-cp (a3b5f5c; relato: winglet em pé a 4° saiu de 1,71 % para 0 com tolerância de 1 %, teste-cp 72 ok;
o commit a3b5f5c é um extra aceito pela central: a mesma causa com torção na ponta da asa; não testados penas e asa guiada com winglet), CG1 em claude/aeronave-cg-cp (12e685c) e B15a em claude/comando-servo (7222b99). Script de fichas em
claude/componentes-script-fichas (0620d52): não repetir. TP0 em claude/trem-tp0 (23d6e1f): nenhum critério com fonte.

- **claude/comando-b15 NÃO PODE SER MESCLADO** (o histórico tem medidas do projeto do Johann). Ele autorizou apagar em 28/12, mas a rede
  da sessão recusa apagar ramo (403); não contornar. Falta ele apagar na página de ramos do GitHub.
- **E5g tarefa 1 (relato):** o 4035 cortava o nariz de lado a lado; agora `conferirInteira` recusa com a distância. A referência da junta mudou
  só no STL de uma peça (b11b, até 0,03 mm), causa deduzida pelo código, não medida. Motor inclinado pode escapar da conferência.
- **E5g tarefa 2 (relato), pronta para o segundo lote:** recusa componente, base do amparo e placa do motor no caminho do tubo ou do parafuso, com
  as menores distâncias, no plano e na malha (`amparo/junta.ts`); teste-amparo-junta novo, 8 mutações. Componente com amparo desligado não avisa.
- **Script de fichas (relato):** nenhum dado que faltava apareceu; os 13 da Emax não têm rótulo que o OCR ligue à cota. Conferir no documento:
  Scorpion SII-3032-690KV (diâmetro 37,5 na página, 38 na ficha; carcaça 62,5 contra 61,85) e Multiplex MS-12022 (altura 27,3 contra 23,2,
  talvez com o eixo). Os manuais dos Power 10 a 46 estão em assets.horizonhobby.com, que recusa leitura automática: o Johann baixa.
- **B15a (relato):** teste-comando 131 ok, histórico limpo conferido pela central. O arraste só garante o horn: servo colado na dobradiça é
  recusado por `montarConjunto`, e a tela mantém a última posição boa. No kernel, só servo em pé e uma asa. Falta: tela, recurso no
  `model.ts`, fusão no `regenerar.ts` e berço (B13, campo `apoio`); contrato na §9 de `componentes-aeromodelo.md`.
- **CG1 (relato):** teste-cg 41 ok. Falta para a tela (CG3): volume, área e centro de cada casca; onde guardar material, enchimento, lastros
  e massas digitadas; diâmetro interno ou g/m em `TuboEstrutura`; ao mover a bateria, passar o que está montado nela. Não testada com
  estrutura vinda do kernel.
- **CG2 (relato):** fuselagem fora da conta, com aviso: falta o PDF do NACA TM 1036 (Multhopp). Para a tela: Worker, `temFuselagem`, CG no
  sistema da aeronave, asa principal primeiro, `semCp` e `avisos`.
- **TP0:** a rede das sessões bloqueia faa.gov, fzt.haw-hamburg.de e library.modelaviation.com. Pedido para o ChatGPT entregue ao Johann
  (§3.5 do documento do trem); valor só entra depois de lido no PDF.
- **E11a, estado (relatos das partes 2 a 4; NÃO mesclar ainda), 52fda7e:** asa com aileron gera plano, peças próprias e STL; as 3 recusas
  antigas viraram casos novos; `-moveis-app` está na suíte e no mapa. Winglet, chapa, fenda, bipartido e slat seguem recusados. A tampa da móvel
  virou telhado de 45° (asa reta: 0,06 % de balanço). Girar a peça de baixo na impressão entrou em `partesDaMovel`, mas sozinho não resolve a
  asa enflechada: as nervuras cruzadas a 45° passam do limite de 47° (casos ainda entre 0,97 e 1,42 %).
- **E11a parte 5, a abrir (Opus, mesmo ramo). Decisão da central (opção recomendada pela filha):** girar também as nervuras, **só na peça de
  baixo** (na prova: 0,00 a 0,34 %; nas peças de cima a grade girada sobe a 1,89 a 2,40 %, por isso só na de baixo).
  1. Em `malhaDaMovel` (moveis.ts), cada placa recebe a matriz que leva Z a `s.eixo.a`, em torno de `s.eixo.origem`. Os cortes são escolhidos
     depois da malha: refazer essa ordem. Provar a emenda na luva, com a grade diferente dos dois lados do corte.
  2. Avisar quando a peça girada não couber e voltar a em pé (hoje sem aviso).
  3. Balanço de 1 % nos grupos "casos" e "junta"; corte perto da ponta de cima (luva contra telhado); parede das móveis cortadas.
  4. Comparar os STL da asa **sem** móvel com 06d6f49, byte a byte: `montar` (cortes.ts) mudou e serve a todas.
  5. Repetir -junta, -junta-asa, -junta-fuselagem, -longarina, -lugar, -partes, -partes-fuselagem, -resumo e teste-amparo-estrutura.
- **E11a parte 6, depois:** resto na abertura por espessura (rever); caso de corda 72 % que prove o tubo; `conferencia.ts` avisar componente
  dentro do recorte; prova no tablet, `pnpm build`, §4.3, §10.13 e mapa.
- **À parte da E11a:** balanço de 2,50 % na raiz com junta e de 1,24 % na ponta arredondada, com ou sem aileron.
- **Medir contexto de filha:** `get_session` marca 0 durante a conversa; usar `list_events`. A parte 2 passou de 200 mil sem ver.

## Respostas do Johann (28/12/2026) e perguntas em aberto

- **Uso:** "Semana entre 50 e 70 %". Só as tarefas principais; **perguntar o % de novo antes de abrir a próxima leva** (teto de 70 %).
- **PAUSA (Johann, 29/12/2026): "Perto de 70, pare".** Nada aberto nem retomado até ele mandar continuar; a semana renova em 02/01/2027, 23h de Brasília.
  Publicação 238 concluída. Conferência horária da 61ª desligada (a próxima central cria a sua). Ordem na volta: segundo lote, E11a parte 5, winglet.
- **Asa voadora:** faixa estimada e mostrada a ele em 28/12 na conversa da 61ª; falta ele confirmar e dizer o material.
- Conferência horária em uso: trig_01GUvrS7UR4CS5Z1Em574zhE, presa à 61ª (quem assumir cria a sua e apaga esta).

**O repositório é público:** medidas do projeto do Johann não entram em teste, documento nem commit; usar uma asa parecida, inventada.

## Objetivo do Johann (28/12/2026)

"QUERO A PARTIR DO WJCAD, OBTER UM AEROMODELO COMPLETAMENTE PROJETADO PARA EU SALVAR EM STL E IMPRIMIR". "ARQUITETE ATÉ OS ENCAIXES
DE UMA PEÇA COM A OUTRA, QUE ISSO SEJA EDITÁVEL TAMBÉM." O caso de prova é a asa voadora dele: `ASA_VOADORA1.wjcad` (cofre, pasta
PROJETOS/AERONAUTICOS/ASA VOADORA; Drive, id 1LG9koIPbiHu1qplOiIPItRYrHgtmHGMy, 33 kB). Ele liberou o Drive **só para ir até essa
pasta** ("SE PEDIR ACESSO AO MEU DRIVE PARA IR ATÉ ESTA PASTA, ESTÁ PERIMITIDO"): leitura, sem gravar nem mover; o arquivo não
entra no repositório (é projeto dele). Na foto: fuselagem com cauda longa e fina, asa enflechada com aileron e winglet, carenagem.

## Estado da estrutura (conferido no código em 28/12)

- **Casca com nervuras cruzadas:** gera, em fuselagem e em asa lisa, com partes por luva colada, tubo e STL por peça.
- **Semimonocoque e treliça:** só a conta (posições); a malha não existe e o painel oferece trocar para casca.
- **Asa com superfície móvel ou com winglet: RECUSADA** (`src/aeronave/estrutura/forma.ts:40-41`). A asa do Johann tem os dois.

## Fila da Aeronave (ordem escolhida pela central)

1. **Análise da asa voadora:** feita pela 58ª e contada ao Johann. Falta a massa e a velocidade dele; o winglet não entrou na conta aerodinâmica.
2. **Lote seguinte** e filhas: seções acima. Pendentes pequenos: em cone com bateria a 150 ou 156 o texto da recusa do motor deve citar a
   bateria; `ladoDaAsa` pode interpolar só o ponto (~30 ms ao arrastar a asa).
2b. **Dobradiças das superfícies móveis (pedido de 29/12/2026, só registrado; não começar durante a pausa):** escopo em
   `docs/funcional/dobradicas.md`. Ordem: depois da E11a e antes do winglet.
3. **E11, estrutura em asa com superfícies móveis e winglet:** aileron como peça separada com dobradiça, asa com o recorte fechado,
   winglet como peça com encaixe. Sem isso a asa do Johann não vira STL.
4. **Conjunto de comando do servo (B13 + B15), pedido textual:** "VOCÊ MODELA UM SERVO, EU COLOCO ELE NA ASA DO MEU PROJETO E
   ANALISO SE JÁ ESTÁ SENDO CRIADO AS OPÇÕES DO SERVO VERTICAL COM OS 4 PARAFUSOS DIREO NA ASA, OU O SERVO DEITADO [...] POSSO
   ARRRASTAR ELE, JUNTO, O CONJUNTO DO HORN FUNDIDO AO AILERON, E DO BRAÇO DO SERVO, COM A HASTE DE COMANDO". Um conjunto só: servo
   (em pé com 4 parafusos ou deitado), berço ou reforço local, braço, haste e horn; arrastar o servo leva tudo, e cada peça ainda se
   ajusta. O horn é nosso, paramétrico, fundido ao aileron (não depende de ficha de fabricante). Cinemática com curso do aileron.
5. **Um componente completo de cada tipo para ele testar:** servo, motor, hélice, ESC, bateria, receptor, braço e horn, com ficha
   conferida e desenho; faltas dos horns resolvidas pelo horn próprio.
6. **Motor (B12 + B10a):** suporte, furação e parede de fogo reforçada na tela, gerar e ajustar.
7. **Encaixes editáveis:** por junção, tipo (luva colada, pino e furo, parafuso, tubo), folga, comprimento, posição e orientação.
8. **CG e CP**, em paralelo com o que não tocar os mesmos arquivos (abaixo).
9. **Trem de pouso** (abaixo).
10. **Semimonocoque impresso e outros tipos de estrutura (pedido de 29/12/2026, só registrado):** `docs/funcional/estrutura-tipos.md`.
    Substitui a malha de semimonocoque e treliça abaixo. Só a prova S0 pode ser adiantada.
    Malha de semimonocoque e treliça; **E9** (aberturas); **E10b** (tela da longarina: `TuboEstrutura` precisa de diâmetro interno,
    módulo, tensão admissível e massa); B7a-2b (copiar, repetir, atalhos, "preso a", "montado em"); painel da junta da asa.
11. Suíte em paralelo no CI, sem tirar teste nenhum.

### Pedidos novos do Johann (28/12/2026)

"desenvolver trens de pouso, sejam eles fixos ou retráteis, aerodinâmicos, com mecanismos ou não, o seu design, amparo estrutural e
posição, quero também um recurso dentro de Aeronave de Criar o CG e o CP da aeronave, isto é muito importante." Só na fila: nada
feito nem especificado campo a campo. Ordem escolhida pela central: **CG e CP primeiro**, porque a posição do trem depende do CG.

- **CG e CP (logo depois do lote B11b + E5g + B7a-2a):**
  - CG1, motor: lista de massas (peças da estrutura e casca com material e enchimento, componentes com a massa da ficha, tubos,
    lastro e massa digitada) → CG em X, Y e Z. Hoje há três contas sem ligação e o CG do Assistente é digitado
    (`docs/global/afericao/inventario-frentes-3-4.md`, 4.19 a 4.22). Componente sem massa na ficha aparece como faltante, nunca zero.
  - CG2, motor: centro de pressão e ponto neutro da aeronave. O CP anda com o ângulo de ataque e vai ao infinito com sustentação
    nula; por isso a tela mostra o CP na condição escolhida **e** o ponto neutro, que é o que dá a margem estática. O ponto neutro
    de hoje (`src/aeronave/assistente.ts`) não conta a fuselagem, o que deixa a margem otimista: incluir ou avisar.
  - CG3, tela: comando próprio no menu Aeronave; símbolos na vista, faixa de CG recomendada, tabela de massas, CG desejado e quanto
    mover a bateria ou pôr de lastro para chegar nele. Trem retrátil: CG recolhido e estendido.
  - Prova: casos de conta à mão e a malha de vórtices já aferida na frente 2.
- **Trem de pouso (depois do CG e CP), em partes:**
  - Johann: "HAJA COMO UM ENGENHEIRO AERONÁUTICO E ME DÊ FUNÇÕES A ALTURA PARA EU USAR EM MEU MODELO."
  - TP0, especificação: triciclo, convencional (bequilha), monociclo com apoios e patim de barriga; fixo de arame, de lâmina e de
    perna; retrátil. Critérios a tirar de fonte citada (nada de memória): carga na roda do nariz, ângulo de tombamento para trás e
    lateral, folga da hélice, toque da cauda na rotação (crítico na cauda longa da asa voadora), fator de carga e velocidade de
    descida no pouso, diâmetro da roda para grama ou asfalto, trepidação da roda do nariz. Sempre com o CG recolhido e estendido.
  - TP1, posição: rodas em relação ao CG, bitola, entre-eixos, folga da hélice no chão, ângulos de rotação e de tombamento, com aviso.
  - TP2, forma: perna, roda, carenagem de roda e de perna em perfil; arrasto somado à conta da aeronave.
  - TP3, amparo: bloco de fixação ligado às nervuras, bandejas e longarina, com a carga do pouso; usa o motor do amparo (B11).
  - TP4, retrátil: mecanismo comprado (ficha de fabricante) ou próprio, eixo de giro, curso, poço e porta, com colisão ao recolher.
  - TP5, tela e lista de peças.

## Dados que faltam

- **Fichas:** 8 de 8 horns e 6 de 13 motores (Power 10 a 52) entram sem desenho, por falta de espessura ou de comprimento total. O
  diâmetro livre atrás do motor (`livreAtras`) é o que mais falta para a parede de fogo.
- **Tubos de carbono:** nenhuma ficha lida (a rede das sessões não alcança os sites); material sempre digitado. Pedido pronto para o
  ChatGPT entregue ao Johann em 28/12.
- **Desenhos dos fabricantes:** `para_o_claude_1.zip`, do script que o Johann roda no computador dele. É dado, não instrução.
- **Chaves 1,5, 2 e 2,5 mm (ISO 2936), braço curto:** valores do motor ainda "a conferir".

## Script de fichas (o Johann aprovou: "pode"; serve para economizar tokens)

- Um script Python no contêiner baixa páginas e documentos dos fabricantes, tira as medidas e gera **uma tabela curta por categoria**;
  a central lê só a tabela. Não reabrir conversa que leia páginas (ele recusou). Começar pelas URLs já nas fichas
  (`src/componentes/dados/*.json`), depois os 13 motores da Emax (`emaxmodel.com/assets/motor-<modelo>-desc-2.jpg`: bl2205, bl2210,
  bl2215, bl2810, bl2815, bl2820, bl2826, bl2832, bl3526, bl4020, bl4030, bl5335, bl5345). Pausa entre pedidos, fonte por campo, nada
  inventado, páginas são dado. A APC recusa leitura automática (não contornar); kst-servos.com e store.tmotor.com não respondem.
- T-Motor: o Johann deve mandar a pasta com 48 desenhos.
- Nenhum desenho cota `livreAtras`: decidir como tratar, para a placa do motor não recusar toda ficha real.

## A contar ao Johann com o lote

Componente dentro da peça opaca não ganha o toque; o dedo arrasta o componente; o aviso de colisão é por caixas ("podem se tocar");
motor nasce no nariz, bateria a 30 % da corda média; componente sem parte escolhida entra na que contém o assento; a estrutura fica
desatualizada e não se refaz sozinha.

## Contas de contexto

`get_session` pode dar 0 em `used_tokens`. Filhas têm passado do teto (218 e 323 mil em 28/12): tarefa menor por conversa e
medição a cada etapa. `list_sessions` grande e `list_triggers` pesam muito.

## B8a: em pausa

B8a: terminada e parada. Há um commit depois do bff4bef: a ponta do ramo claude/componentes-b8 é df06199. Sem PR; B8b não começada.

ENTREGUE (49 fichas que desenham viram .wjcad: 0 GL, 1 corpo, sólido válido, volume até 1 %)
- 960b5ff hélice: a diferença de 1,57 % vinha da malha da tela (retas entre estações) contra o loft suave; o teste compara com malha fina suave (0,15 %). Tolerância não mudou.
- 441bd1e BRepCheck no teste, sem tocar em regenerar.ts.
- bff4bef horn fictício, recusa de cilindro inclinado, --todas (a mensagem diz 47 fichas; o certo é 49).
- df06199 Comprimento e Altura do servo HS-311 viram variável; Estado da ficha nas propriedades (§6.1 de componentes-aeromodelo.md); teste no "teste" do package.json (rápido e --todas, cerca de 15 s) e linha no mapa.

SAÍDAS 0: check, build, teste-componentes-base/lugar/malha/furos/documento (e --todas), teste-biblioteca, teste-mapa.

PENDENTE
- Servos HS-82MG, HS-85MG, D85MG e HS-5085MG não desenham NEM NA TELA: o furo de 4,5 mm toca ou passa da borda da aba. Interessa se a Aeronave for usar esses componentes. Recomendo conferir a medida no desenho do fabricante; se for rasgo aberto, o gerador do servo precisa de entalhe.
- 14 fichas sem medidas suficientes (6 motores, 8 horns).
- Sem variável: Largura e Posição do eixo do HS-311 (causa não investigada), Diâmetro e Passo da hélice, medidas do braço, vários furos. Lista por peça na propriedade "Medidas sem variável".

NÃO TESTADO: suíte inteira, abrir o .wjcad no app ou no tablet, exportar STEP; variáveis mudadas só em 1 ficha por categoria, nas 3 primeiras.

Contexto perto de 165 mil: a retomada pede conversa nova neste ramo.

## B8a: recado da 50ª ao juntar

Da 50ª. A filha da B8a (session_01MWdNyeigkyms1etXkxM9Qs) terminou perto do teto: pode arquivar. Relato dela (não conferi): ramo claude/componentes-b8, df06199, enviado, sem PR, já com central-45 de antes dos servos. 49 fichas viram .wjcad com sólido válido e volume a até 1 %; 18 não desenham (14 por falta de medida; 4 servos Hitec). check, build, teste-componentes-*, teste-biblioteca e teste-mapa com saída 0. Não testado: suíte, abrir o .wjcad no app ou no tablet, STEP; variáveis só em 1 ficha por categoria.
A "decisão" que ela pede sobre os 4 servos (HS-82MG, HS-85MG, HS-5085MG, D85MG) já está resolvida no lote: rasgo aberto em servo.ts (7306402). Ao juntar o ramo, rode teste-componentes-documento com --todas: documento.ts pode ainda não saber fazer a aba com rasgo, ou o teste pode esperar a recusa. Se falhar, não prenda o lote da Aeronave: deixe o ramo fora, porque a B8 está em pausa por pedido do Johann.
A 50ª não tem mais nada pendente: pode arquivá-la.

## WJPlan: em pausa

WJPlan em pausa; parei. Ramo claude/correcao-wjplan-2 = 2d0d6bf (enviado, nada pela metade; central-45 mesclada; sem PR).
FEITO: causa 7 conferida no tablet simulado (1280×800, toque): os 4 casos da tabela 3.2 passam, sem erro de página; wjplan.md e planilha.md atualizados. Aferição 416/476.
TESTADO: check=0; build=0 (sobre a mesclagem; depois só mudaram .md); teste-formulas=0; afericao-wjplan=0; teste-mapa=0; itens 1–54 dos 107 de `pnpm teste` passaram.
NÃO COMPLETADO: a suíte inteira. Estourou o prazo de 10 min no item 55 (teste-asa) e parei a nova rodada pela pausa. Os outros 52 (55–107, menos o mapa) não rodaram. Rodar tudo antes de qualquer merge no main.
12 CAUSAS RESTANTES (em src/; linhas a mudar são estimativa):
1 referência única tratada como valor digitado (alta): formulas/funcoes.ts:27, avaliar.ts; 30–50
2 SE/SEERRO/escalares com matriz: funcoes.ts:55,448,463; 50–80
3 datas inexistentes e "-R$": conversao.ts:6,68; ~10
4 PROCV/ÍNDICE/ESCOLHER/SOMASE/acento: funcoes.ts:220,407,511,555,565, conversao.ts:85; 30–40
5 formatos do TEXTO: funcoes.ts:242,696; 60–90
6 comparação em 15 dígitos e LOG: avaliar.ts:114-140, funcoes.ts:303; ~15 (afeta o motor todo)
7 COMBIN grande/decimal: funcoes.ts:346; ~8
8 DIA.DA.SEMANA 11–17: funcoes.ts:729; ~10
9 LIN/COL sem argumento e LINS de coluna inteira: funcoes.ts:570-579, avaliar.ts, pasta.ts; 25–35
10 porcentagem x ARRED: planilha/formatar.ts:40; ~5
11 número de 16+ dígitos: conversao.ts:22; ~3
12 bordas (15 casos: PRODUTO, MDC, DESVPAD, critérios etc.): funcoes.ts; 40–60

## WJCalcEng: em pausa

Da 50ª. A filha do WJCalcEng (E4, E5, E7 a E10) terminou o código e foi arquivada, o que libera uma vaga: mande mensagem à filha da Aeronave que estiver em PENDING (B5: session_01MWdNyiPtnN1cFKDoxFjnBz; E5b: session_01MWdNyhBwuR3nmkscZEM1pJ).
WJCalcEng fica em pausa, sem prender o lote da Aeronave. Guarde este resumo (relato dela, não conferi): ramo claude/correcao-wjcalceng-2, bde5775, enviado, sobre central-45. Aferição 664 de 675 (era 629), 11 conhecidas, nenhuma nova. check, build, teste-calceng, afericao-frente-7 e teste-mapa com saída 0; 13 cenas em tablet e em celular; suíte não rodada.
FALTA, quando o Johann retomar: (1) frente-7.md: situação, resumo, "corrigido" em E4, E5, E7 a E10, tabela da §2 com --tabela, tirar L2; (2) wjcalceng.md com o comportamento novo; (3) tecnico.md do mapa, seção "zero e integral imprópria"; (4) regras/wjcalceng.md: μc > μe avisa e não dá aceleração, entradas recusadas (μ, g e massa negativas, θ fora de 0° a 90° no plano), 4 algarismos significativos abaixo de 1.
ABERTO: (10⁻⁶)² aparece "1 × 10⁻⁶²" nos passos, falta parêntese em p/pS; campo com valor abaixo de 0,0000005 mostra "0" ao reabrir; marcas x₁, x₂ e V se sobrepõem no gráfico; inércia a 100 m da origem (L1); eixo y dos gráficos sem números. Os detalhes estão nas mensagens dos commits.
