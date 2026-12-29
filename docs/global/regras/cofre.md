# Regras — cofre (WJPDM)

> Parte das regras do WJProMaster. Ler as seções do assunto, pela "Leitura inicial" do núcleo `docs/global/regras.md`.
> Os números das seções são os do conjunto (o que falta aqui está no núcleo ou noutro arquivo de `regras/`).

## 5. Cofre (WJPDM) — onde ficam os arquivos de todos os apps

### 5.1 Salvar, GO-OUT, GO-IN
- **Todo arquivo de todo app vive no cofre do WJPDM** (`src/comum/cofre.ts`). Check-out/check-in se
  chamam **GO-OUT / GO-IN** na interface.
- **Primeiro salvar** (💾/Ctrl+S) de um documento: abre o **explorador do cofre** (§5.4) para escolher a
  pasta e o nome; o arquivo **já publica a versão 1** no dispositivo, no pendrive e no Google Drive (GO-IN
  automático) e segue em GO-OUT com quem salvou.
- **Todo salvar vai para todas as cópias** (06/11/2026, garantia pedida pelo Johann: o que se salva no
  computador abre no tablet e vice-versa): a cópia de trabalho em GO-OUT (e o arquivo nunca publicado)
  vai para o dispositivo, a pasta do dispositivo, o pendrive e o Google Drive, no **índice interno do cofre**
  (`WJPDM/.wjpdm`). Os **arquivos visíveis** do pendrive e do Drive (`WJPDM/<pastas>/<arquivo>` e as pastas
  "(versões)") **continuam mudando só no GO-IN** — o GO-IN é a publicação e cria a versão. No WJPDM há
  GO-IN da pasta inteira (com subpastas).
- Depois de salvar, a mensagem diz **onde o arquivo chegou** ("Chegou em: este aparelho, Pasta do
  dispositivo, Google Drive…"); se uma cópia ficou de fora ("⚠ Ainda NÃO chegou em: Google Drive"), a faixa
  "Cofre:" fica à vista e a sincronia automática tenta de novo sozinha. O explorador "Abrir do cofre"
  sincroniza ao abrir e atualiza a lista quando chegam arquivos de outro aparelho.
- Aba **Cofre** na lateral direita de cada app: dados do documento (pasta, estado, revisão, versão, GO-OUT),
  GO-OUT / GO-IN / Desfazer GO-OUT, as últimas versões com os comentários e "Meus arquivos em GO-OUT"
  (todos os apps) com GO-IN por item ou dos marcados. Terminado o GO-IN, o painel **volta na hora** com os
  botões do novo estado (a publicação nas cópias segue e a mensagem se atualiza); erro → mensagem clara e
  botões de volta.
- **GO-IN com comentário** (10/11/2026, mudança de decisão do Johann: antes era "GO-IN sem comentário"):
  janela com **comentário opcional** sobre o que foi feito e **"Manter em GO-OUT"**; o comentário vai para a
  versão criada e aparece no histórico de versões (painel Cofre e WJPDM). GO-IN dos marcados (e da pasta,
  no WJPDM): **um comentário para todos**.
- **Abrir no WJCAD pergunta** (10/11/2026): abrir arquivo do cofre na Peça, Montagem ou Desenho → a mesma
  janela: **"Abrir com GO-OUT (para editar)"** ou **"Abrir só para consulta"**. Já em GO-OUT com você: não
  pergunta. Em GO-OUT com outra pessoa: avisa e abre só para consulta. **Só para consulta: dá para olhar,
  mas salvar pede o GO-OUT antes.**
- **Montagem: cofre por componente** (10/11/2026): GO-OUT, GO-IN (com comentário) e Desfazer GO-OUT da
  montagem principal e de cada peça separadamente, pelo menu do componente (botão direito / toque longo) e
  no painel Cofre (a montagem e suas peças, cada uma com estado e botões). **Desfazer GO-OUT** descarta o que
  não foi publicado e volta à última versão, **pedindo confirmação**.
- **Fluxo de trabalho editável** (um por cofre; de fábrica: Protótipo / Pré-série / Série × em
  desenvolvimento / em produção / em revisão + Obsoleto; revisão por fase P1 → 01 → A). "Em revisão" =
  travado.

### 5.2 Cópias e sincronia
- Além do banco do aparelho, até três cópias com a **mesma estrutura** (`WJPDM/<pastas>/<arquivo>` legível
  + `WJPDM/.wjpdm/` com índice e versões; ao lado de cada arquivo, `<nome> (versões)/<nome> v<n>[ rev X].<ext>`):
  **pasta padrão do dispositivo**, **pendrive** e **Google Drive** (Meu Drive/WJPDM, escopo `drive.file`).
- Regras da sincronia (`src/pdm/sincronia.ts`): o que falta é copiado; registro alterado em duas cópias →
  **a alteração mais recente vence** e a outra vai para a lixeira; exclusões propagam pela lixeira (30 dias).
- **Pastas** (também as vazias) vão para todas as cópias. **Criar pasta** no explorador ou no WJPDM
  sincroniza na hora (05/11/2026); se o acesso ao Google tiver vencido, a janela do Google abre no toque
  de "Criar".
- **O cofre manda nas cópias** (15/11/2026, decisão do Johann: "não vou mais mexer no Drive à mão"; substitui a
  aplicação automática das mudanças feitas fora do app de 12/11): renomear/mover/excluir/editar feito direto no
  Drive, no pendrive ou na pasta do dispositivo **não entra no cofre**; a sincronia regrava as cópias como o cofre
  está. Arquivos de fora entram por **Importar pasta…/Importar arquivos…**. **Sem pastas duplicadas**: pasta do
  Drive procurada **pelo id guardado**; remoção no Drive **sempre pela lixeira dele (trashed), nunca DELETE**.
- **Zerar cofre** (15/11/2026, WJPDM → Ferramentas, confirmar digitando **ZERAR**): apaga índice, versões e
  arquivos visíveis em todas as cópias (Drive pela lixeira do Drive) e dá ao cofre uma **identidade nova**; os
  outros aparelhos, ao sincronizar, veem que o cofre foi zerado e **limpam o banco local sem reenviar o antigo**.
  Mantém usuário, máscara e fluxo de trabalho.
- **Importar pasta… / Importar arquivos…** (15/11/2026): pasta do computador ou do tablet com todas as subpastas,
  mantendo a estrutura; cada arquivo entra **publicado (versão 1, GO-IN)**; vídeo/foto/áudio como **arquivo de
  mídia**; ignora `.wjpdm`, pastas "(versões)" e arquivos de sistema (desktop.ini, .DS_Store, `~$*`); nome
  repetido: **uma pergunta** (substituir / pular / manter os dois); barra de progresso com cancelar e resumo
  (N arquivos, N pastas, N ignorados).
- **Arquivo sem pasta vai para "Recuperados"** (12/11/2026, pedido do Johann): arquivo cuja pasta não existe
  mais no cofre (pasta excluída numa cópia enquanto ele entrava nela em outra) é levado a cada sincronia para a
  pasta **"Recuperados"** (raiz, visível no WJPDM), com histórico "Pasta original não encontrada", e a
  mensagem da sincronia avisa quantos. Nenhum arquivo fica invisível no WJPDM nem solto na raiz do Drive.
- **Reorganizar no WJPDM** (12/11/2026): Mover pasta inteira (menu da pasta) e mover vários arquivos marcados
  de uma vez (caixinhas / Ctrl+clique).

### 5.3 Ao abrir qualquer app (05/11/2026)
- Cada abertura ou recarregar de qualquer página (apps, página inicial, WJTaskPlan) **sincroniza o cofre**
  sem pedir nada e mostra a **faixa "Cofre:"** no topo com a situação de cada cópia:
  **Google Drive · Pasta do dispositivo · Pendrive** — ✓ conectado e igual / ! precisa de um toque /
  ✕ não encontrado ou sem internet / — não configurado.
- Tudo certo: a faixa some sozinha (5 s). Cópia configurada que ficou de fora (login do Google vencido,
  pendrive sem permissão ou desconectado): a faixa fica com **"Conectar agora"** (um toque libera e
  iguala tudo) e **"Cópias…"** (configurar). Nenhuma cópia configurada: aviso amarelo de que os arquivos
  estão só no navegador.
- **Tentativas automáticas** (05/11/2026), sem botão: a cada 5 min com o app visível, ao voltar a
  internet, ao voltar para o app e depois de cada salvar. A faixa volta se aparecer problema e some quando
  resolve.
- **"Não mostrar de novo"** (08/11/2026; 09/11/2026: vale em **todos os apps e na página inicial**): botão
  na faixa "Cofre:". A escolha é **por aparelho** (`wjpdm:semAvisoConexoes`, mesma origem para todas as
  páginas): dispensada em qualquer app ou no início, a faixa não aparece mais em nenhum, nem ao abrir nem
  ao salvar. A mensagem de cada salvar continua dizendo onde o arquivo chegou. Religa em **Cópias do cofre**
  (botão do cofre em cada app ou ⚙ Configurações do início): "Mostrar o aviso de conexões".
- O acesso do Google vale 1 h e o navegador só deixa abrir a janela do Google durante um gesto do usuário:
  ele é **renovado sozinho no primeiro toque/tecla** no app quando falta menos de 10 min (ou já venceu) —
  a janela do Google pisca e fecha, sem botão. **Uma renovação só para todas as páginas e janelas**
  (15/11/2026): trava comum no aparelho, nunca duas janelas do Google ao mesmo tempo, token renovado por uma
  janela vale para as outras; abre **sem seletor de conta** (`login_hint` com a conta já autorizada e
  `prompt: none`; se a silenciosa falhar por qualquer motivo — pedir interação, janela em branco que fecha, sem resposta —
  a renovação automática **para** até alguém tocar em "Conectar agora"). Cada abertura fica registrada (página,
  janela, hora, motivo, erro): WJPDM → Ferramentas → **Login do Google**.
- **"Conectar agora" é gesto explícito** (06/12/2026, o Johann: a janela do Google abria em branco, fechava e nunca conectava):
  sempre abre a **escolha de conta** (`prompt: select_account`, nunca `none`), ignora trava presa de outra janela
  (a trava vale no máximo 45 s) e descarta pedido pendurado. A faixa **mostra o motivo** em texto claro (ex.: "O
  Google pediu para entrar de novo", "A janela do Google foi fechada/bloqueada", "não respondeu"); o registro
  guarda cada tentativa e o código do erro. O que sobra até a G5: a janela ainda pisca
  uma vez por hora de uso; sem nenhum toque (app parado/fechado) só com servidor próprio guardando o token de
  renovação (G5); a chave secreta nunca vai no app.

### 5.4 Explorador do cofre — salvar, abrir e escolher (05/11/2026)
- **Uma tela no estilo do explorador de arquivos do sistema** (não uma árvore em cascata), em todos os
  apps: Salvar no cofre, Abrir do cofre, Inserir peça (Peça e Montagem: "Procurar no cofre…"), modelo do
  Desenho ("Procurar no cofre…").
- Barra: **← Voltar**, **↑ Pasta acima**, **caminho clicável** (Cofre › CAD › …) e **+ Nova pasta**
  (nome digitado na própria tela).
- Lista em **detalhes**: **pastas e arquivos** da pasta atual (Nome, Modificado, Tipo; marca de GO-OUT e
  "só no dispositivo"). **Um toque/clique seleciona; duplo clique/duplo toque entra na pasta (tela nova)
  ou abre/escolhe o arquivo.** Teclado: Enter abre, setas movem, Backspace sobe.
- Rodapé: **Nome do arquivo** (salvar; tocar num arquivo usa o nome dele) e **Tipo** (arquivos deste app ou
  "Todos os arquivos"). Nome já existente na pasta: pergunta e salva como "nome (2)".
- Abre na **última pasta usada no app** (senão na pasta da face: CAD, Documentos, Planilhas…).
