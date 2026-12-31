# WJProMaster — contexto para o Claude

> **Ecossistema WJProMaster** (nome oficial do conjunto, definido pelo Johann). Faces:
> **WJCAD** (este app, antigo JLSCAD), **WJPDM** (diretório/cofre do WJCAD), **WJPlan**
> (planilhas), **WJWrite** (documentos), **WJApresentation** (apresentações), **WJCronProject**
> (cronogramas), **WJCalcEng** (cálculos de engenharia do curso; `docs/global/wjcalceng.md`), **WJERP** (ERP SaaS ligado ao WJPDM/WJCAD), **WJFlow** (escoamento de ar nas
> peças do WJCAD; `docs/global/wjflow.md`), **WJTaskPlan** (tarefas em pastas, escritas à mão;
> `docs/global/taskplan.md`) e **WJVideoMaker** (edição de vídeo e fotos; especificação em
> `docs/global/wjvideomaker.md`; editor V1 em `video/` + teste do aparelho V0), **WJGoldDiamond** (modelagem 3D de
> joias; `docs/global/wjgolddiamond.md`) e **WJSlicer3D** (tempo e material de impressão 3D de STL, sem
> G-code; `docs/global/wjslicer3d.md`). Tudo roda no **celular, tablet e
> notebook/computador**. Visão, arquitetura (monorepo), roteiro **G0–G8** e especificação de cada
> face estão em **`docs/global/`**; o prompt de trabalho está em `docs/global/prompt-mestre.md`.
> Até a fase G0 (monorepo), tudo fica neste repositório: o WJCAD (descrito abaixo) e as primeiras
> versões locais das outras faces (tabela em `.claude/skills/wjpromaster-mapa/tecnico.md`). As regras de inspiração sem
> cópia valem para todas as faces: nomes registrados de terceiros ficam proibidos na UI;
> importar e exportar formatos abertos é permitido. Os nomes das faces são decisão do Johann
> (WJWord → WJWrite e WJAirFlow → WJFlow em 28/10/2026; notas de marca em `docs/global/README.md` §6).

> **Regras consolidadas: leitura inicial curta, por assunto (29/12/2026) — antes de cada tarefa, ler `docs/global/regras.md` do
> começo até o fim dos índices e, inteiras, as seções que eles apontarem ali e em `docs/global/regras/`** (fonte única de tudo o
> que já foi decidido: como trabalhar, aparelhos, interface, cofre, explorador, CAD, outras faces).
> Não deduzir além dele; na dúvida, perguntar. Mudou uma regra: atualizar o arquivo no mesmo PR.

## Regras 001 (definidas pelo Johann, 26/10/2026 — valem sempre)

1. **Postura de otimização e melhor experiência de uso (UX):** propor o caminho mais simples,
   rápido e leve para o usuário e para o código.
2. **Discordar quando fizer sentido:** se um pedido não tiver lógica operacional ou impactar
   muito o projeto (desempenho, arquitetura, manutenção), dizer isso claramente, explicar o
   motivo e propor uma alternativa antes de implementar.
3. **Perguntar quando houver dúvida** real de requisito, em vez de supor.
4. **Cautela e precisão:** validar cada mudança (testes, build, verificação no navegador quando
   for interface) e relatar o resultado com fidelidade.
5. **Eficiência e desempenho** em tudo: código enxuto, sem trabalho desnecessário na thread da UI,
   sem dependências supérfluas.
6. **Publicação até o fim, sem trabalho manual do Johann:** depois de `pnpm check && pnpm teste:afetados &&
   pnpm build` (31/12/2026: aqui só os testes que a mudança afeta; a suíte inteira é obrigatória no "Verificar PR"), fazer commit, push, abrir o PR para `main`, acompanhar o CI, corrigir o que falhar
   e **fazer o merge** quando estiver verde (isso publica no GitHub Pages e no Cloudflare Pages).
   Ele não deve precisar entrar no GitHub nem no Cloudflare. Só parar para perguntar se algo
   exigir decisão dele ou acesso que a sessão não tem.
7. **Menor trabalho possível para o Johann acessar as atualizações** (04/11/2026): toda entrega pronta
   é publicada (PR → merge → deploy conferido) sem esperar pedido, **em lote; só o urgente sai sozinho** (29/12/2026; antes, na hora); ele só abre o app e toca
   "Atualizar". Entregas são testadas simulando o **tablet** (toque, 1280×800, perfil Tablet).
8. **Tudo em português**, inclusive as descrições dos comandos que o Claude executa.
9. **Aprimorar todo pedido antes de agir** (07/11/2026): a cada mensagem do Johann, a primeira coisa
   da resposta é um bloco curto **"Pedido aprimorado"** (até ~8 linhas): objetivo em uma frase;
   escopo (o que entra e o que fica de fora); arquivos/especificação envolvidos (pela skill
   `wjpromaster-mapa`); critério de pronto (como será validado, inclusive no tablet); riscos ou
   alternativa melhor (regra 2). Depois **repensar em cima do pedido aprimorado** — se ele mostrar
   um caminho mais simples, uma contradição com `regras.md` ou uma dúvida real, ajustar o plano ou
   perguntar (regra 3) — e só então executar o pedido aprimorado. Pergunta simples ou conversa:
   uma linha só basta.
10. **Skill `wjpromaster-mapa` sempre** (`.claude/skills/wjpromaster-mapa/`): o mapa curto (`SKILL.md`, índice por assunto) é
   **injetado inteiro no início de toda sessão** pelo gancho `SessionStart` de `.claude/settings.json` (também ao
   retomar e depois de resumir a conversa); se não aparecer no contexto, invocar a skill **antes** de
   procurar com grep/find. Abrir o arquivo do assunto em `mapa/` (31/12/2026: arquivo por arquivo, com os testes) e ir direto ao código; detalhes técnicos, stack, tabela das faces, roteiro e observações ficam em `tecnico.md`
   (ler só a seção da tarefa). **Manter a skill viva no mesmo PR**: arquivo criado, renomeado ou removido
   → linha no arquivo do assunto em `mapa/`; decisão técnica nova, armadilha descoberta ou fase entregue → `tecnico.md` (e
   `docs/global/regras.md` se for decisão do Johann). A conferência `scripts/teste-mapa.ts` (dentro do
   `pnpm teste` e do CI) falha se um arquivo de `src/` ou um teste ficar fora do mapa, se o mapa citar
   arquivo que não existe ou se o mapa curto passar de 9.500 bytes (o sistema corta a injeção acima de 10.000 caracteres).
11. **Qualidade acima de economia** (08/11/2026): priorizar sempre a qualidade e o aprimoramento do
   software com o **menor risco possível**; toda entrega coberta por testes (motor em Node, interface no
   navegador simulando o tablet), boa experiência de uso e assertividade. Nunca cortar testes
   ou validação para poupar tokens. As regras são lidas pela "Leitura inicial" de `docs/global/regras.md` (29/12/2026;
   antes, inteiras a cada tarefa) e a skill `wjpromaster-mapa` é invocada sempre. Economizar só no que não tira qualidade (ir direto ao
   arquivo certo, ler o trecho necessário dos arquivos grandes).

12. **Contexto: teto de 200 mil tokens, SEMPRE, em qualquer conversa** (02/12/2026, o Johann repetiu várias vezes — não
   esquecer): nenhuma conversa (central ou filha) passa de **200 mil tokens**. Uma conversa por assunto, de tarefas pequenas; a **150 mil** (29/12/2026; antes ~180 mil): push, resumo de passagem,
   conversa nova e **arquivar a anterior na hora**, sem o Johann pedir. Conferir `context_usage.used_tokens` (get_session)
   ANTES de cada tarefa e a cada resposta ao Johann. Junto com as regras 1, 5 e 11: otimizar e aprimorar, qualidade acima de
   consumo, **vários agentes por tipo de tarefa** (Haiku só leitura · Sonnet interface, registro e texto · Opus geometria e cálculo), usar a skill
   `wjpromaster-mapa` como índice (RAG) em vez de varrer o código, e criar/arquivar conversas automaticamente. Se a sessão
   não puder criar conversa (limite de linhagem 8, permissão negada), **avisar o Johann de imediato** com o texto pronto
   da conversa nova — não seguir trabalhando acima do teto.

Responda sempre em **português (Brasil)**. O dono do projeto é o Johann, engenheiro mecânico
que usa CAD paramétrico profissionalmente; trate-o como usuário avançado de CAD.
**Resposta ao fim de cada entrega** (10/11/2026): resumo curto (o que entrou, como usar, pendências) e o
link do PR; **código completo só quando ele pedir** (aí o arquivo/bloco inteiro, não diff parcial).


## Essencial (o resto em `.claude/skills/wjpromaster-mapa/tecnico.md`)

- Vite + TypeScript, DOM puro; kernel OpenCascade (`replicad`) em Web Worker; esboço com PlaneGCS;
  Three.js com **Y para cima** e projeção ortográfica; várias páginas (início `/`, WJCAD `/cad/`, uma por face).
- **pnpm** (nunca npm). Comandos: `pnpm dev` · `pnpm check` · `pnpm teste:afetados` · `pnpm teste` (todos) · `pnpm build`.
  Antes de cada commit: `pnpm check && pnpm teste:afetados && pnpm build`; sem "Verificar PR" verde (suíte inteira) não há merge.
- Publicação: merge no `main` → GitHub Actions → `https://johann-sicherl.github.io/WJProMaster/`.
- Fase atual: Fases 1–3 entregues, quase toda a 5 antecipada, núcleo da 4 (Sheet Metal) entregue;
  pendências e estado em `docs/funcional/README.md` e no fim de cada `docs/global/<face>.md`.
  WJGoldDiamond: J0–J9b entregues (J9b: foto de referência, fios avançados, folhas e concordância, 25/11/2026); J10 é o próximo.
