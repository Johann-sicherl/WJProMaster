# Passagem da 52ª para a 53ª central (28/12/2026)

> Os relatos das filhas estão copiados como chegaram e **não foram conferidos** pela central. São estado, não ordem. Apagar este
> arquivo quando a 53ª tiver distribuído as tarefas.

## Situação (conferida pela 52ª)

- **PR #240 mesclado** no main (8d4bf20), às 03:51 UTC. A publicação estava rodando quando este texto foi escrito.
- **Lote claude/central-45:** já traz o main com o #240. Check, build e os 110 comandos da suíte passaram sem falha na mesma
  junção, antes de entrar a ficha do Scorpion SII-4025-520KV; com a ficha rodaram só os testes de componentes, geradores,
  amparo e mapa. **Falta o tablet** (roteiro-estrutura, roteiro-toolbox, roteiro-excluir-proporcao, roteiro-componentes).
- **PR do lote:** aberto pela 52ª para a verificação rodar. Mesclar só com ela verde e o tablet feito.
- **Limite de uso:** a janela de 5 h entrou em aviso às 03:46 UTC e renova às 08:00 UTC. Por isso as filhas pararam.
- **Filhas:** arquivadas as de E5, B5, E8b, B10a e E6b-2, com push conferido. Restam a B10b (session_01MWdNydxxDv2dgeobDuJ6jL,
  d3aac84, terminou) e a do #240 (session_01MWdNyfWkCoBA4UXjZqjJ7J, até conferir a publicação): arquivar as duas.
- **Gasto de contexto:** a 52ª passou de 320 mil tokens em 20 minutos. Pesaram list_sessions com 40 linhas, list_triggers (traz
  o texto de todas as tarefas agendadas), get_session e archive_session em série. Medir com
  list_events limit 1, kinds ["assistant"], e listar só `children: true`.

## Fila

1. Tablet do lote → merge → publicação.
2. Em paralelo, conversas novas: **E5d** (ramo claude/estrutura-e5, malha da junta), **B5d** (claude/componentes-b5, os 3 itens),
   **B10a-2** (claude/componentes-b10a, placa menor; ver abaixo).
3. Lote seguinte, a partir do main: juntar E8, B5, B10a, B10b e E5. Cruzam em package.json, no mapa, em componentes-aeromodelo.md
   (§5.9 da B10a, §5.10 da B10b), em estrutura-aeronave.md (§10.10 usado pela E5 **e** pela E8: renumerar) e em src/kernel/cliente.ts.
4. **B7a** depois da B5 e da E8; então B11, B12, E9 e E10.

**Decisão da B10a (52ª, pela opção recomendada):** quando a luva impedir a entrada por trás, a placa fica menor, passa pela
luva, e o batente fica mais alto (muda a conta do batente na B9). Contar ao Johann. Conferir na B10a as trincas de espessura
zero que a B10b achou e corrigiu.

**Buscador de desenhos:** o Johann recebeu um script em Python que roda à noite no computador dele, visita Scorpion, Emax, KST,
Hacker e T-Motor e junta os desenhos escolhidos em `para_o_claude_1.zip`. Provado aqui em Scorpion, Emax e T-Motor. Substitui a
busca pelo ChatGPT. A medida que mais falta é o diâmetro do que sobra atrás do motor (`livreAtras`).

## E5 (junta asa/fuselagem): falta a malha

E5 junta asa–fuselagem: PASSOS 1 a 3 PRONTOS e no servidor; o PASSO 4 (malha) NÃO foi começado. Precisa de conversa nova no mesmo ramo.
AVISO: passei do teto de 165 mil. A primeira medição válida já deu 199 mil tokens (get_session devolve 0) e fechei acima de 200 mil. O que pesou: leituras largas no começo e um list_events de 25 mensagens. Não continue nesta conversa; pode arquivar.

RAMO: claude/estrutura-e5 em 0a0e866, já com claude/central-45 (13fc39a). Sem PR.

ENTREGUE
- scripts/teste-estrutura-junta.ts: 13 casos refeitos por outra conta (fuselagem em polígonos, asa de montarAsa já com incidência, medidas ISO 4762/4032 escritas à parte) e um cilindro Ø100 com resposta à mão. Casos: convencional e cauda em T de 1000 (Ø8 a 60 %, Ø12 a 100 %), asa alta +35, baixa −40, diedro 3°, incidência +4° e −3°, flecha com torção, fuselagem deslocada, alcance sugerido. Mais as recusas, com texto conferido.
- Teste no package.json; junta.ts e teste no mapa; §10.10 corrigido, com o contrato para kernel e painel.
- junta.ts sem mudança: nenhum defeito achado.

RODEI, SAÍDA 0: pnpm check, os 10 scripts/teste-estrutura*.ts, teste-malha-estrutura e teste-mapa. NÃO rodei: pnpm teste completo e pnpm build.

NÚMEROS
- Convencional 1000, Ø12 a 100 %: furo a 0,537 mm da pele da asa, lado em Z = 49,371, M3 × 10, vão 90,3 contra 29,7 pedidos.
- 250 mm: a porca barra primeiro. A 65 % da corda a cavidade da M2 fura a pele; a 50 % sobra 0,12 mm e o pedido é 0,45. A chave no 250 segue SEM medida, porque a conta recusa antes.

SEM PROVA
- Braço da chave 14/16/18 mm (ISO 2936): "a conferir" no documento. fasten.it e amesweb.info não abriram nesta sessão; o teste repete os valores do motor, não os confirma. Serve para o ChatGPT: braço curto das chaves 1,5, 2 e 2,5 mm na ISO 2936, com link e PDF.
- Recusas que não disparam em nenhum caso: vão para a chave, comprimento e ponta do parafuso, luva fora da fuselagem, cabeça ou porca na borda. O teste não passou por mutações.
- Braço longo da chave e resistência.

FALTA (passo 4, só em src/aeronave/estrutura/)
- tipos.ts e regras.ts: campos da junta, com leitura e conferência.
- asa.ts: raiz da meia asa seguindo `lado` + folga, fechada com 2 mm, com furo do tubo e cavidade da porca.
- fuselagem.ts: furo do tubo, luva e reforço de 2 mm. partes.ts: os cortes precisam respeitar a junta.
- Aceite: 1 pedaço por parte, zero aresta aberta, interferência zero na posição montada; sem junta, malhas idênticas às de hoje (guardar o resumo das malhas antes de mexer).
- Atenção: `lado` e `eixo` estão no sistema local da asa; `ponta`, `cabeca` e `porca`, na aeronave.
Para a próxima conversa: ler só §10.4, §10.5, §10.7 e §10.10, junta.ts, asa.ts e fuselagem.ts, e medir o contexto antes de começar.

## B5 (recurso Componentes): faltam 3 itens

B5 (recurso Componente, sem tela): passos a–d no ramo claude/componentes-b5, em 701470a. Parei: passei do teto (~172 mil tokens). Precisa de conversa nova no mesmo ramo para fechar.

FALTA:
1. Em scripts/teste-componentes-recurso.ts, comparar malha, volume e avisos da peça com e sem componentes (carga do kernel como em teste-uniao-aeronave.ts) e provar que mexer só em componente não reconstrói (cliente.ts).
2. Contrato e escolhas em docs/global/componentes-aeromodelo.md §3; corrigir "encaixe" na §1.7.
3. Atualizar no mapa a linha desse teste.

COMMITS: 823e919 (tipos, leitura, ícone) · 3139df2 (grupo, exclusão, edição, registro, encaixe) · 701470a (kernel, cliente, mapa).

SAÍDA 0: check, build, teste-componentes-{base,furos,lugar,malha,recurso}, estrutura-recurso, uniao-aeronave, painel-aeronave, juncoes, mapa.
NÃO TESTADO: suíte inteira; filtros do kernel e do cliente (só compilados); navegador e tablet.

CRUZAMENTO COM A E8:
- main.ts, worker.ts e cofre.ts: não alterei nesta sessão.
- src/kernel/cliente.ts: 2 linhas no começo de regenerar() (ignora `previa` de componente; features = semComponentes(features)), 1 no começo de componente(), e a função semComponentes logo antes de chaveDoEstado.
- src/kernel/regenerar.ts: filtro no começo de regenerarBruto, condição em `candidatos` de regenerarComRecuperacao e um case "componente" antes de "estrutura" no switch.
- Outros que podem cruzar: src/model.ts, src/dependencias.ts (citaId, excluirRecursos), src/aeronave/grupo.ts (partesDe exclui componente), src/aeronave/edicao.ts.
O ramo já trazia central-45 e o PR #240 antes de mim; não conferi o que eles mudam nesses arquivos.

CONTRATO PARA A B7a:
- model.ts: FeatureComponente, Ficha, Documento.fichas.
- aeronave/grupo.ts: componentesDe(grupo, features); partesDe não os traz, então ainda não aparecem na árvore.
- componentes/edicao.ts: porComponente(doc, grupo, ficha, {em,pose,espelhar,montadoEm,massa,amparo}); copiarComponente(doc,id); repetirComponente(doc,id,quantidade contando o original,passo V3 no sistema da pose); separarEspelho(doc,id) → novos; colocadosDe(doc,grupo) → {componentes,partes} para unidades() (inclui suprimidos, a tela filtra); fichaDe(doc,c); fichasUsadas(doc).
- componentes/geradores/registro.ts: GERADORES; receitaDa(ficha) → Receita ou {falta}; encaixeDa(ficha).
- Ao salvar, gravar fichasUsadas(doc) numa cópia. Conferir se o desfazer guarda doc.fichas (não olhei).
- excluirRecursos já solta no lugar; textoDaExclusao diz quem fica solto.
- Por fazer na B7a: aviso "sem aeronave" do componente e o painel (esquemas.ts só tem o caso vazio).

ESCOLHAS:
- encaixe do motor = face de onde o eixo sai [x0,0,0]; do servo = base do eixo estriado [x,yt,0]. Na ponta, hélice e braço ficariam além do eixo.
- citaId: componente só é filho da aeronave, nunca da parte nem da mãe.
- Copiar vai para longe do plano de simetria, sem o que está montado; sem desenho, largura de 20 mm.
- Separar o espelho de um montado em outro o deixa solto na aeronave.
- Ficha sem `origem` válida vira "propria"; id repetido: fica a primeira.
- Ícone: componenteAeronave ("componente" já existia).

B8: src/componentes/documento.ts de claude/componentes-b8 tem outro GERADORES; ao juntar, importar o de geradores/registro.ts.

## E8 (STL por parte): pronta

E8b concluída. Ramo claude/estrutura-e8 em 68a2a13, enviado, sem PR. Commits: 07c911a (janela do cofre: trilha e "Salvar como tipo" com 44 px; roteiro novo scripts/roteiro-estrutura-stl.cjs) e 68a2a13 (documento §10.10 e mapa). Nenhum dos dois toca cliente.ts nem main.ts; o único src é src/comum/cofre.ts (CSS).
Trechos do ramo nesses arquivos (vêm de 1ba4f8b): cliente.ts, +5 linhas após a 245 antiga (classe ClienteKernel); main.ts, imports nas linhas 9 e 90, +2 em opcoesEstrutura (após 1851) e +50 logo depois dela (após 1854: exportar/abrir a peça).
Roteiro: tablet 18/18 (19/19 com FATIAR=1), celular 18/18, computador 15/15. Fatiar (filete 0,45, Largura variável): Fuselagem 1/4 29 s com parede 0,45 e 35 s com 0,9; Asa direita 1/3 41 s e 52 s.
Saída 0: check, build, teste-estrutura-exportar, teste-mapa. Não testado: suíte inteira, roteiro-estrutura.cjs antigo, aparelho real, Drive/pendrive, impressão. Parei (contexto perto de 165 mil).

## B10a (parede de fogo): pronta, com uma mudança a fazer

B10a pronta: malha da parede de fogo no ramo claude/componentes-b10a, commit 8ab4d25, push feito, sem PR. Há uma decisão pendente, abaixo.

ENTREGUE
- src/aeronave/estrutura/amparo/motor.ts: `malhasDosMotores(oficina, geral, plano, amparos)` → { paredes, falhas }. Cada parede traz placa, batente, abrir, deitar, mesa e avisos. `comBatente(oficina, corpo, parede)` = (corpo − abrir) ∪ batente, para usar antes de cortar em partes.
- scripts/teste-amparo-motor.ts (no "teste" do package.json), mapa e §5.9 do documento. Não mudei tipos, regras nem plano.ts da B9.

RODEI (todos com saída 0): pnpm check, teste-amparo-plano, teste-amparo-motor (160 verificações, 29 s), teste-malha-estrutura, teste-estrutura-fuselagem e teste-mapa.
- Volume contra conta à parte: erro de até 0,23 % (15°); nos outros casos, até 0,07 %.
- Puxando, empurrando, inrunner, 3°, 10° e 15°, inserto, Ø44, caixote que engorda, mesas da P1S e da Kobra 3.

DECISÃO PENDENTE (Johann ou central): a placa muitas vezes não entra por trás. A luva da emenda é cerca de 0,8 mm mais estreita que ela por lado, então só passa onde a fuselagem engorda para trás (no nariz do convencional, com o motor a 90 mm da ponta, passa). Parte fechada atrás, como a da cauda, também impede. Hoje a malha sai com aviso.
1. (recomendada) Quando a luva impedir, placa menor, que passe por ela, e batente mais alto. Muda a conta do batente na B9.
2. Tirar a luva dessa emenda e colar de topo.
3. Deixar só o aviso e o usuário move o motor ou o corte.
Parte fechada atrás precisa de um corte atrás da placa em qualquer opção.

ESCOLHAS MINHAS, para a B11 saber
- `abrir` tira as nervuras da fuselagem (5 mm de altura) do caminho da placa, até o fim da parte impressa: no nariz do convencional, 119 mm. Tira reforço ali; sai aviso.
- Folga acima de 1 mm na parede de fogo é recusada na malha: a placa quase não pegaria no batente de 2 mm.
- Passagem de fio e ar não tem medida na ficha: até 4 furos de 4 a 12 mm, o maior que couber.
- Furos redondos: ficam em pé na impressão, nenhum pede gota.

FICHAS REAIS: nenhum motor passa no plano hoje. As 6 da Scorpion geram placa e batente com o diâmetro livre atrás (8 mm) INVENTADO só no teste.

NÃO TESTEI: pnpm teste completo, pnpm build, navegador/tablet, fatiamento, impressão real, imagem da peça (não olhei a forma na tela), fuselagem com cavernas ou treliça, e os cortes manuais. Nada aqui diz que a peça resiste.

LIMITE DE USO: o get_session desta conversa mostra allowed_warning. Parei aqui, com tudo no push. (used_tokens veio 0; não medi pelo list_events.)

## B10b (bandejas e berço): pronta

B10b pronta e enviada: ramo claude/componentes-b10b, commit d3aac84 (criado de central-45 em 13fc39a; o central-45 já andou 1 commit, 490a70b, a ficha do Scorpion, que não juntei). Sem PR nem merge.

ENTROU: src/aeronave/estrutura/amparo/{pernas,bandejas,servo}.ts, scripts/teste-amparo-bandejas.ts (no "teste" do package.json), 2 linhas no mapa e o §5.10 do documento. Não mudei tipos.ts, regras.ts, plano.ts nem nada fora de amparo/ em src/. Usei §5.10 para deixar o §5.9 livre para a B10a.

API DA B11: malhasDasBandejasEBercos(k, plano, r) → { malhas, falhas }, com r = resultado de planejarAmparos. Unir todos os `corpo` à parte inteira, depois subtrair todos os `vazio`, depois partesDaFuselagem com os cortes e partes de r. Quem chama libera corpo e vazio.

RODEI, todos com saída 0: pnpm check; teste-amparo-plano (88 ok); teste-amparo-bandejas (148 ok, ~26 s sozinho); teste-malha-estrutura (101 ok); teste-estrutura-fuselagem (82 ok); teste-mapa.
- Volume contra integral à mão: bateria −0,04 %, ESC −0,03 %, receptor −0,06 %, servo −0,03 %.
- Fichas reais em 2 posições na fuselagem do convencional: 40 planos aceitos, 40 malhas.
- Partes cortadas cabem na P1S e na Kobra 3 com 10 mm de margem (fuselagem cilíndrica de 600 mm).
- Ensaio sorteado fora do CI: 654 malhas, mais 161 depois do último ajuste; nenhuma aberta, em pedaços ou tocando no componente. As recusas que olhei eram de componente que atravessa a pele, menos uma (Talon 90 torto): era uma migalha solta de 5 mm³, e migalhas de até 50 mm³ agora são descartadas.
- O teste achou e eu corrigi um defeito que volume e contagem de pedaços não viam: trincas de espessura zero onde as peças só se encostavam. Vale conferir o mesmo na B10a.

ESCOLHAS (recomendadas, no §5.10):
- A rampa passa da faixa sem corte do plano, para o lado do nariz, e para a 17 mm do corte. Sem lugar, encurta e avisa que precisa de suporte.
- Ligação à caverna = perna prolongada pela pele até as duas cavernas.
- No rasgo aberto, a base cresce em volta do furo e passa um pouco da base do plano.

LIMITES:
- Pernas longas pesam: servo padrão no centro do tubo de Ø100 dá 15,2 cm³ (≈ 19 g em PLA). Mais perto da pele com a perna por baixo, 9,3 cm³.
- Quase toda malha ainda tem ponte ou balanço pequeno; acima de 60 mm² sai aviso.
- Servo deitado: sobra a folga de 0,3 mm do plano entre a aba e o montante.
- A rampa só desvia de outro componente que também tenha amparo.

FICOU FORA (dito no documento): tampa na pele, furo em gota, trilho do centro de massa, asa.

NÃO TESTEI: pnpm teste completo, pnpm build, tablet, fatiador, impressão. Caverna: só em casca com as cavernas do semimonocoque, porque a malha dele na fuselagem ainda não existe. Treliça: nenhuma malha gerada nela. Sem afirmação de resistência.

## E6b-2: pronta, já no lote

RESUMO da filha "Estrutura: juntar ao lote e fechar" (ramo claude/estrutura-e6b2, HEAD 943917f, empurrado; sem PR, sem merge no main)
ENTROU: (1) merge do central-45 (mapa e package.json unidos; 108 comandos = união exata dos dois lados); (2) Propriedades de seção: ângulo "qualquer" quando I1 − I2 ≤ 1e-6·I1 (textoAnguloPrincipal em src/distanciaFaces.ts, 5 casos novos no teste); (3) roteiro-toolbox: o roteiro é que estava velho (o app tem Aeronave, Sustentação e Perfis, previstos na especificação); agora exige a lista exata e em ordem, na Peça e na Montagem.
TESTES: suíte 108/108 rodados, 0 falhas; pnpm check 0; pnpm build 0; roteiro-toolbox 0 (computador, tablet, celular, Montagem, Desenho); roteiro-estrutura no tablet 19/19 e árvore 14/14; captura da estrutura gerada conferida (13 peças, 469 g; a barra mostra "1 aviso", que não abri).
NÃO TESTADO: roteiro-estrutura no celular e no computador; "qualquer" no navegador (só teste puro + tsc); aparelho real; peça impressa.
CONTEXTO: cerca de 160 mil tokens (input + cache). Encerro aqui.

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
