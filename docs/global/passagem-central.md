# Passagem da 27ª para a 28ª central (26/12/2026, 15:15 de Brasília)

Arquivo temporário, só neste ramo (`claude/awesome-allen-u1bjhh`); não vai ao `main`. O estado envelhece: conferir antes de agir.

## Começar por aqui
1. Ler `docs/global/regras.md` e `docs/global/regras/central.md`; `regras/wjcad.md` só ao escrever pedido que dependa dele.
2. Linhagem: a 27ª foi aberta pelo Johann (profundidade 0, limite 8); a 28ª é filha dela (1) e pode abrir filhas.
3. Arquivar a 27ª (session_01MWdNyfiYc9J7fuxp3dTiBY), mandar às duas filhas o id novo e agendar as próprias conferências.
4. **Economia (lição da 27ª: nasceu com ~108 mil e chegou a 170 mil em quatro rodadas):** nunca chamar list_triggers (traz os textos
   inteiros das tarefas do Johann) nem list_sessions com limite acima de 5; list_events só com kinds ["result"] e limit 5, uma filha por
   vez; get_session traz `rate_limit_info`: ler ANTES de abrir conversa. Medir o contexto pelo último `usage` do .jsonl.

## Pedidos do Johann (textuais, 26/12)
- "Pode seguir direto até a Aeronave aparecer na Toolbox"; "pode ir até o final de tudo sem parar"; "pode seguir até o final sem parar".
- "pode subir": teto da janela de 5 h de 70 % para 90 %, só até as 15:20 de Brasília. Depois volta a 70 %.
- Prazo já dito a ele: botão entre 17:00 e 18:00; Aeronave completa (A12) entre 20:00 e 23:00. Fora da conta: winglets especiais,
  flaps com fenda, vórtices, WJFlow, OpenFOAM.
- Merge de cada PR verde (regra 6 do CLAUDE.md). Parar só no teto, em decisão que só ele pode tomar ou em falta de permissão (não contornar).
- Uso: última leitura dele ~14:20: 43 % da janela, 45 % da semana. Janela renova às 15:20; semana, às 23:00. allowed_warning = todas
  fazem push e param, e avisar o Johann. Até 5 Opus nesta rodada, em arquivos separados (regra no PR 224, contido no 225).

## Estado
- nº 219 a 225 MESCLADOS (main b76658f). Publicação 51986073283 ainda em andamento às 15:10: conferir pelo Actions.
- **PR nº 226** (F6c-3, tela "Pela missão", ramo claude/aerofolios-f6c3-tela, SHA ab30ec5c38480221e6de61022c3b4b70466b37f1), aberto; "Verificar PR"
  51986667300 em andamento às 15:10. Verde → merge com o SHA esperado. O merge cancela a publicação em curso, e a nova leva tudo.
- Arquivadas: 26ª, A7a-2b, A7a-3, A7b-2, F6c-3b. Todas marcavam `allowed_warning` da janela de 5 h.

| Filha | Conversa | Ramo | Situação |
|---|---|---|---|
| A7b-3 fechar a carenagem (Opus) | session_01MWdNyhudBDGHaq1UBT5gbZ | claude/aeronave-a7b-carenagem | aberta 15:09, INTERROMPIDA pelo aviso de limite; retomar depois das 15:20 com "continue o pedido inicial" |
| Juntar A7a-2 com A7a-3 e abrir PR (Sonnet) | session_01MWdNygZqkqXEPdwnVBhcHM | claude/aeronave-a7a2-tela | idem |

- As duas têm o pedido completo e avisam a 27ª com uma linha (SHA ou nº do PR): por isso mandar a elas o id da 28ª.
- Depois: merge do PR da A7a; a A7b junta o main e abre PR; só então a tela da carenagem (mexe em main.ts e src/ui/).
- Da A7a-3, para tarefa futura: `src/kernel/regenerar.ts` ~2419, `const tam = (caixa(ctx)?.diag ?? 100) * 0.6` roda em toda reconstrução (até
  1,4 s no canto 100); sugestão não testada: só calcular se ctx.refsSaida.length. STL de 900 mm: 45 MB e ~30 s. Fuselagem com filete, corte ou
  união volta à malha pesada (atinge a A12). Da A7a-2b: mudar a altura de uma seção leva ~2,9 s na nuvem.
- Tarefa agendada antiga "Conferência horária da 12ª central" (trig_013pwjjqMz42VZqVwMzdcz2y, minuto 20) segue ativa e acorda uma conversa
  velha a cada hora: gasta uso à toa. Perguntado ao Johann se pode desligar; não mexer sem o sim dele.
- NÃO ARQUIVAR a A0 (session_01MWdNyfnvne2ZXU7UZdtqp5): os scripts de medição só existem no contêiner dela e só vão ao ramo
  claude/aeronave-a0-medicoes com o OK do Johann na conversa dela. Já pedido; não contornar.
- Escolhas de sessão a dizer ao Johann com a carenagem: excluir uma com a automática ligada suprime também a manual; para apagar de verdade,
  desligar a automática do grupo. Asa guiada sem curva escolhida usa a tabela e ganha carenagem. Automática = recurso de verdade na árvore,
  criado por função pura que a tela chama ao editar; abrir documento antigo não insere nada (escolha da central, não do Johann).

## A seguir
Juntar A7a-2, A7a-3 e A7b → tela da carenagem → A8 painel da Aeronave com o botão da Toolbox → A9 modelos prontos → A10 superfícies na Asa →
A11 winglets na Asa → A12 união, massa, exportação. Em paralelo, sem tocar nos mesmos arquivos, a partir das 15:22: A4b (projeto na §6 de
aeronave.md), A5b, tela da malha de vórtices (aerofolios.md §13), F5b-2, F7, F8, WJFlow A5, caso para OpenFOAM.

### Para a A8 e a A9
partesDoModelo(ponto, {envergadura, cordaRaiz?, cordaPonta?}) devolve partes sem id nem aeronave. trocarCauda(partes, tipo) → {partes, avisos}:
mantém asa e fuselagens, e id/nome/perfil da cauda de mesmo papel. volumesDeCauda(partes); PONTOS_DE_PARTIDA e TIPOS_CAUDA dão os rótulos.
Booms = fuselagem com espelhar. "espelhar" na Asa (cauda em V, derivas gêmeas) é da A9, em src/kernel/asa.ts. Os sólidos dos modelos nunca
foram gerados. Fontes: volumes de cauda vistos só pelo resumo da busca (MIT 16.01); fórmula da cauda em V não conferida no texto. novaFeature
da fuselagem nasce com aeronave "": quem cria preenche o grupo.

### Para a A10
solidoAsa com pose indefinida → cortarAsa(p, asa, guiada) → defletir(p, movel, lado) → aplicar a pose na asa e nas móveis juntas; lado = o da
montagem (−1 só em curvas no lado negativo). cortarAsa não lança por superfície ruim: ler falhas e avisos. Cortar antes do winglet. Em
partes: item "flap1", com os dados dele FORA dos dados da asa. Não testado: asa por curvas, winglet na mesma asa, STEP/STL das móveis, pose
junto, movelV. Escolhas da A5a a dizer ao Johann quando aparecerem: chapa de 1,2 mm no bipartido e no freio; freio a 60 % da corda; faixas
aileron ±30°, flap ±45°, profundor e leme ±35°, chapas 0 a 60°.

### Para a A11 e a A12
comWinglet entra antes de posicionar e exige ponta reta; usarPerfil (src/aerofolios/asa.ts) apaga o perfil do winglet; CAMPOS_WINGLET diz os
campos de cada forma. Filete e casca sobre o winglet não testados. A união da A12 pode ser uma parte com depende de todas; antes de unir,
tirarTrecho na asa com os trechos de todas as carenagens; unir numa operação só.
A5b: reaproveitar TIPOS de superficies.ts; contato contra as faces da abertura; usar a curva (FINURA), não a polilinha.

## Pendências
- Kernel: cada malha gerada deixa ~2 MB por asa presos, mesmo com a forma apagada; corrigido só nas partes (BRepTools.Clean). O resto do app
  pede tarefa própria com medição (limpar em tudo refaria a malha da peça importada).
- Próximo ganho: com 12 partes sobram 0,43 s nomeando faces (pontoNaFace refeito 3 vezes por face).
- F6c: 1.650 perfis em 30 s na nuvem; estimativa de 1,5 a 2,5 min no tablet, já dita ao Johann. Medir no aparelho; se demorar, triagem de 2 em 2°.
- A1: STEP/STL de asa com pose não testado; ▲▼ pode pôr o grupo depois das partes. Nariz arredondado da fuselagem: perguntado, sem resposta.
- F6b: polar importada não é guardada; não testada com arquivo real. V1: conferir valores de Bertin e Mason e a planta da Warren 12 (§13).
- WJSlicer3D fatia 2 (session_01MWdNyi77imEojFPPzN5dCi) espera no Drive o fatiado de 7 h 44 da Kobra 3.

## Lições
- Conflitos: até aqui só linhas somadas em SKILL.md do mapa, aeronave.md e na lista "teste" do package.json. Somar os dois lados; na linha
  "| Aeronave (grupo" do mapa, juntar os trechos; tirar linha repetida; rodar scripts/teste-mapa.ts. Empilhar ramos poupa verificações. Usar
  git worktree no scratchpad.
- Filhas: quase todas passam de 200 mil. Pedido com as linhas exatas a ler, sem arquivo de src/ inteiro, medir a cada poucos comandos, parar a
  180 mil, push a cada passo, sem AskUserQuestion, sem merge. Fatias pequenas (tela e prova no tablet em conversas separadas).
- Respostas ao Johann: português, curtas, sem jargão; ele usa tablet. Começar por "Pedido aprimorado" (regra 9). Merge no main cancela a
  publicação em curso, e a nova leva tudo.
