# Regras — WJSlicer3D

> Parte das regras do WJProMaster. Ler as seções do assunto, pela "Leitura inicial" do núcleo `docs/global/regras.md`.
> Os números das seções são os do conjunto (o que falta aqui está no núcleo ou noutro arquivo de `regras/`).

## 7. Outras faces — WJSlicer3D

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

## 1. Como trabalhar — fila e escopo do WJSlicer3D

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
