# Modelar uma peça do Johann no WJCAD — passo a passo

> Aprendido em 3 peças (18/12/2026): **TAMPA_JANELA** (refeita a partir do STL), **PORCA_ESTEPE_CORSA**
> (GM 93339100) e **PINO_TRAVA_PORTA_CORSA**. Vale para "modelar/remodelar uma peça a partir de STL, foto
> ou anúncio". Regras gerais em `regras.md` e `regras/wjcad.md`; formato do arquivo em `src/model.ts`.

## 1. Antes de abrir (a central pergunta ao Johann por pop-up)
- **Medidas:** ele mede com paquímetro, ou seguimos estimando pela foto e pela pesquisa, marcando "≈"?
- **Escopo:** ex. só a porca, ou porca + parafuso?
- **Detalhes a tirar ou mudar:** ex. pino sem o ressalto vermelho, superfície lisa.

## 2. Quem faz
- **Opus** (geometria). A tarefa **não mexe em `src/`** e **não abre PR**.
- O gerador do `.wjcad` é um **script no scratchpad**, que segue o formato de `src/model.ts` e o arquivo
  `scripts/modelos/tampa-janela.wjcad` (**só como formato**: ele tem defeitos, ver §7).
- Se a entrega inclui **STL**, usar um **subagente local** (ferramenta Agent, mesmo contêiner), não uma
  conversa remota: `send_message` aceita no máximo **64 KB**. O `.wjcad` (JSON de 9 a 16 KB) cabe numa
  mensagem; o STL (100 KB a 1 MB) não.

## 3. Pesquisa
Código da peça, anúncios, catálogos e modelos 3D públicos, **só como fonte de medida** (nunca copiar
arquivo). Registrar a **fonte de cada número**. Até agora nenhuma peça automotiva teve cota publicada: o
normal é estimar e marcar "≈".

## 4. Modelar como desenhista sênior
- Árvore **curta** e com intenção de projeto.
- Esboços **totalmente definidos** (0 grau de liberdade), presos à origem, com simetria onde a peça é simétrica.
- Origem num **ponto de projeto** (vértice ou eixo), registrada no resumo.
- **Padrão ou espelhar** em vez de repetir geometria.
- **Todas as cotas e campos ligados a variáveis globais** (Ferramentas › Equações) com nomes claros
  (Comprimento, Altura, Parede, FuroDiam, RoscaPasso…). Desde a 0.1.0.192 elas aparecem com o globo, e
  editar a cota muda a global.

## 5. Ordem dos recursos e armadilhas
- **Filete × casca:** filete de **canto vertical ANTES da casca** (a casca copia o raio para dentro e a
  parede fica uniforme). Filete de **borda com raio menor que a parede DEPOIS da casca**, senão a casca
  degenera. Os demais filetes ficam no fim.
- **Revolução:** a face cilíndrica **não tem nome persistente**. Fazer furo e rosca por **corte próprio**
  (esboço + extrusão de corte); senão a referência se perde ao mudar uma cota.
- **Rosca:** o comando só faz **V de 60°**. Rosca quadrada: avisar o Johann para ajustar as variáveis depois
  de medir. Desde a 0.1.0.193 (PR #190) corta em qualquer comprimento e avisa se não cortar.
- **Impressão 3D:** parede ≥ 1,2 mm (usamos 1,6), furo justo na haste, fundo aberto na mesa e teto em ponte.

## 6. Conferência (sempre no kernel real, em Node)
- 1 corpo, sem erro nem aviso.
- 0 grau de liberdade em todos os esboços.
- Mudar 2 a 4 variáveis (ex. Comprimento +5, Altura +3) e reconstruir sem erro.
- Reabrir o `.wjcad` salvo.
- Com STL de referência: volume (±0,5 %), caixa e distância de Hausdorff.
- STL de saída pela mesma `exportar("stl")` do app, malha fechada e volume igual ao do kernel.
- Captura em `/cad/` no perfil tablet quando der.

## 7. Lição da TAMPA_JANELA
O STL era o próprio `scripts/modelos/tampa-janela.wjcad` antigo, **sem relações** e com uma **garra 0,033 mm
acima do piso**. Ao remodelar, corrigir esses defeitos **e dizer ao Johann que corrigiu**.

## 8. Entrega
- **Nunca gravar direto no cofre.** O app só vê no Drive o que ele mesmo criou (escopo `drive.file`) e a
  sincronia regrava as cópias do jeito que o cofre está; escrever o índice `.wjpdm` por fora o quebraria.
- A central sobe o `.wjcad` em **Meu Drive/WJPDM_ENTRADA** (fora do WJPDM). O Johann o põe no cofre por
  WJPDM › pasta escolhida › **Importar arquivos…**, e o índice se atualiza sozinho.
- O **STL** vai para **Meu Drive/07-PONTE_ATLAS/IMPRESSOES_3D** (peças do PITER_VMIS em
  `IMPRESSOES_3D/PITER_VMIS`).
- Resumo ao Johann: links, árvore, tabela de variáveis com a fonte ou "≈" e o que medir primeiro (ex. Ø da
  haste ou da rosca).

## 9. Nunca pôr arquivo do Johann no repositório
O WJProMaster é **público** (necessário para o GitHub Pages gratuito) e a sessão **não consegue apagar
ramos**. Em 11/12 um STL foi para o ramo `claude/tampa-janela-entrega` e o Johann ficou de apagá-lo.
