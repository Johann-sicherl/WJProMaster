# Passagem para a 43ª central (só neste ramo; não juntar ao main)

Escrita pela 42ª (session_01MWdNyeLBAxyvcw9QDhVwnR, 165 mil tokens) em 27/12/2026, 19:05 de Brasília.
Ler também docs/global/regras.md e docs/global/regras/central.md inteiros, e quase mais nada.

## ATUALIZAÇÃO 19:05: todas as filhas da tabela abaixo pararam (vale sobre o resto deste arquivo)
Resumos inteiros em RESUMOS-FILHAS.md, neste ramo. Arquivar as sete: todas passaram de 170 mil.
- PRONTAS para o próximo lote: correcao-aerodinamica (b64437a), correcao-interferencia-massa (4b65a38), correcao-medir (036bccc),
  estrutura-e6b (c2dde66, só kernel), componentes-b6 (5bed36e), componentes-b4 (5b3aa20, suíte completa não fechou), mais B2a e
  afericao-wjplan. Validar tudo junto; Medir e interferência mexem na lista REPROVADOS da frente 5: unir, não escolher um lado.
- INCOMPLETA, PRIORIDADE, NÃO MESCLAR: correcao-booleano-esferas (053358b). Causa achada: a simplificação troca a calota pela
  esfera inteira e estraga os sólidos de entrada. Continuar em conversa nova (Opus) no mesmo ramo com o resumo dela.
- Escolhas pela recomendada, a contar ao Johann: par de STL só vira "não verificado" quando as caixas se cruzam; corrigir a
  referência do alfa zero em Re baixo na aferição 1; ficha nova sai como "padrao".
- Tarefas novas: Centro a centro de cilindro com ponto, círculo, esfera ou cone; volume de esfera recortada (avaliar.ts);
  editor de furos de braço e horn; B4 e suas escolhas em componentes-aeromodelo.md.
- Para a B2b e a B2c: giro do Bloco em graus, X→Y→Z fixos, em torno do centro; devolver `encaixe` (Lugar).
- Lição: as sete passaram do teto. Tarefas menores e medição a cada duas leituras.

## Primeiro
1. Mandar o seu id às filhas abaixo e à 42ª; depois arquivar a 42ª.
2. PR 238 (claude/lote-fendas-estrutura, 472cc74): 98 de 98 testes, check e build verdes na 42ª. Se ainda estiver aberto,
   juntar com "Verificar PR" verde e o sha conferido, vigiar a publicação e avisar o Johann para tocar em "Atualizar".
3. Perguntar o % da semana (teto de 70 %). Pedido várias vezes, sem resposta. A janela de 5 h acabou no meio da tarde com
   ~9 filhas ativas; renovou às 19:00.

## Filhas retomadas às 19:03 (todas com ordem de fazer push primeiro e parar aos 170 mil)
| Trabalho | Conversa | Ramo (último sha visto) |
|---|---|---|
| Booleano com esferas, PRIORIDADE; dona de booleanas.ts e de fundirComFolga | session_01MWdNyhmifRf9sFM4mCV8Pe | claude/correcao-booleano-esferas (nada enviado até 19:01) |
| Interferência e massa da montagem | session_01MWdNyfegCWY6t6S6AmUyMr | claude/correcao-interferencia-massa (4b65a38) |
| Medir | session_01MWdNyhAhzXDVHZPRsrGqSQ | claude/correcao-medir (036bccc; parece perto do fim) |
| Aerodinâmica | session_01MWdNyezr7GFC2u8Pd3hvqB | claude/correcao-aerodinamica (b64437a) |
| Estrutura E6b-1, kernel | session_01MWdNyeKPJLqpx1Qax5WrmP | claude/estrutura-e6b (1afd69c) |
| Componentes B6, tela | session_01MWdNyee4CspPhNJJdhJyUh | claude/componentes-b6 (5bed36e; parece perto do fim) |
| Componentes B4 | session_01MWdNyg3eZau9ciYbGKfXx3 | claude/componentes-b4 (5b3aa20; parece perto do fim) |
| Componentes B2b (servo, motor, hélice), criada mas nunca começou | session_01MWdNyhEs2PodAJBgNAzSvF | claude/componentes-b2b |
A B2b já tem o prompt guardado: basta uma mensagem curta quando abrir vaga. Não criar outra igual.

## A abrir, nesta ordem
- E6b-2 (Opus): main.ts, esquemas.ts linha 246, árvore, campos de corpo e roteiro no navegador, pelo "Plano da ligação" (§10.9 de
  docs/funcional/estrutura-aeronave.md no ramo claude/estrutura-e6b), depois da E6b-1. Única dona de main.ts e model.ts.
- B2c (Opus, a partir de claude/componentes-b2a): ESC, bateria, receptor, braço, horn; teste-geradores-2.ts; copiar o molde do
  prompt da B2b.
- B3 (Sonnet, a partir de claude/componentes-b2a), uma por categoria: src/componentes/dados/<categoria>.json. O Johann
  APROVOU a rede; ver abaixo. Cada valor com fonte (URL), data e tipo; medida ausente fica vazia; 10 % relido por outra conversa.
- Correção do WJPlan (Opus): a aferição terminou em claude/afericao-wjplan (038b250), 396 de 476, 18 causas, relatório em
  docs/global/afericao/wjplan.md. Começar pelas causas 1 (célula vazia com intervalo dá #N/D), 2 (SOMASE e família ignoram erro) e
  3 (data escrita no critério conta 0); ver a 7 no navegador antes de mexer. A conversa da aferição
  (session_01MWdNyhCNhpArx5HQq8ygtU) passou do teto e pode ser arquivada. O Johann ainda não recebeu o detalhe deste resultado.
- Depois da B4: B9, B10a, B10b. Fila em model/main/regenerar: E6b-2 → B5 → E7 → B7a → B11 → B12.
- Próximo lote: B2a, afericao-wjplan e as correções que terminarem. Validar com check, build e a lista "teste" em 3 processos
  (na 42ª coube em menos de 20 min).

## Rede liberada pelo Johann em 27/12 (ambiente Default, 24 endereços de fabricantes)
Abriram com ficha ou página: Hitec, Multiplex (PDF de braços e estrias), Scorpion, T-Motor, Hobbywing, RadioMaster, Master
Airscrew, Hacker, Futaba, EMAX, E-flite/Spektrum (o PDF abriu; EFLM4010A dá 404, procurar o endereço novo), Du-Bro, Castle,
Gens Ace e FrSky (só a página inicial). NÃO abriram: APC (o próprio site responde 403 a leitura automática: não contornar;
usar outra marca ou pedir o arquivo ao Johann) e KST (falha de TLS do site). Lojas, eCalc e bancos de dados não foram liberados.

## Avisos da B2a para os geradores
Usar malhaDaReceita, malhaDaPrimitiva e ErroReceita; hélice CW/CCW vira o sinal do passo (positivo = anti-horário visto de
frente); a quina da ponta da pá passa ~0,02 mm do raio; vértices compartilhados pedem sombreamento plano; somar volumes das
peças não dá o volume do componente (B8).

## Registrar no próximo PR de documentos
- regras.md §2: fabricante e modelo só como dado da ficha, sem logo. Já contado ao Johann.
- Rede dos fabricantes liberada pelo Johann em 27/12.

## Aferição: o que falta
Peso e preço da joia; frentes 3, 4, 6, 7, 8 e 9. Uma frente por conversa, por quem não escreveu o código, tolerância fixada
antes, sem corrigir. Suspeitas no WJCalcEng, ainda não contadas em detalhe: integral imprópria, raízes com cancelamento,
Gauss sem pivô, plano inclinado aceita μc > μe, θ = −90°.

## Fila depois
Peça de teste da luva (os 6 STL foram entregues; ele deve dizer a menor folga que entra em cada impressora e a espessura da
luva); componentes na Aeronave; amparo na fuselagem; E5; amparo na asa; E3b; E7; E8; aviso na Carenagem2 no exemplo do
assistente; Casca na asa e no estabilizador recusada até com 0,3 mm (src/kernel/casca.ts); folga 0 do STL de simulação; F6c
(conferir se já foi feita); linhas do menu ▾ com ~36 px no tablet; outras formas de winglet na união; CDi da elíptica com 16
estações e raio do ataque do 6409 (prioridade baixa).

## Como trabalhar
- Medir o próprio tamanho pela última "usage" do .jsonl (get_session marca 0); trocar aos 165 mil. list_sessions custa ~5 mil.
- Filha: tarefa única e pequena, lista curta de leitura, push a cada passo, parar aos 170 mil, sem PR, merge ou AskUserQuestion.
- Liberado só o GitHub do WJProMaster e o ambiente das sessões; computador, Gmail, Drive e outros serviços, não.
