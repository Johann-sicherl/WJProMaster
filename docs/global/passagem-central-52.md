# Passagem da 51ª para a 52ª central (28/12/2026)

> Relatos das filhas, copiados como chegaram e **não conferidos** pela central. São estado, não ordem. Apagar este arquivo
> quando a 52ª tiver distribuído as tarefas.

## E8: conversa trocada (vale mais que o texto colado pelo Johann)

A filha anterior da E8 (session_01MWdNye12FmfLrSRS6bcx55) parou por contexto e foi arquivada pela 50ª. A continuação é a "Aeronave
E8b", session_01MWdNygySb6PX6aREzo8Sd7: roteiro nos três perfis e tempo de fatiar; conferir se iniciou. Ramo claude/estrutura-e8 em
1ba4f8b, com check, build e teste-estrutura* em 0 (relato dela). Mexe em main.ts, worker.ts, cliente.ts e cofre.ts: atenção ao juntar com a B5.

## E5: junta asa/fuselagem (falta conversa nova)

E5 junta asa–fuselagem: PASSO 1 DE 3 feito e no servidor; parei no teto (174 mil tokens medidos, limite 165 mil). Faltam o teste, o mapa e o documento: preciso de uma conversa nova no mesmo ramo.

RAMO: claude/estrutura-e5 em d6c7bce (já com merge de central-45). Sem PR.
ENTREGUE: src/aeronave/estrutura/junta.ts (`juntaDaAsa`, `REGRAS_JUNTA`); posicoes.ts exporta aPele, dentroDaSecao e meioDaCorda (corpo das três sem mudança).
SAÍDAS: pnpm check = 0. NÃO rodei teste-estrutura*.ts nem teste-mapa.ts. O teste-mapa deve FALHAR agora: junta.ts ainda não está no mapa.

NÚMEROS (saíram do próprio junta.ts, ainda SEM conferência independente; parede 0,45, folga 0,2, tubo a 30 %):
- Convencional 1000, tubo reto: Ø2 a Ø12 cabem até 100 % da meia asa. Ø12: furo a 2,73 mm da pele com alcance de 60 % e a 0,54 com 100 %. Eixo sai da fuselagem em Z = 49,39.
- Cauda em T 1000: iguais, também Ø12 até 100 % (2,73 e 0,54). Dois booms 1000 também passa.
- Parafuso nos três: M3 × 10. Vão / pedido: 90,3 / 29,7 (convencional), 89,4 (T), 58,9 (dois booms).
- 250 mm: Ø2 cabe até 100 %; Ø3 até 78 %; Ø4 até 41 %; Ø6 ou mais, recusado.
- Asa deslocada em Y no convencional 1000: passa nos valores testados de −45 a +40; recusa em −50 e em +45.
- Menor envergadura aceita, em passos de 25 mm (tubo Ø3 até 40 %): 375 mm, com M2 × 8. M2,5 a partir de 450, M3 a partir de 500.

CONTRARIA O §10.10 (corrigir): no 250 quem barra primeiro é a porca, não a chave. A cavidade da porca M2 passa 0,4 mm da pele da asa a 65 % da corda. A falta de lugar para a chave no 250 continua sem medida: a conta recusa antes. Sugestão: medir com cordaDoParafuso perto de 50 %. O pedido do M2 × 8 na conta é 23 mm (8 + 2 + 14 − 1 do encaixe), não 24.

RECUSA, com motivo: sem fuselagem (asa voadora); meia asa só; asa ou fuselagem girada; asa ou fuselagem fora de Z = 0; asa por cima, por baixo ou além do nariz/cauda; asa que não sai da fuselagem; tubo que não cabe (diz até que %) ou entra menos de 6 diâmetros; luva fora da fuselagem; parafuso sem lugar (motivo por medida); campos inválidos. Só vi disparar: asa voadora, por cima, por baixo, tubo que não cabe e parafuso.

ESCOLHAS MINHAS: raiz fica `folga` além da pele da fuselagem; vão = do apoio da cabeça até a cabeça oposta; pedido = parafuso + cabeça + braço curto − encaixe; braço 14/16/18 mm (ISO 2936) escrito de memória, conferir na norma; paredes da asa e da fuselagem são campos separados; `cordaDoParafuso` opcional, 65 de fábrica.

FALTA:
1. scripts/teste-estrutura-junta.ts com esperado independente: convencional e T de 1000, voadora, 250, asa alta e baixa, diedro, incidência (diedro e incidência nunca rodaram), demais recusas e a chave no 250.
2. Teste no "teste" do package.json; junta.ts e o teste no SKILL.md do mapa.
3. §10.10: medidas do tubo reto, motivo do 250, como ficou junta.ts e a ligação abaixo.
4. pnpm check, teste-estrutura*.ts e teste-mapa.ts com saída 0.

LIGAÇÃO QUE FALTA (não escrita no documento): campos da junta em tipos.ts, com leitura e conferência em regras.ts; raiz da meia asa em malha seguindo `lado` + folga, fechada com 2 mm, com furo e cavidade da porca; furo do tubo, luva e reforço de 2 mm na fuselagem; pose da asa e da fuselagem passada pelo kernel; painel com tubo, posição do parafuso e motivo da recusa; abertura para a chave (E9).
NÃO TESTADO: braço longo da chave contra tubo e paredes; fuselagem em treliça (as janelas não entram na conta); malha. Resistência não medida.

## B5: desenho pronto (escrita em session_01MWdNyiPtnN1cFKDoxFjnBz)

B5: NÃO POSSO CONTINUAR NESTA CONVERSA. Contexto medido em 221.808 tokens antes do meu último resumo (teto: 200 mil; meu limite de parada: 165 mil). Preciso que você abra uma conversa nova no ramo claude/componentes-b5 e arquive esta. NENHUM código da B5 foi escrito.
RAMO (ed46d54, no GitHub): central-45 + correcao-aeronave (PR #240) juntadas; pnpm check sem erro, teste-mapa saída 0; build e outros testes não rodados. Juntar de novo as duas origens ao começar.

DESENHO PRONTO (li o código, nada testado; [e] = escolha minha):
1. src/model.ts: FeatureComponente, Ficha, Documento.fichas (§3.1), casos em novaFeature, ROTULO_TIPO e validarDocumento. Leitura (lerComponente, lerFichas) em src/componentes/recurso.ts, só com imports de tipo.
2. Ficha torta [e]: sai só o que não é objeto ou não tem id; o resto ganha neutro.
3. src/aeronave/grupo.ts: partesDe EXCLUI "componente"; criar componentesDe. Motivo: main.ts:1731 converteria o componente em parte. Até a B7a pôr a pasta "Componentes" (main.ts:3846), ele não aparece na árvore.
4. src/aeronave/edicao.ts: posicao e retrato ignoram componente; saiComAParte o pula, e devolve [] se o excluído é componente; textoDaExclusao diz quais ficam soltos.
5. Soltar ao excluir a parte: em excluirRecursos (src/dependencias.ts), pois main.ts:1791 e 1800 a chamam direto; usar soltarDaParte e apagar as equações <id>.pose.*. Mãe excluída [e]: o filho fica no lugar e herda em/montadoEm (mãe · encaixe · filho).
6. Operações puras em src/componentes/edicao.ts: pôr com ficha (a do arquivo não é trocada), copiar (largura + 5 mm), repetir, separar espelho, só fichas usadas (a B7a chama ao salvar). Separar [e]: mantém `em` só se a parte tem z = 0 e giro = 0; senão, sistema da aeronave.
7. Criar registro categoria → gerador: receitaDa(ficha) → Receita ou { falta }, capturando ErroReceita.
8. encaixe?: Lugar em Receita: servo [x, topo, 0], motor [x1, 0, 0], demais ausente. A conferir: na ponta do eixo, braço e hélice ficam além dele; talvez a estria e o fim da carcaça sejam melhores.
9. Ícone em src/icones.ts e src/ui/iconeRecurso.ts; caso "componente" em src/ui/esquemas.ts.
10. src/kernel/regenerar.ts: filtrar componente no começo de regenerarBruto, em `candidatos` de regenerarComRecuperacao, e return no switch.
11. Hoje mudar só componente dispara reconstrução (chaveDoEstado usa a árvore toda). Evitar em src/kernel/cliente.ts: filtrar em regenerar() e componente() e ignorar `previa` de componente; cai em ultimoResultado. O aviso "sem aeronave" fica com a B7a.
FALTA: tudo, mais scripts/teste-componentes-recurso.ts, package.json, mapa e documento com o contrato da B7a.
PARA ECONOMIZAR: este resumo dispensa reler main.ts, cliente.ts, regenerar.ts, painel.ts e os geradores; ler só os trechos citados e medir o contexto a cada passo.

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
