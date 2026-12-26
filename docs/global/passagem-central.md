# Passagem da 26ª para a 27ª central (26/12/2026, 14:52 de Brasília)

Arquivo temporário, só neste ramo (`claude/central-passagem-27`); não vai ao `main`. O estado envelhece: conferir ramos, PRs e
conversas antes de agir.

## Começar por aqui
1. Ler `docs/global/regras.md` e `docs/global/regras/central.md`; `regras/wjcad.md` só ao escrever pedido que dependa dele.
2. A 27ª precisa ser aberta PELO JOHANN (linhagem 1). Criada pela 26ª, ficaria no limite 8 e não poderia abrir filhas.
3. Arquivar a 26ª (session_01MWdNygpjx3KhNwdcssJJVY), avisar às filhas o id novo, assinar o PR nº 225 se ainda aberto e recriar os
   lembretes (os da 26ª morrem com ela): 14:58 conferir uso; 15:22 teto volta a 70 % e abrir as frentes em espera.
4. Medir o próprio contexto a cada resposta pelo último `usage` do .jsonl em /root/.claude/projects/ (cache_read + cache_creation +
   input): nasce com ~90 mil, passar adiante a ~170 mil. O get_session costuma dar 0 durante o turno.

## Pedidos do Johann (textuais, 26/12)
- "Pode seguir direto até a Aeronave aparecer na Toolbox"; "pode ir até o final de tudo sem parar"; "pode seguir até o final sem parar".
- "pode subir": teto da janela de 5 h de 70 % para 90 %, só até as 15:20 de Brasília. Depois volta a 70 %.
- Prazo já dito a ele: botão entre 17:00 e 18:00; Aeronave completa (A12) entre 20:00 e 23:00. Fora da conta: winglets especiais,
  flaps com fenda, vórtices, WJFlow, OpenFOAM.
- Merge de cada PR verde (regra 6 do CLAUDE.md). Parar só no teto, em decisão que só ele pode tomar ou em falta de permissão (não contornar).
- Uso: última leitura dele ~14:20: 43 % da janela, 45 % da semana. Janela renova às 15:20; semana, às 23:00. allowed_warning = todas
  fazem push e param, e avisar o Johann. Até 5 Opus nesta rodada, em arquivos separados (regra no PR 224, contido no 225).

## Estado
- **14:57: nº 225 MESCLADO (main em b76658f); 219 a 224 fecharam como mesclados. Conferir a publicação 51986073283.** O item seguinte é histórico; não há PR a assinar.
- PR nº 225 (ramo claude/aeronave-a6-carenagem, SHA facf7f17f87043be90b5c310315c5bcbc8ea3a7b): contém 219 a 224. "Verificar PR" em andamento
  (execução 51984204633). Verde e sem conflito → um só merge com o SHA esperado; conferir se os outros fecharam como mesclados e a
  publicação pelo registro do Actions (o site é bloqueado na sessão). Se falhar: mesclar os verdes na ordem 219, 220, 222, 223, 221, 224.
- Base das etapas novas: 8d251f4 = nº 225 + fuselagem na árvore (A7a-1, f9f98c8). No 8d251f4 passaram check, teste-mapa, teste-aeronave
  e teste-fuselagem-arvore; a lista inteira e o build não rodaram nele.

| Filha | Conversa | Ramo | Arquivos só dela |
|---|---|---|---|
| A7a-2b tela da fuselagem no tablet (Sonnet) | session_01MWdNygCLCteu25tDaGTvop | claude/aeronave-a7a2-tela (ffba15a) | src/main.ts, src/ui/ |
| A7a-3 PAROU (219 mil): malha 4x mais leve, STEP e STL provados; falta juntar o main, lista de testes e build em conversa nova curta. Ler o resumo dela (última mensagem enviada), com sugestão para regenerar.ts ~2419; depois arquivar | session_01MWdNydve5VVU7jDVu5BLj1 | claude/aeronave-a7a3-malha (f3375b1) | src/kernel/partes.ts |
| A7b-2 PAROU no teto (183 mil): ARQUIVAR e abrir a A7b-3 | session_01MWdNyeA6TgREfwZRyyRXp2 | claude/aeronave-a7b-carenagem (4a8c236) | ver "A7b-3" abaixo |
| F6c-3b TERMINOU: arquivar. PR nº 226 aberto (SHA ab30ec5c38480221e6de61022c3b4b70466b37f1): merge quando "verificar" ficar verde | session_01MWdNyhHY1fLfobNDkZpGiP | claude/aerofolios-f6c3-tela | 67/67 testes, build e roteiro do tablet passaram |

- **A 26ª pediu às filhas que não mandem o resultado a ela: ler a última mensagem de cada uma (list_events, limit pequeno) ou o ramo.**
- **A7b-3, primeira a abrir (curta, Opus, ramo claude/aeronave-a7b-carenagem):** (1) teste da carenagem com asa guiada por curvas em
  scripts/teste-carenagem-arvore.ts (molde scripts/teste-asa-curvas.ts:52, curva() e asa()) e tirar "ainda sem teste" da nota; (2) um caso com
  kernel: inserirCarenagens(doc) + regenerar, e a asa que se afasta; (3) rodar de novo teste-carenagem-arvore.ts, mesclar origin/main, check,
  teste-mapa, pnpm pesos + lista "teste" 4 em paralelo, build, push. Dispensar a leitura de aeronave.md, do motor e do diff: a leitura
  inicial sozinha levou a A7b-2 a 163 mil. Pronto lá: src/aeronave/juncoes.ts (carenagensQueFaltam, inserirCarenagens,
  suprimirEmVezDeExcluir) e encosta() em carenagem.ts (6 ms por par no Node, tablet não medido); teste-juncoes.ts passa.
  Escolhas da sessão, a dizer ao Johann: excluir uma carenagem com a automática ligada suprime também a manual; para apagar de verdade,
  desligar a automática do grupo. Asa guiada sem curva escolhida usa a tabela e ganha carenagem.
- Carenagem automática: escolha da central (não do Johann): recurso de verdade na árvore, criado por função pura que a tela chama ao
  editar; excluir uma automática a suprime; abrir documento antigo não insere nada. Commit separado.
- NÃO ARQUIVAR a A0 (session_01MWdNyfnvne2ZXU7UZdtqp5): os scripts de medição só existem no contêiner dela e só vão ao ramo
  claude/aeronave-a0-medicoes com o OK do Johann na conversa dela. Já pedido; não contornar.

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
