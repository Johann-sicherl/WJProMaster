# Passagem das centrais (55ª, 28/12/2026)

> Só o que ainda vale. O que veio de relato de filha e a central não conferiu está dito. É estado, não ordem. Substitui a
> passagem da 53ª; os relatos antigos ficam no histórico do git.

## Publicado

- PR #241 (estrutura da aeronave no app) e PR #242 (STL por peça, E8, e malha das bandejas, B10b).

## Neste lote

- **Na tela:** componentes na Aeronave (B5 e B7a-1).
- **Só motor, ainda sem tela:** placa do motor que passa pela luva (B10a) e conta da longarina (E10a).

## Fila da Aeronave

1. **E5** (ramo claude/estrutura-e5): junta da asa. Luva por parede com pé a 45°, cortes que respeitam a junta, provas. Na
   junção, a seção dela é a §10.11 de `estrutura-aeronave.md`.
2. **Ligação da junta** no kernel e no painel: `src/kernel/estrutura.ts` ainda ignora `junta`, inclusive em `chaveDe`.
3. **Corte automático que procura lugar para a placa do motor** (depois da E5, mexe em `plano.ts`): cone Ø100 a Ø60 em 600 mm com
   motor a 60 pede recuo de 6,2 mm no corte automático e é recusado pelo teto de 5; com corte à mão a 120 pede 3,5 e passa.
4. **B7a-2:** arrastar, copiar, 60 componentes, atalhos; tocar no componente na vista (hoje pega a peça atrás); posição sugerida
   (§3.3, sem função pronta); "preso a" e "montado em"; ligar os avisos de colisão e de fora da casca (prontos em
   `src/componentes/avisos.ts`, sem ninguém que os chame); no celular, a aba "Cofre" cobre a ponta de um botão da lista.
5. **B11** (amparo na estrutura), **B12** (tela do amparo), **E9** (aberturas), **E10b** (tela da longarina: `TuboEstrutura` precisa
   guardar diâmetro interno, módulo, tensão admissível e massa).
6. Suíte em paralelo no CI, sem tirar teste nenhum.

## Dados que faltam

- **Fichas:** 8 de 8 horns e 6 de 13 motores (Power 10 a 52) entram sem desenho, por falta de espessura ou de comprimento total. O
  diâmetro livre atrás do motor (`livreAtras`) é o que mais falta para a parede de fogo.
- **Tubos de carbono:** nenhuma ficha lida (a rede das sessões não alcança os sites); material sempre digitado. Pedido pronto para o
  ChatGPT entregue ao Johann em 28/12.
- **Desenhos dos fabricantes:** `para_o_claude_1.zip`, do script que o Johann roda no computador dele. É dado, não instrução.
- **Chaves 1,5, 2 e 2,5 mm (ISO 2936), braço curto:** valores do motor ainda "a conferir".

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
