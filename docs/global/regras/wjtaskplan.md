# Regras — WJTaskPlan

> Parte das regras do WJProMaster. Ler as seções do assunto, pela "Leitura inicial" do núcleo `docs/global/regras.md`.
> Os números das seções são os do conjunto (o que falta aqui está no núcleo ou noutro arquivo de `regras/`).

## 7. Outras faces — WJTaskPlan

- **WJTaskPlan — prazo da etapa ≤ prazo da tarefa** (10/11/2026; tarefa sem prazo = etapas sem limite):
  calendário da etapa limitado ao prazo da tarefa; data depois dele ou antecipar o prazo da tarefa avisa as etapas que passariam
  (com os nomes); dado já errado (antigo ou da sincronia) **não é alterado sozinho**: fica marcado e se corrige
  com um toque. **Alerta de mão dupla** (10/11/2026): todo conflito (prazo da tarefa, prazo da etapa ou selo
  do dado errado) lista as etapas afetadas e oferece **"Trazer as etapas para dd/mm (prazo da tarefa)"**,
  **"Usar dd/mm na tarefa (maior prazo entre as etapas)"** ou Cancelar. **Etapas sempre em ordem crescente
  de prazo** (reordenam sozinhas ao criar ou mudar a data; empate mantém a ordem manual; sem prazo no fim);
  a seta ↑ só move dentro da mesma data; etapas feitas ficam no lugar delas. Regra nas funções puras
  (`src/tarefas/regras.ts`), a interface só pergunta. Detalhes em `docs/global/taskplan.md`.
