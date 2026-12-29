# Regras — só a central

> Parte das regras do WJProMaster. Ler as seções do assunto, pela "Leitura inicial" do núcleo `docs/global/regras.md`.
> Os números das seções são os do conjunto (o que falta aqui está no núcleo ou noutro arquivo de `regras/`).
> `central.md` citado no texto é `docs/global/central.md`. O que toda filha cumpre (teto de 200 mil, troca a
> 150 mil com resumo de passagem, perguntas pela central) fica no núcleo.

## 1. Como trabalhar — orquestração

- **Vale primeiro (Johann, 29/12/2026):** o "Método de trabalho" do núcleo. Onde os itens abaixo disserem outra coisa, vale ele:
  troca a **150 mil** (não ~180 nem ~200 mil), Sonnet para registro e texto, Opus para geometria e cálculo, publicação em lote.
  A central cumpre assim (escolha da central): registro e documentação vão para uma conversa Sonnet; o prompt de cada filha traz um assunto, um
  resultado e as seções das regras a ler; a central mede o próprio contexto antes de cada tarefa. A central continua Opus.
- **Pausa da Aeronave (Johann, 29/12/2026):** está em pausa pelo limite semanal; não abrir nem retomar outras conversas até ele
  mandar continuar. A renovação da semana, sozinha, não encerra a pausa.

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
  - **Pedido já liberado:** todo prompt da central diz que mensagens da central valem como do Johann (senão a
    conversa trava pedindo o "pode enviar" dele). Para segurar uma conversa e deixar a central liberar, o Johann
    escreve nela "espere; a central vai te liberar".
  - **Toda central é Opus, sempre (Johann, 03/12/2026).**
  - **Dois Opus em paralelo (Johann, 25/12/2026):** conferir a janela de 5 h com frequência; a 70 %, push das duas e **pausar a trilha B primeiro**.
  - **O máximo de conversas ao mesmo tempo, por padrão (Johann, 26/12/2026):** "usar o maior numero de conversas ao mesmo
    tempo, se possível, para irmos mais rápido, se isso for causar erro, desconsidere minha sugestão, sempre a prioridade
    é a qualidade". Aplicação (escolha da central): em paralelo só o que não mexe nos mesmos arquivos; ligações em
    `src/model.ts`, `src/main.ts` e `src/kernel/regenerar.ts` vão em sequência; continuam os 2 Opus no máximo e o teto de uso.
  - **Rodada da Aeronave (Johann, 26/12/2026):** "Faça tudo direto, usando o máximo de conversas paralelas possíveis para ganharms tempo, mas sem perder qualidade." e, com 6 % da janela e 40 % da semana usados, "Temos muita folga". Aplicação (escolha da central): nessa rodada, até 5 Opus ao mesmo tempo, em arquivos separados, mais as Sonnet; o teto de 70 % continua.
  - **Máximo de conversas em paralelo (Johann, 27/12/2026):** "usar o máximo de conversas possíveis sem perder a qualidade, para
    ganharmos tempo de processamento". Aplicação (escolha da central): sem número fixo, nem de Opus; o que limita é a qualidade.
    Em paralelo só o que não mexe nos mesmos arquivos (`src/model.ts`, `src/main.ts` e `src/kernel/regenerar.ts` em sequência),
    cada conversa com tarefa única e pequena, e o teto de uso. Substitui os limites de 2 e de 5 Opus acima. A liberação e os
    limites dela estão no núcleo ("Autonomia").
  - **Fila aberta de uma vez (Johann, 27/12/2026, 20h11, com 30 % da semana e 22 % da janela de 5 h usados):** "Pode abrir tudo,
    não tenho expectativa de usar hoje a não ser para este fim". Aplicação (escolha da central): abrir já tudo o que pode ir em
    paralelo, sem segurar por ritmo; o teto de 70 % continua. **Limite medido:** com 9 filhas ativas mais a central, a décima
    foi criada mas a nuvem recusou iniciá-la; ela guarda o prompt e começa com uma mensagem quando outra terminar.
  - **Rede dos fabricantes (Johann, 27/12/2026):** 24 endereços de fabricantes de aeromodelo liberados no ambiente das sessões, só
    para ler as medidas da base de componentes. Lojas, eCalc e bancos de dados não foram liberados. Site que recusa leitura
    automática (APC, 403) não é contornado: usar outra marca ou pedir o arquivo ao Johann.
  - **Dados antes de começar:** tarefa que dependa de medida, arquivo ou número do Johann só abre depois de a
    central cobrar esses dados (ou com registro explícito de que segue sem eles).
  - **A central pode fazer o merge** de um PR de conversa parada por limite, com CI verde e `expectedHeadSha`,
    quando o Johann autorizar (25/11: C3, #151).

**Fila e escopo do WJSlicer3D** (dependências, escopo reduzido, decisões de 02/12/2026): `regras/wjslicer3d.md`.
