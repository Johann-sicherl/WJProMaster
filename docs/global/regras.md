# Regras do WJProMaster — o que já foi decidido (fonte única)

> Ler **antes de cada tarefa**. Tudo aqui foi decidido pelo Johann (dono do projeto, engenheiro
> mecânico, usuário avançado de CAD) ou já está entregue e testado. Não deduzir além disto: se um
> pedido não estiver coberto, **perguntar** (regra 3). Quando uma regra mudar, atualizar este arquivo
> no mesmo PR. Detalhes campo a campo dos comandos do CAD ficam em `docs/funcional/`; a visão e o
> roteiro de cada face, em `docs/global/<face>.md`.
>
> Última consolidação: 03/12/2026 (perguntas das filhas passam pela central; toda central é Opus); antes, 27/11/2026 (conferência de contexto/limite e tabela provisória de modelos); antes, 21/11/2026 (Biblioteca de componentes de fixação na Montagem); antes, 16/11/2026 (WJSlicer3D: biblioteca de custos, orçamento pela conta da MATRIZ_V01 e proposta comercial no WJWrite com PDF/DOCX; antes, pintura de até 4 cores, trocas/purga/torre e projeto no cofre); antes, 15/11/2026 (pedido C4: calculadora em todo campo numérico, cotas do recurso no duplo clique da árvore/corpo e depois do Mover corpo, linha sobre a aresta no esboço sobre a face; WJSlicer3D: só P1S e Kobra 3, fatiamento real próprio; caixa de seleção ativa e seleção rápida de arestas do Filete/Chanfro; nome persistente de faces e arestas; esboço acompanha a peça na reconstrução; Zerar cofre, Importar pasta/arquivos, login do Google com uma renovação só, o cofre manda nas cópias); antes, 12/11/2026 (mudanças feitas à mão no Drive/pendrive aplicadas sozinhas no cofre, só com aviso; arquivo sem pasta vai para "Recuperados"; mudanças feitas fora do app no Drive e no pendrive; antes, 10/11/2026: cofre no WJCAD, GO-IN com comentário, abrir com GO-OUT ou consulta).

- **TETO DE 200 MIL TOKENS POR CONVERSA (02/12/2026, regra 12 do `CLAUDE.md`):** nunca passar; a ~180 mil = push + resumo + conversa nova + arquivar a anterior, sem pedir; conferir `used_tokens` antes de cada tarefa. Sem poder criar conversa (linhagem 8/8, permissão): avisar o Johann na hora com o texto pronto.

## 1. Como trabalhar (Regras 001 e seguintes)

1. **Otimização e melhor UX**: propor o caminho mais simples, rápido e leve para o usuário e para o código.
2. **Discordar quando fizer sentido**: pedido sem lógica operacional ou que pese no projeto (desempenho,
   arquitetura, manutenção) → dizer claramente, explicar e propor alternativa antes de implementar.
3. **Perguntar quando houver dúvida real** de requisito, em vez de supor.
4. **Cautela e precisão**: validar cada mudança (testes, build, navegador quando for interface) e relatar
   o resultado com fidelidade (inclusive o que falhou ou não foi testado).
5. **Eficiência e desempenho**: código enxuto, nada pesado na thread da UI, sem dependências supérfluas.
6. **Publicação até o fim, sem trabalho manual do Johann**: `pnpm check && pnpm teste && pnpm build` →
   commit → push → PR para `main` → acompanhar → corrigir → **merge** → conferir o deploy do GitHub Pages.
   Ele não entra no GitHub nem no Cloudflare. Só parar para perguntar se algo exigir decisão dele ou acesso
   que a sessão não tem.
7. **Menor trabalho possível para ele acessar as atualizações** (04/11/2026): toda entrega pronta é
   publicada na hora, sem esperar pedido; ele só abre o app e toca **"Atualizar"** (faixa de versão nova).
8. **Tudo em português (Brasil)**: respostas, interface, documentação, mensagens de commit e as
   descrições dos comandos que o Claude executa (04/11/2026).
9. **Simular o tablet nas entregas** (03/11/2026): testes de navegador com Playwright em 1280×800,
   `hasTouch`, `isMobile` e perfil `{ dispositivo: "tablet" }` em `localStorage["jlscad:interface"]`
   (toque com `tap`/eventos de ponteiro `touch`/`pen`). Interface de computador testada também quando o
   recurso for de mouse.
10. **Resposta ao fim de cada entrega** (10/11/2026): resumo curto (o que entrou, como usar, pendências) e
    o link do PR; **código completo só quando ele pedir** (aí o arquivo/bloco inteiro, não diff parcial).
    O código fica completo no PR; imprimir no chat gasta tokens sem acrescentar qualidade.
11. Gerenciador **pnpm** (nunca npm); dependência nova só com justificativa, de projeto conhecido,
    revisando o `pnpm-lock.yaml` (`minimumReleaseAge` de 3 dias, scripts de instalação bloqueados).
12. Segurança: nunca usar nem versionar a chave secreta do cliente OAuth do Google; nunca force-push;
    o PDF do guia do CAD de referência fica só no Drive dele (não versionar); arquivos de instalação e de
    terceiros não entram no repositório.
13. **Aprimorar todo pedido antes de agir** (07/11/2026): a resposta começa com um bloco curto
    **"Pedido aprimorado"** (objetivo, escopo, arquivos/especificação, critério de pronto, riscos ou
    alternativa melhor); depois o Claude repensa em cima dele (caminho mais simples? contradiz estas
    regras? dúvida real?) e só então executa. Pergunta simples: uma linha basta.
14. **Mapa do código** (07/11/2026): skill `wjpromaster-mapa` em `.claude/skills/` — `SKILL.md` (qual
    arquivo abrir por tipo de pedido, testes, validação no tablet, publicação, armadilhas) e `tecnico.md`
    (detalhes técnicos que saíram do `CLAUDE.md`). O mapa é injetado no início de toda sessão pelo gancho
    `SessionStart` (`.claude/settings.json`, 10/11/2026); sem ele no contexto, invocar a skill antes de explorar. Manter viva
    no mesmo PR; `scripts/teste-mapa.ts` (no `pnpm teste` e no CI) barra arquivo de `src/` ou teste fora
    do mapa e caminho citado que não existe.
15. **Qualidade acima de economia** (08/11/2026): qualidade e aprimoramento do software com o menor risco
    possível, tudo coberto por testes, boa experiência de uso e assertividade. Não se corta leitura de
    regras, testes nem validação para poupar tokens: este arquivo é lido inteiro a cada tarefa e a skill
    do mapa é invocada sempre; a economia vem só de ir direto ao arquivo certo.
16. **Várias sessões ao mesmo tempo** (08/11/2026): o Johann trabalha com vários chats no mesmo projeto.
    É seguro com estas regras (auditoria de 08/11: PRs #53–#92 sem nenhuma perda entre sessões):
    - **Um ramo por sessão**; nunca empurrar para o ramo de outra sessão nem mexer em PR aberto dela.
    - **Começar do `main` mais novo** (`git fetch origin main` e criar/atualizar o ramo a partir dele) e,
      **antes do PR, mesclar o `origin/main` de novo** e repetir `pnpm check && pnpm teste && pnpm build`.
    - Arquivos que todas as sessões editam (`regras.md`, `CLAUDE.md`, `README.md`, skill do mapa,
      `vite.config.ts`, `public/sw.js`, `package.json`, `src/inicio/inicio.ts`, `ChaveApp` em
      `src/comum/cofre.ts`): **só edições pontuais sobre a versão recém-baixada**, nunca reescrever o arquivo
      inteiro de uma cópia lida antes. Conflito: juntar as duas versões, nunca descartar a da outra sessão.
    - **PR só é mesclado com a verificação "Verificar PR" verde** (`.github/workflows/verificar.yml`: check,
      teste e build sobre o PR já juntado com o `main` atual) e **pelo número devolvido ao criar o PR**,
      com `expectedHeadSha` (nunca supor o número).
    - O `teste-mapa` barra página fora do Vite/`sw.js` e teste fora do `pnpm teste` (entrada apagada ao
      juntar trabalhos).

- **Teto de uso: 70 % do limite semanal do Claude Code** (Johann, 24/11/2026). Nenhuma conversa (central ou de
  código) é aberta nem retomada se o uso semanal estiver em 70 % ou mais, ou se a nova tarefa puder passar
  disso (estimativa: tarefa pequena ≈ 1–2 %, grande em Opus ≈ 3–5 %). O Claude não consegue ler esse % sozinho: a central
  **pergunta ao Johann o % atual** (Configurações › Uso) antes de abrir ou retomar cada conversa e anota em
  `central.md` §6. Aviso de limite numa conversa (`allowed_warning`) = parar de abrir conversas e avisar o Johann.
  Conversas em paralelo: sem limite de quantidade (Johann, 25/11; antes 2); passou do teto = parar as conversas
  (push imediato) até renovar.
  O teto de 70 % vale também para **a sessão atual** (a janela de 5 horas, "Sessão atual" em Configurações › Uso;
  Johann, 24/11): com 70 % dela gasta, nenhuma conversa nova é aberta ou retomada até a janela renovar. O Claude só
  recebe o aviso de limite próximo (`allowed_warning`), não o %: a central pergunta o % ao Johann e, na dúvida, trata
  o aviso como 70 % atingido. O contexto das conversas continua pequeno pela regra que já existe (central troca de
  conversa acima de ~200 mil tokens, `central.md`; conversas de código: uma por assunto).
- **Método de orquestração (Johann, 25/11/2026)**:
  - **Vigiar o limite sem depender do Johann:** a central confere `rate_limit_info` (get_session) a cada passo;
    `allowed_warning` = mandar todas as conversas fazerem push e parar na hora. A cada conferência agendada a
    central também pergunta o % ao Johann; sem número novo há ~15 min e o último a ≤ 10 pontos do teto = parar
    por precaução. Referência medida: 3 conversas Opus ≈ 1,5 ponto/min da sessão (24 % → 96 % em ~45 min).
  - **Troca de conversa com resumo de passagem:** toda conversa de código (não só a central) acima de
    ~200 mil tokens faz push, manda à central um resumo de até ~40 linhas (entregue, falta, decisões, testes,
    PR) e para; a central abre conversa nova no mesmo ramo com o resumo. (J9b: ≈ US$ 28,7 na conversa grande ×
    ≈ US$ 2,6 para fechar na nova.)
  - **Economia de contexto (Johann, 26/11/2026)** — o gasto grande vem de conversa longa (cada mensagem relê o
    contexto), não de código a mais (C3: 404 mil tokens de contexto, 34,9 mi relidos do cache, ≈ US$ 13,6):
    (1) **teto de ~200 mil tokens cumprido pela central:** a cada conferência ela lê `context_usage.used_tokens`
    (get_session) de cada conversa; a ~180 mil manda push + resumo de passagem e abre conversa nova no mesmo ramo;
    (2) **tarefas fatiadas** antes de abrir: cada parte deve caber em ~200 mil tokens (ex.: J10 em partes);
    (3) **Sonnet por padrão**; Opus só para kernel, geometria difícil ou motor numérico.
  - **Modelo e paralelo:** Opus para trabalho pesado (kernel, geometria, motor); Sonnet para fechamento,
    documentação, PR e tarefas pequenas. Paralelo sem limite de quantidade, mas no máximo **2 Opus** ao mesmo
    tempo; as demais em Sonnet. **Desde 27/11 vale a tabela provisória abaixo** (quem escolhe o modelo por tarefa).
  - **Conferência de contexto e limite (Johann, 27/11/2026):**
    - A central confere `context_usage.used_tokens` (get_session) de **todas** as conversas **e de si mesma**.
      A **~180 mil tokens** a conversa faz push + resumo de passagem e abre-se conversa nova **no mesmo ramo, sem o
      Johann pedir** (a central de si mesma também). **Nunca dar tarefa nova a conversa acima de 180 mil.**
      (O "~200 mil" citado acima passa a ser só o teto absoluto; o gatilho de troca é 180 mil.)
    - **`used_tokens` pode vir 0 (03/12/2026):** o `context_usage.used_tokens` do `get_session` pode vir 0 mesmo
      com a conversa grande (a filha do padrão de esboço passou de 240 mil marcando 0). Sempre que o `get_session`
      der 0, a central mede pelo `list_events` (kinds `["assistant"]`), somando `cache_read_input_tokens` +
      `cache_creation_input_tokens` + `input_tokens` da última mensagem. Toda filha também confere o próprio
      tamanho e faz a passagem sozinha a ~180 mil.
    - **Tarefa agendada horária de conferência** (a central agenda e mantém): lê contexto e `rate_limit_info` de cada
      conversa e age pelas regras acima.
    - `allowed_warning` em qualquer conversa = a central **avisa o Johann** e manda todas fazerem push e parar.
    - **A cada 3 conferências** a central pergunta ao Johann o **% da janela de 5 h e o % da semana**. Teto de **70 %
      na semana**; a janela de 5 h é decidida por ele na hora (já foi subida a **90–95 %** quando a prioridade era
      entregar).
  - **Tabela de modelos — PROVISÓRIA (Johann concordou em testar, 27/11/2026):**
    | Modelo | Serve para |
    |---|---|
    | **Haiku** | só leitura mecânica (CI, deploy, contexto); **não escreve no repositório** |
    | **Sonnet** | interface, documentação, PRs de docs, testes de tablet |
    | **Opus** | motor do WJSlicer3D (M2–M4, S1, S2, X2, O1, O2), L3 e tudo que mude **tempo ou massa** |
    - **Subir o modelo** se o Sonnet falhar o CI **2 vezes** ou tocar `caminhos.ts`, `campo.ts` ou o cálculo de
      tempo/massa.
    - No máximo **2 Opus ao mesmo tempo**.
    - **Dependências:** M2–M4, S1 e S2 só depois da **M1**; L1b, L3 e T* só depois da **L1a**; a **L3 depende dos
      perfis "Calibrado Letras"** do Johann.
    - **Escopo do WJSlicer3D reduzido (Johann, 28/11/2026):** o WJSlicer3D é **ferramenta de orçamento** (tempo e
      massa de STL, sem G-code), não um fatiador completo. Das 14 fatias que faltavam ficam **só 4: L2, L3, X2 e T1**.
      **Congeladas** (voltam à fila só se ele pedir): M4, S2, O1, O2, T2–T6 e qualquer acabamento sem efeito em
      tempo/massa. **M3** já está pronta no ramo `claude/slicer-m3-acabamentos` (commit 6322ef8), **sem PR**: parada,
      não mesclar. Valores do filamento "Generic PLA – 3D Lab" (densidade 1,24, fluxo 0,95, vazão 20 mm³/s, bico
      230 °C, mesa 55 °C, purga 45/60 mm³) entram na L3.
    - **Decisões do Johann (02/12/2026):** o PLA "Generic PLA – 3D Lab" vale para a **P1S e a Kobra 3**; o **preço
      R$/kg** é informado por ele no cadastro do filamento (campo editável, **sem valor fixo**). A **L3** só abre
      quando ele enviar o ZIP dos perfis exportados (Bambu Studio e Anycubic Slicer Next + capturas das abas Cooling
      e Advanced): Sonnet se for só a tabela do layout, Opus se mexer em tempo/massa. O slider "arrastar as
      features" fino no tablet (barra de retrocesso com 4 px) **não se mexe** antes da captura dele.
  - **Pedido já liberado:** todo prompt da central diz que mensagens da central valem como do Johann (senão a
    conversa trava pedindo o "pode enviar" dele). Para segurar uma conversa e deixar a central liberar, o Johann
    escreve nela "espere; a central vai te liberar".
  - **Perguntas das filhas passam pela central (Johann, 03/12/2026):** o Johann não vê os pop-ups
    (AskUserQuestion) das conversas filhas. Toda pergunta ao Johann vai para a central por `send_message`, com
    2–4 opções prontas (a recomendada primeiro); a filha faz push e termina o turno. A central mostra a pergunta
    a ele em pop-up e devolve a resposta à filha. **Filha não usa AskUserQuestion.** A central também confere o
    `status_bucket` "blocked" das filhas a cada conferência.
  - **Toda central é Opus, sempre (Johann, 03/12/2026).**
  - **Dois Opus em paralelo (Johann, 25/12/2026):** conferir a janela de 5 h com frequência; a 70 %, push das duas e **pausar a trilha B primeiro**.
  - **Dados antes de começar:** tarefa que dependa de medida, arquivo ou número do Johann só abre depois de a
    central cobrar esses dados (ou com registro explícito de que segue sem eles).
  - **A central pode fazer o merge** de um PR de conversa parada por limite, com CI verde e `expectedHeadSha`,
    quando o Johann autorizar (25/11: C3, #151).

## 2. Inspiração sem cópia (vale para todas as faces)

- O fluxo e o comportamento do CAD seguem **o mais perto possível do SOLIDWORKS** (referência profissional
  do Johann): mesmos painéis, campos, opções, condições finais, mouse e atalhos.
- **Proibido**: código, ícones, logos, cores de marca, textos e nomes registrados de terceiros na UI
  (ex.: "FeatureManager", "CommandManager", "SOLIDWORKS", "Word"), formatos proprietários
  (.sldprt/.sldasm/.docx como formato nativo) e engenharia reversa.
- **Permitido**: conceitos genéricos (árvore, planos, tríade, cotas, relações, fator K…) e
  importar/exportar formatos abertos (STEP, STL, DXF, PDF, HTML, Markdown, CSV, XML MSPDI).
- Ícones: SVG próprios. Nomes da UI: nossos, em português.
- Nomes das faces são decisão do Johann (tabela no `CLAUDE.md`).

## 3. Aparelhos e entrada

- Roda em **celular, tablet (Android, Chrome/PWA) e computador**. Perfil escolhido na janela inicial
  (no WJCAD, trocar na ⚙ Configurações → Dispositivo; ⚙ Configurações na página inicial). Classe `disp-*` no `body`.
  - Celular: ícones sem texto, árvore/painéis em gaveta, dedo desenha. **Logo do grupo sempre à vista, só o ícone**
    (25/12/2026, relato do Johann), com alvo ≥ 44 px, levando à página inicial (na página de imagens → modelo 3D,
    ao WJCAD). Na barra da Montagem e do Desenho, Novo/Abrir/Salvar ficam só no menu, como na Peça.
  - Tablet: caneta + dedo, **alvos ≥ 44 px**, lupa de precisão.
    Em pé (tela de até 900 px), a Peça, a Montagem e o Desenho mostram o **logo do grupo só com o ícone** (25/12/2026),
    alvo ≥ 44 px, levando à página inicial; deitado, ícone e nome.
  - Computador: botões compactos, mouse e atalhos.
- **Caneta desenha, dedo navega** (1 dedo orbita, 2 dedos zoom/pan). Sem caneta, o dedo também esboça.
- Mouse como nos CADs profissionais: esquerdo seleciona/desenha, **meio gira** (Ctrl+meio arrasta), roda
  aproxima no cursor, **direito abre o menu de contexto**. **Roda configurável** (10/11/2026, WJCAD):
  sentido ("Rolar para a frente aproxima" = padrão / "afasta") e **passo por clique de 2 % a 50 %,
  padrão 5 %, um valor só para Peça, Montagem e Desenho** (decisão do Johann: o Desenho, que dava ~14 %,
  passou a seguir o mesmo passo). No esboço em Escala 1:1 o zoom continua travado.
- **Toque longo** (0,6 s, configurável) de dedo ou caneta = botão direito (menu de contexto).
- **Sem gestos de mouse/caneta** (guia radial): o Johann não quer.
- Atalhos: Ctrl+1…8 vistas, Espaço orientação, F enquadrar, S barra de atalhos, Ctrl+B reconstruir,
  Enter/Esc OK/Cancelar, Ctrl+Z/Y/S; no esboço L, R, C, A, S, P, T, D, O, M, V, Delete.
  **Perfil Computador (03/12/2026, Johann): mesmos atalhos do CAD de referência**, só em `body.disp-computador` (tablet e
  celular sem mudança); em conflito vale a referência (E = Flange de aresta, S no esboço = barra de atalhos e Spline = K,
  O → Shift+O, Ctrl+Shift+Z = Vista anterior); dicas dos botões e janela "Atalhos de teclado" mostram as teclas
  (`src/ui/atalhosCad.ts`).
- **Duplo clique = duplo toque** (dois toques no mesmo item em até ~0,45 s), em listas e no modelo.

## 4. Interface comum

- **Tema claro**. Vista sempre **ortográfica** (sem perspectiva; única exceção: "Ver pela câmera da foto" do WJGoldDiamond, J9b). Y para cima no CAD.
- Layout: barra superior → faixa de ícones da aba → abas; árvore à esquerda; barra de vistas flutuante;
  tríade no canto inferior esquerdo; barra de status embaixo.
- **Árvore ajustável** em Peça, Montagem e Desenho: arrastar a borda alarga; botão recolhe/expande
  (lembra a largura).
- Fluxo de CAD profissional: selecionar faces/arestas mostra a **barra de contexto**; comandos abrem o
  **painel de comando à esquerda** (no lugar da árvore) com ✓/✕ e o **canto de confirmação** no viewport;
  campos rosa recebem a geometria tocada; esboços consumidos ficam aninhados no recurso; barra de
  retrocesso.
- **Caixa de seleção ativa** (15/11/2026, pedido do Johann): todo comando abre com a primeira caixa vazia já
  ativa (rosa); com pré-seleção, cada item vai para a caixa certa e a próxima vazia fica ativa; ao encher uma caixa
  de um item só, a vez passa para a próxima. **Filete/Chanfro**: barra de seleção rápida ao tocar uma aresta
  (arestas da face, do recurso, todas côncavas / todas convexas), com prévia e Desfazer antes do ✓.
- **Planos padrão começam ocultos** em todos os ambientes (olho fechado na árvore; na Montagem a pasta
  "Planos e origem" tem olho para mostrar/ocultar tudo).
- **Início limpo**: o app abre sem documento (Novo/Abrir e recentes). Novo abre a escolha do ambiente.
- **Várias janelas** (04/11/2026): com um documento aberto, abrir/criar outro (peça, montagem, desenho,
  do cofre ou do aparelho) vai para uma **janela nova**; a atual não fecha. Salvamento automático e
  vínculo com o cofre são **por janela** (`chave@<id>`, id em `window.name`), além da chave comum.
  Montagem e desenho se atualizam do cofre ao voltar para a janela.
- Versão nova publicada com o app aberto: faixa "Versão nova do WJProMaster disponível → Atualizar".
- Número da versão ao lado do nome de cada app: `<package.json version>.<número da publicação>`.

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

## 6. WJCAD (Peça, Montagem, Desenho)

- **⚙ Configurações do WJCAD** (10/11/2026): engrenagem no canto direito da barra superior da Peça, da
  Montagem e do Desenho (e "Ferramentas → Configurações…" no menu) abre uma tela à parte, por seções:
  **Dispositivo** (perfil, toque longo, caixa flutuante), **Mouse e zoom**, **Esboço** (escala real 1:1,
  calibrar a tela, **Relações automáticas**), **Exibição** (estilo da vista 3D) e **Cofre**
  (atalho para Cópias do cofre). Vale na hora, guardado por aparelho, e as outras janelas abertas seguem a
  mudança. O item antigo "Ferramentas → Dispositivo" saiu (a janela de dispositivo só aparece na primeira
  vez). A ⚙ da página inicial continua como está.
- **Toolbox e faixa rolável** (27/11/2026, pedido C5): nova aba **Toolbox** depois de Avaliar (Peça e Montagem) com os itens de
  biblioteca (Biblioteca de componentes e Engrenagem; saíram de onde estavam); a faixa de comandos de toda aba e de todas as faces rola
  com barra visível embaixo, roda do mouse, arrastar e setas ‹ › (`src/comum/faixaRolavel.ts`).
- Áreas de comando: **Features, Sketch, Sheet Metal, Avaliar e Toolbox**. Nada de superfícies, soldas,
  moldes, simulação (o WJFlow é app separado).
- Especificação campo a campo e status em `docs/funcional/` (consultar antes de implementar; atualizar
  ✅/🟡/fase ao entregar). Lacunas priorizadas em `docs/funcional/referencia-introducao.md`.
- Referências a faces/arestas por **nome persistente** (15/11/2026, pedido do Johann: "como nos CADs
  profissionais"): face = recurso + entidade do esboço que a gerou (tampas = início/fim da extrusão), aresta = par
  de faces; a **assinatura geométrica** fica só de reserva (STEP importado, faces sem história) e as referências
  antigas migram sozinhas. Referência perdida = **aviso no recurso dizendo qual**, sem derrubar os seguintes.
  Esboço sobre a peça: as referências do modelo acompanham na reconstrução e encaixar ponto/linha na aresta da
  peça cria **Coincidente/Colinear** com ela (Ctrl suprime), também no 2º esboço sobre a face e com o símbolo
  antes de soltar. Corpos continuam por assinatura.
- **Importar**: STEP/STP/STL criam o recurso `importado`. STL com mais de 10 000 triângulos = **corpo de
  malha** (só exibido; janela "STL grande" oferece simplificar para sólido e, até 50 000 triângulos, **sólido na
  forma exata**, sem simplificar — 10/11/2026: simplificar pode abrir a malha e os cortes perderem material).
  Montagem STEP → `.wjasm`.
- **Dividir com corpos resultantes** (10/11/2026, pedido do Johann, como no CAD de referência): o plano corta em
  regiões (várias, se cruzar a peça várias vezes); a lista no painel destaca cada região ao tocar e marca quais viram
  corpos separados (as desmarcadas ficam juntas); a escolha fica no recurso por assinatura. Corpo de malha: o painel
  oferece "Converter em sólido" (forma exata ou simplificado).
- **STEP AP214/AP242 abre com as cores do arquivo** (04/11/2026), na Peça e na Montagem.
- **Cotas do esboço com teclado-calculadora** (09/11/2026; 10/11/2026: **abre pelo botão com símbolo de
  calculadora** na caixa do valor da cota): pequena calculadora ao lado da cota (normal ↔ científica,
  trigonometria em graus), sem subir o teclado do sistema. **15/11/2026 (pedido C4): o mesmo botão em todo campo
  numérico** — painéis de comando, ⚙ Configurações, caixas de valor do WJCAD e os campos das outras faces
  (componente comum); o campo continua aceitando "=expressão". Passo "− campo +" de contagem pequena fica sem
  o botão (não cabe; já tem − e +).
- **Padrão de esboço preso à semente** (03/12/2026, relato do Johann: "as instâncias saem indefinidas"): no Padrão
  linear e no circular de esboço, cada cópia fica ligada à semente pelas relações **Padrão linear (⊞) / Padrão
  circular (⟳)** (e Igual nos círculos): mudar a semente (arrastar, cota, raio) leva todas as cópias, que não deixam
  grau de liberdade; a cota do passo comanda todas as instâncias; centro do circular num ponto do esboço faz o padrão
  acompanhar o centro. Escolha da sessão (regra 1): relações no solver, não regeneração do padrão; padrões antigos
  ficam soltos (refazer para ganhar o vínculo). **Editável (03/12/2026, pedido do Johann):** duplo toque/duplo
  clique numa cópia ou no símbolo ⊞/⟳ reabre o painel com os valores atuais; ✓ regenera as cópias presas (N menor
  apaga as extras com relações/cotas; N maior cria vinculadas), ✕ não muda nada, Ctrl+Z desfaz a edição inteira;
  o grupo fica no esboço (salvar/reabrir mantém editável). **Aplicar padrão até (03/12/2026, decisão do Johann):**
  no linear (direção 1), "Até a referência" (linha do esboço, eixo ou aresta da peça) + Offset com sinal; passo
  calculado só leitura = (distância semente→referência ao longo da direção + offset)/(N−1). **Vínculo vivo:** se a
  referência se mover, as cópias acompanham (a última fica sempre na referência + offset; o passo é recalculado a
  cada resolução) e a cota do passo vira cota de referência (dirigida). `docs/funcional/sketch.md`.
- **Cotas do recurso no modelo** (15/11/2026, pedido C4): duplo clique/duplo toque na face, no **recurso na
  árvore** (como no CAD de referência; esboço continua abrindo para editar) ou no **corpo** mostra as cotas
  (esboços + D1/D2, ângulos…) editáveis no lugar, também depois de Mover corpo/Escala; valor conforme o campo do
  painel (ΔX negativo vale); recurso sem onde mostrar → aviso dizendo qual.
- **Filete de esboço** (10/11/2026): cantos vão para a caixa **"Entidades a filetar"** e são aplicados juntos,
  por padrão **iguais** (uma cota R controla todos); o canto tirado vira **canto virtual** (relações e cotas
  continuam nele: mudar o raio não move o perfil). Vale também para o chanfro de esboço.
- **Relações automáticas no esboço** (10/11/2026): ao desenhar e arrastar, como nos CADs profissionais —
  soltar um ponto sobre outro ponto/curva cria Coincidente; linha nova ganha Colinear, Horizontal/Vertical,
  Paralela ou Perpendicular (com linha ligada), tolerância ±1° e o raio de encaixe; o símbolo aparece antes
  de soltar; **nunca** relação redundante ou que superdefina (o solver confere). **Ligadas por padrão**,
  chave em ⚙ Configurações → Esboço; **segurar Ctrl** suprime no momento. Ctrl+Z tira a linha com as relações
  dela. Filete/chanfro de esboço aceitam canto unido por Coincidente (inclusive preso à origem).
- **Comprimento da linha na barra de status** (03/12/2026, pedido do Johann): com **exatamente uma linha** selecionada no esboço, a barra de status embaixo mostra "Comprimento X mm" (mesma formatação das cotas, até 3 casas, pt-BR) e acompanha o arrasto/alteração; qualquer outra seleção (nada, várias, arco, círculo, ponto) volta ao texto normal. Só linha por ora; arco/círculo dependem de pedido dele. `textoComprimentoSelecao` em `src/esboco/cotas.ts`.
- **Distância entre faces paralelas na barra de status** (03/12/2026, pedido do Johann): na Peça, com **exatamente duas faces planas paralelas** selecionadas (normais com ângulo ≤ 0,01°, mesmo sentido ou oposto; distância = projeção na normal entre os centros das faces, coplanares = 0), a barra mostra "Distância 12,5 mm" (mesma formatação das cotas, até 3 casas, pt-BR); duas faces planas **não paralelas** mostram "Ângulo 35°" (0°–90° entre os planos, `|cos|` das normais — o mesmo critério do Medir; acréscimo da central, 03/12/2026); qualquer outra seleção volta ao texto normal. Conta pura sobre a assinatura da face (sem kernel). Na Montagem não vale: lá a seleção é de componentes, não de faces. `textoDistanciaSelecao` em `src/distanciaFaces.ts`.
- **Esboço sobre a peça** (10/11/2026): **cota até aresta/vértice da peça não cria linha no esboço** (referência
  oculta, nunca entra no perfil; esboços antigos ocultam sozinhos a linha usada só por cota); **relação com a peça
  também não cria linha** (03/12/2026, decisão do Johann: "não quero que crie linhas, apenas relações"): encaixe
  na aresta/vértice e relação com a aresta da peça criam só a relação, referência oculta; referência visível só
  com **Converter entidades**; esboços antigos ocultam sozinhos ao abrir, sem perder relação, cota nem perfil; **o esboço vence a
  peça na seleção** (tocar de novo no mesmo lugar alterna para a aresta da peça embaixo); **caixa de seleção** no
  Espelhar, Deslocar e Padrões, com as mesmas regras do Selecionar.
- **Mesclar = um corpo quando se tocam por face** (10/11/2026): sobreposição ou face com face vira um corpo
  em todos os recursos com mesclar. A fusão **cola só ruído numérico (≤ 0,001 mm)**; folga real ou contato só
  por aresta/ponto fica como corpo separado, com **aviso** no recurso dizendo a folga (não esconder folgas).
  **Planos novos** a partir de face têm **origem fixa** (projeção da origem da peça), para o esboço não andar
  quando a face muda; planos antigos ficam como estão. Esboço avisa (sem bloquear) entidade **< 0,5 mm**.
- **✓/✕ de cada ferramenta do esboço** (10/11/2026): lado a lado no canto superior direito do painel
  lateral; ✓ (Enter) conclui/aplica e sai; ✕ sai desfazendo o que foi feito na ferramenta (comandos com
  seleção: cancela sem aplicar). **Esc seguro**: nas ferramentas de desenho o Esc só sai mantendo o desenho
  (como no CAD de referência; só o botão ✕ desfaz); nos comandos com seleção Esc = ✕. O par do canto da vista
  é **Sair do esboço / Descartar** (esboço inteiro), lado a lado e com ícone próprio. Tocar numa cota abre a
  caixa do valor com a Cota ou a Selecionar ativa; duplo clique/toque abre com qualquer ferramenta.
- **✕ num recurso novo** (09/11/2026): cancelar não deixa o recurso (nem recurso com erro) na árvore; o
  esboço volta a ficar solto.
- **Exportar = "Salvar como"** (07/11/2026): botão **Exportar** logo depois do 💾 Salvar (e no menu
  Arquivo); nada de STEP/STL no canto superior. Abre o **mesmo explorador do primeiro salvar**, já **na
  pasta onde a peça está no cofre** (peça ainda não salva: última pasta usada), com nome sugerido,
  **"Salvar como tipo"** (STEP ou STL; lembra o último) e o botão **No dispositivo** (baixa em Downloads).
  No cofre o arquivo exportado entra **publicado, sem GO-OUT**; nome repetido na pasta **substitui** e
  vira a versão seguinte (a anterior fica no histórico).
- **Aparência (cor)** (04/11/2026): painel com Aplicar em **Face / Corpo / Peça** (Peça) ou
  **Componente (nesta montagem) / Peça (documento)** (Montagem); paleta, cor do sistema, RGB ou HSV,
  hexadecimal, Remover aparência, prévia, desfazer. A face vence o corpo, que vence a peça, que vence o
  material. "Usar as cores do arquivo importado" liga/desliga. Estados de exibição: pendente.
- **Multicorpo**: pasta "Corpos sólidos"; menu do corpo pelo botão direito ou toque longo (dedo/caneta).
- **Escala real 1:1 no esboço** (05/11/2026): aba Sketch → Escala 1:1 ▾ (liga/desliga + Calibrar escala da
  tela…). Aparelho conhecido (tablet do Johann: **TCL TAB A1 Plus 9445X, 12,2", 2400×1600**) calibra sozinho pela ficha da tela; senão, calibração uma vez por aparelho pelas **medidas da área acesa da tela** (tela cheia com bordas marcadas, toque longo abre o pop-up dos lados A/B ou diagonal; proporção conferida) ou com régua; no esboço a vista fica de frente para o plano, travada
  em tamanho real (sem zoom nem rotação; dedo/meio arrastam). Traço da caneta = medida real. Detalhes em
  `docs/funcional/sketch.md` §7.
- **Régua em escala real** (30/11/2026, pedido do Johann): botões **Escala 1:1** (ver a peça em tamanho real) e **Régua** na aba **Avaliar** (e na barra de vistas da peça;
  02/12/2026: saíram do grupo Escala 1:1 da aba Sketch, que fica só para desenhar em 1:1). **Sem calibração nova**: usa a do Escala real 1:1. Faixa com traços de 1 mm, 5 mm e cm, dois ponteiros
  (Início I e Fim F) arrastáveis por toque, caneta ou mouse (também tocando/arrastando na faixa), leitura ao vivo em mm
  e cm, ±0,1 mm, "mm inteiro", Girar, Zerar, Calibrar e Esc. Não altera o modelo. Detalhes em `docs/funcional/sketch.md` §7.
- **Escala real 1:1 na vista 3D** (21/11/2026): botão na barra de vistas (atalho **1**), mesma calibração do
  esboço (sem calibração, pede antes). Zoom travado com aviso na roda/pinça; giro e pan livres; **F centraliza o
  ponto tocado sem mudar a escala**; desligar volta ao zoom anterior; estado lembrado por janela.
  **Botão "Só o modelo"** (02/12/2026) no canto superior direito da vista, só com a escala ligada: recolhe todas as barras e deixa só o modelo em 1:1; tocar de novo (ícone recolher) ou desligar a escala devolve tudo.
  `docs/funcional/sketch.md` §7.1.
- **Montagem** (04/11/2026): fora de comando, **mouse (esquerdo) ou caneta arrastam o componente
  flutuante**; clique sem arrastar seleciona; caneta parada abre o menu; **o dedo gira a vista** (mover com
  o dedo = comando Mover componente). Componente fixo não se move por arraste. Componentes de malha (STL)
  são selecionáveis e arrastáveis.
- **Biblioteca de componentes de fixação** (21/11/2026, pedido C2): na Montagem, comando "Biblioteca de componentes" (nome nosso)
  com busca e árvore (Parafusos, Porcas, Arruelas, Rebites, Pinos; ISO/DIN métricos M2–M30, passo grosso e fino, tabelas em
  `src/biblioteca/dados.ts`). Escolher tipo + tamanho + comprimento (lista do padrão, valor ou "sugerido pela espessura") gera a peça
  paramétrica no kernel (rosca cosmética por padrão, real opcional nos parafusos), **salva em CAD › Biblioteca com nome padronizado**
  ("Parafuso ISO 4762 M6x20") e **reaproveita se já existir**. Arrastar até um furo (ou armar e tocar) encaixa **concêntrico +
  coincidente** e oferece **"repetir em todos os furos iguais"**; arruelas/porcas empilham sozinhas. Propriedades (norma, descrição,
  material, massa) vão para a lista de materiais. Famílias de forma/cotas aproximadas ficam marcadas "≈" até o Johann conferir.
  `docs/funcional/biblioteca.md`.
- **Gerador de engrenagens** (25/11/2026, pedido C3): mesma Biblioteca, aba **Engrenagens** (e Features → Engrenagem na Peça). Tipos:
  retas, helicoidais, cremalheira, cônicas retas, sem-fim e coroa, internas. Entrada só do necessário (módulo, dentes, α 20°, largura,
  β e sentido, furo/cubo/chaveta DIN 6885, deslocamento x); diâmetros, distância entre centros e razão calculados e mostrados.
  **Perfil evolvente exato no kernel**; valores **no recurso "Engrenagem"** (editável); peça em **CAD › Biblioteca › Engrenagens**,
  reaproveitada. Par: distância e posição com o dente no vão; sem posicionamento de relação de engrenagem no solver (o par fica
  **travado**). **Cotas de diâmetro no modelo** (27/11/2026, pedido C6): caixas "Diâmetro externo", "Diâmetro primitivo" (e "interno" na interna) no painel; marcadas mostram a cota na vista, sem regenerar; guardadas nas preferências (padrão desmarcadas). Decisões técnicas (registradas no PR, pela opção mais simples/segura): cônica por Tredgold com face maior plana; sem-fim
  ZA; coroa sem garganta. `docs/funcional/biblioteca.md` §Engrenagens.
- Medir e propriedades de massa funcionam em corpos importados (STEP e malha STL).
- Arquivo `.wjcad` (abre `.jlscad`/`.cadt`). Chaves internas `jlscad:` ficam como estão.

- **Modelar/remodelar peça do Johann a partir de STL, foto ou anúncio** (18/12/2026): seguir `docs/global/modelagem-wjcad.md` (perguntas prévias, Opus, esboços 0 GL com variáveis globais, ordem filete × casca, conferência em Node, entrega em WJPDM_ENTRADA / IMPRESSOES_3D; nunca arquivo do Johann no repositório).

### Perfis aerodinâmicos e Asa (decisões do Johann, 25/12/2026)
- Catálogo: NACA de 4 e 5 dígitos por fórmula no app + **Importar catálogo** (`.zip` baixado por ele, guardado no aparelho/cofre); nada da UIUC no repositório; não raspar sites de perfis.
- Polares calculadas no app pela rede NeuralFoil (MIT), em Worker; **pesos gerados no build** (versão fixa + SHA-256, cache no CI, sem pesos o app publica sem polares e com aviso, offline depois do 1º uso, comando local para `pnpm dev`/`pnpm teste`); nunca no git. Também importar polar de texto do XFOIL/XFLR5. XFOIL não é portado.
- Primeiro veículo do assistente: aeromodelo convencional. Espessura mínima do bordo de fuga: 0,8 mm, editável (0 = original). Rótulo "Pré-dimensionamento"; nada de aeronave tripulada.
- Fatias F1–F8 em sequência (`docs/funcional/aerofolios.md` §11); sem pausa para teste depois da F4 (25/12/2026): a ordem é F4 → lacuna 1 (Definir totalmente) → F5; a F5 só depois da lacuna 1 publicada. A F3 foi dividida em F3a (Asa por tabela) e F3b (curvas da §7.4, painel mínimo e tablet). Asa guiada por curvas (§7.4): motor na F3b, painel na F4.
- **Torção da Asa** (25/12/2026): washout/wash-in por estação, com o **eixo escolhido em cada uma** (% da corda, padrão 25; positivo = nariz para cima), e **vários perfis na mesma asa**, um por estação (F3c); atalho **"Distribuir torção"** (raiz e ponta, meio pela posição na envergadura, editável depois) na F4.

### Cotas e campos ligados a variável global (decisão do Johann, 11/12/2026)
- Tudo que depende de variável global (cota do esboço, cota do recurso no modelo, campo numérico de painel, caixa de valor) mostra um **globo SVG nosso** (traço fino, cor do texto) antes do número; dica "Variável global Vao = 14,5". Expressão com conta também ganha o globo (a dica mostra a expressão).
- Editar o número de algo ligado a **uma variável** muda a **global** (leva todas as cotas/campos; a caixa avisa "Muda também N"); ligado a **expressão com conta**: a caixa mostra a expressão editável. **Desvincular** (caixa/painel) tira o vínculo só dali. Ctrl+Z desfaz a mudança da global inteira.

## 7. Outras faces

- **WJWrite** (04/11/2026): **folhas separadas na tela, como num processador de texto**: cada página é uma
  folha com vão entre elas; o parágrafo continua na folha seguinte **linha a linha**; cabeçalho, rodapé e
  "Página X de Y" em cada folha; quebra de página manual leva o texto à folha seguinte. Pendente:
  viúvas/órfãs e "manter com o próximo".
- **WJVideoMaker** (05/11/2026): nova face de edição de vídeo e fotos, inspirada funcionalmente num
  editor de vídeo de consumo avançado (nome do produto de referência nunca na UI; predefinições de
  exportação sem nomes de redes sociais). Mídia do Google Drive (seletor do Google, mantendo o escopo
  `drive.file`), pasta do dispositivo, pendrive e galeria. Especificação e roteiro V0–V6 em
  `docs/global/wjvideomaker.md`. Decisões: **todos os arquivos no cofre do WJPDM** (06/11/2026,
  "use a mesma pasta do WJPDM, centralize todos os arquivos lá": projetos, vídeos, fotos, áudios e
  exportações; importar copia para o cofre; vídeo/foto/áudio entra como **arquivo de mídia**: uma
  cópia só por lugar, sem versões nem duplicata no banco do aparelho), **1080p** no tablet (4K só no computador), exportação no cofre **sem versões**, extensão
  `.wjvid`, pasta "Vídeos". V0 (teste do aparelho, `video/aparelho/`) entregue e medido no TCL: até 1080p por hardware,
  2 vídeos 1080p simultâneos, 4K com proxy, exportação MP4 H.264 + AAC (≈ 1,4 min por minuto).
  **08/11/2026 (Johann): "apenas um editor de vídeo"** — cortar, reduzir o tempo, acelerar e reduzir o
  vídeo, juntar vídeo com imagem, texto sobre imagens e vídeos; **os arquivos vêm do próprio aparelho
  ou do WJPDM** (nada de analisar pastas; o seletor do Google Drive foi dispensado). **V1 entregue**
  (editor em `video/`): importar do aparelho/WJPDM, pista magnética de vídeos e fotos + pista de textos,
  dividir/aparar/mover/excluir, velocidade 0,1×–10× e "duração na linha do tempo", texto arrastável no
  vídeo, exportar MP4 (resolução, qualidade ou tamanho máximo) para o aparelho, Compartilhar ou o
  WJPDM (reexportar com o mesmo nome substitui, sem versões), projeto `.wjvid` no cofre.
- **WJCalcEng** (07/11/2026): face para guardar as formas de calcular do curso de engenharia do Johann.
  Uma calculadora por módulo; a primeira é o **centro de gravidade em 2D**. **O desenho é o esboço do
  WJCAD** (07/11/2026: "exatamente igual ao Sketch do CAD 3D, com os mesmos recursos e relações com os
  objetos e com a origem"): o mesmo editor, faixa Sketch, painel à esquerda, relações, cotas e solver,
  numa vista só 2D. A diferença é o **painel lateral direito**: **massa única** (um material: densidade
  × espessura) **ou massa de cada figura**, com o CG de cada figura (região fechada; contorno dentro de
  outro = furo) e do conjunto, momentos de inércia de área e de massa e memória de cálculo. Calculadoras **organizadas por matéria** com **lupa de pesquisa** no seletor (07/11/2026). **Todas as
  calculadoras pedidas entregues (08/11/2026)**, sempre com a **resolução passo a passo**: equações de 1º
  e 2º grau, sistemas, inequações, matrizes 3×3 por Cramer e Gauss, multiplicação de matrizes, leis de
  Newton, plano inclinado, atrito e trabalho. **10/11/2026: derivada, integral indefinida e definida**
  (simbólicas, com a regra de cada passo; primitiva sempre conferida derivando — resposta errada não
  aparece) e a **escrita de equações**: fórmula formatada enquanto se digita, **teclado matemático** e o
  **Editor de equações** (texto/LaTeX). Detalhes em `docs/global/wjcalceng.md`.
- **WJGoldDiamond** (07/11/2026): face de **modelagem 3D de joias** (nome do Johann). Construtores
  paramétricos no mesmo kernel do WJCAD: aro por tamanho (BR/ISO/EUA), perfis e afunilado, cabeça
  "gema primeiro" (garras ou inglesa), pavé (graduado, fileiras, eternidade, contas ou trilho),
  gravação interna/externa, torção, facetado/frisos, ocar, contração e canais de fundição, ficha
  técnica e preço. Booleanas sempre conferidas pelo volume (`segura`). Arquivo `.wjgd`, pasta "Joias".
  Detalhes e roteiro (J8: escultura, halo, brinco/pingente) em `docs/global/wjgolddiamond.md`.
  08/11/2026 (J7, pedido do Johann: "modelar o anel do jeito que eu preciso", não só predefinições):
  **ornamentos desenhados com o esboço do WJCAD** viram fios envolvidos no aro (Ø e altura por fio,
  simetria, pontos = bolinha ou pedrinha em inglesa), ponta da garra (bolinha/alongada/dupla) e aro dividido.
  08/11/2026 (J8, pedido do Johann): **escultura livre em malha** unida à joia (pincéis com a caneta, dedo
  navega; peso e STL pela união de malhas `manifold-3d`).
  21/11/2026 (J9a, pedido do Johann: modelar a partir de uma foto o anel "ANEL AMOR"): **gemas livres** (qualquer
  lapidação num ponto livre, girada/inclinada, garras próprias com V nas pontas da navete ou inglesa, simetria por
  gema, posicionar tocando na vista) e o modelo **"Anel folhas com oval"** (BR 10, 9 gemas, ~3 g em ouro 750).
  25/11/2026 (J9b, mesmo pedido: anel igual ao da foto, pronto para resina e fundição, tudo em parâmetros): **foto de
  referência guardada só no `.wjgd`** (nunca sai do aparelho), vista fixa com escala pela medida ou **câmera alinhada**
  por pares de pontos; a **perspectiva só existe no modo "Ver pela câmera da foto"** (fora dele a vista continua
  ortográfica); **fios avançados**, **folhas paramétricas** e **concordância** que só acrescenta metal nas junções.
- **WJSlicer3D** (08/11/2026): face para **orçar impressão 3D de STL**: tempo de impressão e material
  (g, m, custo), **sem G-code e sem envio para a impressora**. **15/11/2026 (Johann): só duas impressoras,
  Bambu Lab P1S e Anycubic Kobra 3** (bico 0,4, perfis de fábrica de camada, velocidades, acelerações e fluxo
  máximo), e o tempo vem de **fatiamento real com código nosso** (perímetros, preenchimento nos padrões
  principais, topo/fundo, suporte normal e em árvore, borda/saia, acelerações, vazão, deslocamentos, trocas de
  camada), meta de **±5 % do fatiador de referência** nas mesmas configurações. O fatiador de referência é de
  código aberto AGPL: **proibido copiar código; o nome dele nunca aparece**. Prévia das camadas com deslizante,
  tempo por tipo de caminho, várias peças (cópias) na mesa; fatiamento no worker (o tablet não trava);
  calibração do tempo por impressora continua. **16/11/2026 (pedido do Johann): pintura de até 4 cores** (pincel,
  balde por face/região/ângulo, corpo inteiro, borracha; **caneta pinta, dedo navega**; desfazer), **custo da
  cor no orçamento** (trocas por camada, purga por troca editável por impressora, torre de purga, tempo de cada
  troca, tudo somado ao material por cor e ao tempo), **cores e filamentos** (cor + material + R$/kg) no projeto,
  preparados para a biblioteca de custos (S3), e **projeto `.wjslc` guardado no cofre** (pasta "Impressão 3D"). Os nomes das impressoras aparecem só na lista de máquinas,
  como dado técnico. STL do cofre, do aparelho ou do WJCAD (menu → Estimar impressão 3D). Detalhes em
  `docs/global/wjslicer3d.md`. **16/11/2026 (pedido do Johann): biblioteca de custos, orçamento e proposta comercial.** O
  cálculo é o da planilha **MATRIZ_V01** (do Drive dele, não versionada): o lucro é **markup sobre o custo** (preço = custo ×
  fator; faixas 1,8 a 10), valores arredondados para cima em centavos, líquido = bruto − 30 % ("oferta"). **Biblioteca de
  custos** = categoria (Material comprado, Mão de obra H-H, Serviço, Filamento, Máquina), nome, unidade, custo por unidade e lucro
  padrão %, com incluir/editar/duplicar/desativar/buscar; **um arquivo só no cofre** (`Biblioteca de custos.wjcus`, Impressão 3D),
  igual em todos os aparelhos; itens com código do WJERP entram por "Importar do WJERP". **Orçamento**: linhas da impressão
  (filamento por cor, energia e desgaste da máquina) + itens da biblioteca com quantidade; lucro % editável por linha; **valores
  gravados no orçamento** (mudar a biblioteca não muda orçamento antigo). **Proposta comercial** gerada no WJWrite a partir do
  modelo do .docx dele, salva no cofre (Documentos › Propostas), com a vista isométrica automática de cada peça e as vistas
  guardadas no WJCAD (menu → "Guardar esta vista para a proposta"); exporta PDF (imprimir) e **DOCX** (botão novo do WJWrite).
  **06/12/2026 (relato do Johann): fatiar só por pedido**, como nos fatiadores profissionais — botão **Fatiar** (≥ 44 px) e Ctrl+R;
  carregar/posicionar/girar/configurar não fatia, o resultado anterior fica **marcado como desatualizado** (não some), mudança durante o
  fatiamento o cancela, Início/Orçamento avisam; o **suporte aparece** na Prévia (pilha das camadas de baixo) e na mesa do Preparar.
  **18/12/2026 (PR #193, decisões confirmadas pelo Johann em 25/12):** "Alinhar ao Y" enche colunas ao longo de Y; "Repor" volta ao
  estado de antes do último Organizar; o Z do Mover fica fixo em 0; o painel de ferramentas do Preparar fica no canto de cima à direita.
  **Tempo (Slicer 2):** achar a diferença por tipo de linha e por camada contra o fatiador de referência antes de corrigir; corrigir a causa
  física, **nunca fator multiplicador geral**; nenhuma peça já medida pode piorar; sem o detalhamento da referência, pedir ao Johann o print
  ou o arquivo fatiado antes de calibrar.
- **WJTaskPlan — prazo da etapa ≤ prazo da tarefa** (10/11/2026; tarefa sem prazo = etapas sem limite):
  calendário da etapa limitado ao prazo da tarefa; data depois dele ou antecipar o prazo da tarefa avisa as etapas que passariam
  (com os nomes); dado já errado (antigo ou da sincronia) **não é alterado sozinho**: fica marcado e se corrige
  com um toque. **Alerta de mão dupla** (10/11/2026): todo conflito (prazo da tarefa, prazo da etapa ou selo
  do dado errado) lista as etapas afetadas e oferece **"Trazer as etapas para dd/mm (prazo da tarefa)"**,
  **"Usar dd/mm na tarefa (maior prazo entre as etapas)"** ou Cancelar. **Etapas sempre em ordem crescente
  de prazo** (reordenam sozinhas ao criar ou mudar a data; empate mantém a ordem manual; sem prazo no fim);
  a seta ↑ só move dentro da mesma data; etapas feitas ficam no lugar delas. Regra nas funções puras
  (`src/tarefas/regras.ts`), a interface só pergunta. Detalhes em `docs/global/taskplan.md`.
- Especificação e estado de cada face: `docs/global/<face>.md`.

## 8. Hospedagem, versão e offline

- Hospedagem em uso: **GitHub Pages** (`https://johann-sicherl.github.io/WJProMaster/`), publicada pelo
  GitHub Actions a cada merge no `main` (check, teste, build). Cloudflare Pages fica para depois.
- Kernel de uma thread (`replicad_single`): não precisa de `crossOriginIsolated`.
- Offline: service worker com precache; o kernel `.wasm` é guardado quando o WJCAD termina de carregá-lo.
  **Páginas e arquivos vêm do cache primeiro** (06/11/2026): abrir não espera a rede (Wi-Fi sem internet
  deixava o app pendurado); versão nova continua chegando pela faixa "Atualizar". Chamadas ao Google Drive
  têm limite de tempo (15 s; envio 2 min): rede pendurada não trava a sincronia nem o salvar.
  **Sincronia sempre termina** (02/12/2026, "Sincronizando…" por minutos no tablet): cada operação de cada cópia
  tem prazo; a cópia que não responde fica de fora com o motivo ("pasta do dispositivo não respondeu em 60 s") e as
  outras recebem tudo; teto geral de 6 min; a falha aparece como mensagem e na linha "Última: …".

## 9. Pendências que dependem do Johann

- PORTA_CANETA (exportação com arestas não-manifold, extrusão que não funde, corpo que some no corte):
  aguardando o ZIP com o STL original e o `.wjcad`.
- Estados de exibição (aparência por estado): ainda não pedido para implementar.
- **Imagem → modelo 3D**: **fase 1 entregue (08/11/2026)** — gerador próprio por silhuetas (casco
  visual), offline, no tablet; fotos com **fundo liso sempre** (decisão do Johann). Página `cad/imagem3d/`
  (Peça → menu → "Imagens → modelo 3D"). Fase 2 (acabamento por IA num servidor com GPU) fica para a
  **G5**. Detalhes em `docs/global/cad.md` §5.
