# Comparação de comandos: CAD de referência × WJCAD

Pedido do Johann (03/12/2026): ele mandou a lista completa de menus e comandos do CAD de referência
e pediu para analisar e comparar com os recursos do WJCAD. Este arquivo é só **documentação**.

- **Como foi feito:** status de `docs/funcional/*.md`, `referencia-introducao.md`, `regras.md` §3 e §4, `regras/wjcad.md` §6,
  `docs/global/cad.md`, e conferência pontual no código (`src/model.ts` com os tipos de recurso,
  `src/ui/esquemas.ts`, `cad/index.html`, `src/main.ts`, `src/esboco/`, `src/montagem/`, `src/desenho/`).
  Onde a especificação e o código discordam, vale o que o código mostra e a divergência está anotada.
- **Nomes:** "CAD de referência" para o produto; os comandos aparecem com o nome que usamos em português
  e, quando ajuda a casar com a lista do Johann, o termo em inglês entre parênteses.
- **Atalhos** do CAD de referência ficam entre colchetes só quando o WJCAD tem um atalho equivalente
  (o WJCAD usa os seus: Ctrl+1…8, Espaço, F, S, Ctrl+B, Ctrl+Z/Y/S; ver `regras.md` §3).
- **Atalhos implementados (03/12/2026):** no perfil **Computador** os atalhos entre colchetes já valem
  (Ctrl+E, Shift+E, Alt+L, Alt+M, Ctrl+Alt+S, B, E, Ctrl+D, Shift+M, Alt+A, U, Ctrl+Shift+Z, Ctrl+Espaço, Z, F9, S;
  no esboço L, R, C, K, Shift+O, J, T, X, D, Alt+M, Alt+H/V/P, Ctrl+Alt+C); tabela em `src/ui/atalhosCad.ts`.
  Continuam sem atalho os comandos que não existem (O, Y, N, Ctrl+H, F4, Ctrl+F, Ctrl+T) e F10/F11/F3/G.
- **Gestos de mouse (guia radial): o Johann não quer** (`regras.md` §3). Não entram na comparação.

Legenda: ✅ tem · 🟡 parcial · ❌ falta · ⛔ fora do escopo por decisão do Johann.

## 0. Fora do escopo (⛔ em bloco, por decisão do Johann)

| Grupo | WJCAD | Observação |
|---|---|---|
| Superfícies (criar, espessar, corte com superfície, superfície a partir de malha, ressalto/corte por contorno) | ⛔ | `regras/wjcad.md` §6; contorno em `features.md` §6 |
| Moldes (linha de partição de molde, núcleo/cavidade, rebaixo de molde) | ⛔ | |
| Soldas e estrutura (weldments / structure system, símbolo de solda) | ⛔ | |
| Simulação e Flow Simulation | ⛔ | o WJFlow é app separado (`docs/global/wjflow.md`) |
| Macros | ⛔ | |
| Ajuda, pesquisa web e licença | ⛔ | só "Atalhos" e "Sobre e licenças" no menu |
| Luzes, câmeras, render e RealView | ⛔ | |
| MBD e TolAnalyst | ⛔ | |
| DriveWorks, Costing, Sustainability e Design Checker | ⛔ | |
| Publicação eDrawings | ⛔ | |
| Estados de exibição | ⛔ | pendente, não pedido (`regras/wjcad.md` §6) |
| Vista em perspectiva | ⛔ | só ortográfica, decisão (`regras.md` §4); tabela §3 repete a linha |

## 1. Arquivo

| Comando | WJCAD | Onde está ou o que falta |
|---|---|---|
| Novo (New) | ✅ | menu ☰ Arquivo → Novo…, escolhe Peça, Montagem ou Desenho |
| Abrir (Open) | ✅ | Abrir do cofre (WJPDM) e Abrir arquivo do aparelho (.wjcad, STEP, STL) |
| Recentes (arquivos e pastas) | 🟡 | recentes de arquivos na página inicial; pasta recente só como última pasta do explorador |
| Abrir desenho | ✅ | `.wjdrw` abre pelo mesmo Abrir; ao criar da peça, abre a página `cad/desenho/` |
| Fechar | ✅ | Arquivo → Fechar documento |
| Criar desenho da peça | ✅ | Arquivo → Criar desenho desta peça |
| Criar montagem da peça | 🟡 | Novo → Montagem e inserir a peça; falta o atalho direto na peça aberta |
| Salvar (Save) [Ctrl+S] | ✅ | 💾 Salvar (.wjcad), no cofre, com GO-OUT/GO-IN |
| Salvar como (Save As) | 🟡 | Exportar… (STEP/STL) usa o mesmo explorador; renomear a peça pelo nome do documento |
| Salvar tudo | ❌ | cada janela salva a sua; há salvamento automático por janela |
| Configurar página, Visualizar impressão, Imprimir | 🟡 | só no Desenho (PDF/impressão, SVG); na Peça não há |
| Imprimir 3D | ✅ | Arquivo → Estimar impressão 3D (WJSlicer3D) |
| Empacotar (Pack and Go) | 🟡 | Cópias do cofre (pendrive, Drive, tablet) leva peça e referências; sem "pacote" com renomear |
| Enviar para (Send To) | 🟡 | Abrir no WJFlow, Estimar impressão 3D e Drive; sem e-mail |
| Recarregar (Reload) | 🟡 | montagem e desenho atualizam do cofre ao voltar à janela; a peça não tem o comando |
| Localizar referências | 🟡 | aba Referências do arquivo no WJPDM (Contém / Onde é usado) |
| Propriedades do arquivo | 🟡 | código, descrição, material e massa no cartão do cofre; personalizadas por fórmula ⏸ (`cad.md` §2) |

## 2. Editar

| Comando | WJCAD | Onde está ou o que falta |
|---|---|---|
| Desfazer / Refazer (Undo / Redo) [Ctrl+Z/Y] | ✅ | barra rápida; também dentro do esboço |
| Repetir último comando [Enter] | 🟡 | 📌 manter aberto repete o comando ao confirmar; não há Enter fora de comando |
| Selecionar tudo | 🟡 | só no esboço (Ctrl+A); na peça não |
| Recortar / Copiar / Colar recurso | ❌ | copiar/colar recursos entre peças não existe (Mover/Copiar corpo é outra coisa) |
| Excluir (Delete) | ✅ | com "Confirmar exclusão" de filhos e absorvidos |
| Reconstruir (Rebuild) [Ctrl+B] | ✅ | menu e barra rápida |
| Reconstruir todas as configurações | ❌ | só a configuração ativa |
| Barra de retrocesso (Rollback), rolar para anterior/fim | ✅ | árvore: retroceder aqui, inserir no meio, rolar para frente/trás |
| Suprimir / Ativar (esta, todas, por configuração, com dependentes) | ✅ | por recurso e por configuração; dependentes entram na confirmação |
| Editar esboço | ✅ | árvore, menu de contexto, duplo clique |
| Editar plano do esboço | ❌ | trocar plano/face de suporte mantendo a geometria (`sketch.md` §1, F3) |
| Sair do esboço sem salvar | ✅ | canto da vista: Sair do esboço / Descartar |
| Tabela de projeto (design table) | 🟡 | Tabela de configurações na árvore; importar/exportar CSV ⏸ |
| Tabela de dobra | 🟡 | chapa usa material/espessura/raio/fator K; tabela própria e dedução F4 |
| Aparência [Alt+A] | ✅ | Face / Corpo / Peça (e Componente na montagem), RGB/HSV, hex |
| Material | ✅ | biblioteca com densidade; massa |
| Copiar / Colar aparência | ❌ | |
| Cor de esboço / curva | ❌ | |
| Propriedades | 🟡 | Propriedades de massa ✅; personalizadas ⏸ |

## 3. Exibir

### 3.1 Estilos e análises de exibição

| Comando | WJCAD | Onde está ou o que falta |
|---|---|---|
| Redesenhar (Redraw) | ❌ | desnecessário: o viewport atualiza sozinho |
| Captura de imagem | 🟡 | "Guardar esta vista para a proposta" (WJSlicer3D); imagem avulsa não |
| Gravar vídeo | ❌ | é do WJVideoMaker, que é app separado |
| Arame (wireframe) | ✅ | estilo "Só arestas" |
| Linhas ocultas visíveis | 🟡 | no Desenho (estilos visíveis e ocultas); na Peça só 3 estilos |
| Linhas ocultas removidas | 🟡 | no Desenho; na Peça não |
| Sombreado com arestas | ✅ | padrão da Peça |
| Sombreado | ✅ | configurações de vista ▾ |
| Sombras | ❌ | |
| Perspectiva | ⛔ | só ortográfica (ver §0) |
| Vista em corte (Section View) | ✅ | barra de vistas; Avaliar → Vista de seção |
| Curvatura (Curvature) | ✅ | Avaliar |
| Listras zebra (Zebra Stripes) | ✅ | Avaliar |
| Pentes de curvatura (curvature combs) | ❌ | só mapa de curvatura das faces |
| Análise de saída (draft analysis) | ✅ | Avaliar → Análise de inclinação |
| Análise de rebaixo (undercut) | ❌ | `avaliar.md` §11 ⏸ |
| Comparar corpos | ❌ | `avaliar.md` §13 ⏸ |
| Arestas tangentes visíveis / fantasma / removidas | ❌ | só o ajuste interno para sólido vindo de STL |
| Isolar | ✅ | isolar corpo (Peça) e componente (Montagem) |

### 3.2 Modificar vista

| Comando | WJCAD | Onde está ou o que falta |
|---|---|---|
| Orientação [Espaço] | ✅ | janela de Orientação e Espaço |
| Enquadrar (ampliar para caber) [F] | ✅ | |
| Zoom por área [Z] | ✅ | barra de vistas (arrastar retângulo); sem a tecla Z |
| Zoom na seleção | 🟡 | F centraliza o ponto tocado no modo 1:1; sem enquadrar a seleção |
| Girar (rotate) | ✅ | botão do meio, um dedo, Ctrl+1…8 |
| Pan | ✅ | Ctrl+meio, dois dedos |
| Rolar (roll) | ❌ | |
| Vista anterior [Ctrl+Shift+Z] | ✅ | até 20 vistas (08/11/2026) |
| Frontal, Posterior, Superior, Inferior, Esquerda, Direita | ✅ | Ctrl+1…6 |
| Isométrica | ✅ | Ctrl+7 |
| Trimétrica, Dimétrica | ❌ | `desenho.md` §2.1 ⏸ |
| Normal a (Normal To) | ✅ | Ctrl+8 |

### 3.3 Mostrar e ocultar tipos

| Comando | WJCAD | Onde está ou o que falta |
|---|---|---|
| Anotações | 🟡 | cotas: Exibir todas as cotas / Esconder cotas; sem anotações de desenho na Peça |
| Eixos | ✅ | barra de vistas → ocultar/mostrar itens |
| Eixos temporários | ❌ | |
| Centro de massa | 🟡 | mostrado em Avaliar → Massa; sem interruptor próprio |
| Caixa delimitadora | 🟡 | idem, em Avaliar → Massa |
| Sistemas de coordenadas | 🟡 | olho na árvore do item |
| Curvas | 🟡 | olho na árvore; filtro de seleção "Curvas 3D" |
| Nomes de cotas | ❌ | |
| Origens | ✅ | ocultar/mostrar itens (planos padrão começam ocultos) |
| Planos | ✅ | |
| Pontos | 🟡 | olho na árvore do ponto de referência |
| Esboços | ✅ | |
| Cotas do esboço | ✅ | Exibir todas as cotas |
| Relações do esboço | 🟡 | símbolos aparecem no esboço; sem interruptor geral |
| Corpos | ✅ | pasta Corpos sólidos com olho e isolar |
| Grade | ❌ | `sketch.md` §1 (F3) |
| Planos de seção ao vivo | ❌ | só a Vista de seção |

### 3.4 Interface e seleção

| Comando | WJCAD | Onde está ou o que falta |
|---|---|---|
| Árvore [F9] | ✅ | botão recolhe/expande, largura ajustável |
| Barras [F10] | 🟡 | barra de vistas recolhível; botão "Só o modelo" na escala 1:1 |
| Painel de tarefas | 🟡 | painel do comando substitui a árvore; gaveta no celular |
| Barra de status | ✅ | coordenadas, estado do esboço, comprimento da linha |
| Modo toque | ✅ | perfis Celular/Tablet/Computador (alvos ≥ 44 px, toque longo = botão direito) |
| Tela cheia [F11] | 🟡 | PWA/navegador em tela cheia; sem comando |
| Filtro de seleção [F5/F6] | ✅ | funil ▾ (faces, arestas, vértices, planos, eixos, curvas); F5 liga/desliga |
| Ajustes rápidos (quick snaps) [F3] | 🟡 | encaixes do esboço (ver §10); sem interruptor F3 |

## 4. Inserir — Peça: recursos sólidos

| Comando | WJCAD | Onde está ou o que falta |
|---|---|---|
| Extrusão ressalto (Boss-Extrude) [Ctrl+E] | ✅ | todas as condições finais, fino, inclinação, alça de arrasto |
| Extrusão corte (Cut-Extrude) [Shift+E] | ✅ | Corte extrudado |
| Revolução (Revolve) | ✅ | ressalto e corte; alça de ângulo ⏸ |
| Varredura (Sweep) | ✅ | ressalto e corte, guias, torção |
| Loft | ✅ | ressalto e corte; ponto como primeiro/último perfil |
| Limite (boundary) | ⛔ | `features.md` §6: fora do roteiro por decisão do Johann |
| Espessar (Thicken) | ⛔ | depende de superfície |
| Corte com superfície | ⛔ | depende de superfície |
| Filete / arredondamento (Fillet) | ✅ | raio constante, variável, cadeia tangente; de face 🟡 |
| Chanfro (Chamfer) | ✅ | distância, ângulo, assimétrico, vértice |
| Assistente de furo (Hole Wizard) | ✅ | simples, rebaixado, escareado, roscado ISO |
| Furo avançado (Advanced Hole) | ❌ | `features.md` §9 diz ⏸ e o `README.md` funcional cita como entregue; não há tipo no `model.ts` |
| Rosca (Thread) | ✅ | modelada, ISO métrico, em face cilíndrica |
| Furo simples | ✅ | Furo assistido, tipo simples |
| Inclinação (Draft) | 🟡 | plano neutro ✅; linha de partição e degrau ⏸ |
| Casca (Shell) | ✅ | |
| Nervura (Rib) | ✅ | |
| Escala (Scale) | 🟡 | só uniforme (limite do OpenCascade no navegador) |
| Domo (Dome) | ✅ | |
| Forma livre (Freeform) | ❌ | `features.md` §13 ⏸ |
| Deformar (Deform) | ❌ | ⏸ |
| Endentar (Indent) | ❌ | ⏸ |
| Flexionar (Flex) | ❌ | ⏸ |
| Envolver (Wrap) | ❌ | `features.md` §13 ⏸ |
| Cavidade (Cavity) | ❌ | |
| Unir (Join) | ✅ | Combinar → Adicionar |
| Combinar (Combine) | ✅ | Adicionar, Subtrair, Comum |
| Interseção (Intersect) | 🟡 | só via Combinar → Comum; a interseção com planos/superfícies ⏸ |
| Dividir (Split) | ✅ | com corpos resultantes escolhíveis |
| Mover / Copiar corpo | ✅ | ΔXYZ, girar, N cópias; vale para corpo de malha |
| Excluir / Manter corpo | ✅ | |
| Converter em corpo de malha | 🟡 | STL grande vira corpo de malha na importação; não converte sólido em malha |
| Segmentar malha importada | ❌ | |
| Textura 3D | ❌ | |
| Importado (Imported) | ✅ | STEP/STP/STL, STEP com cores |
| Salvar corpos (Save Bodies) | ❌ | |
| Criar montagem dos corpos | ❌ | |

## 5. Inserir — Padrões, fixação, face, curvas, referência e malha

| Comando | WJCAD | Onde está ou o que falta |
|---|---|---|
| Padrão linear [Alt+L] | ✅ | uma e duas direções, pular instâncias |
| Padrão circular | ✅ | |
| Espelhar (Mirror) [Alt+M] | ✅ | |
| Padrão por tabela | ❌ | `features.md` §14 ⏸ |
| Padrão por esboço | ❌ | ⏸ |
| Padrão por curva | ❌ | ⏸ |
| Padrão de preenchimento | ❌ | ⏸ |
| Padrão variável | ❌ | ⏸ |
| Ressalto de montagem (mounting boss) | ❌ | |
| Gancho (snap hook) e ranhura | ❌ | |
| Respiro (vent) | ❌ | |
| Lábio / ranhura (lip/groove) | ❌ | |
| Reconhecer recursos (FeatureWorks) | ❌ | a Edição direta cobre mover/excluir/substituir face, sem reconhecer recursos |
| Excluir face | ✅ | Features → Edição direta (furo, pino, filete constante) |
| Substituir face | ✅ | faces planas |
| Mover face | ✅ | faces planas |
| Reparar arestas | ❌ | |
| Diagnóstico de importação | 🟡 | Avaliar → Verificar; sem reparo guiado |
| Linha de divisão (split line) | ✅ | Curvas ▾ → Linha de partição |
| Curva projetada | ✅ | |
| Curva composta | ✅ | |
| Curva por pontos XYZ | ✅ | |
| Curva por pontos de referência | ✅ | |
| Hélice / espiral | ✅ | passo e revolução, altura, cônica; passo variável ⏸ |
| Plano de referência | ✅ | |
| Plano de seção ao vivo | ❌ | |
| Eixo de referência | ✅ | |
| Sistema de coordenadas | ✅ | |
| Ponto de referência | ✅ | |
| Centro de massa (como referência) | 🟡 | mostrado em Avaliar → Massa; não vira ponto de referência |
| Referência de posicionamento (mate reference) | ❌ | |
| Grade | ❌ | |
| Caixa delimitadora | 🟡 | em Avaliar → Massa; não vira recurso |
| Dizimar corpo de malha | 🟡 | simplificar STL ao importar ou ao converter em sólido; sem comando solto |
| Superfície a partir de malha | ⛔ | superfícies |

## 6. Inserir — Esboços, vistas especiais, tabelas e anotações

| Comando | WJCAD | Onde está ou o que falta |
|---|---|---|
| Vista explodida (Exploded View) | ✅ | Montagem: passos manuais e explosão automática |
| Linha de explosão | ❌ | `montagem.md` §2.10 ⏸ |
| Quebra de modelo (model break view) | ❌ | `desenho.md` §2.7 (D-D) |
| Inserir peça (Insert Part) | ✅ | outra peça do cofre entra como corpo, atualizável |
| Peça espelhada (Mirror Part) | ✅ | Inserir peça → Espelhar |
| Esboço (Sketch) [Ctrl+Alt+S] | ✅ | plano, face ou plano criado |
| Esboço 3D | ❌ | `sketch.md` §0: previsto por último |
| Esboço 3D no plano | ❌ | |
| Esboço derivado | ❌ | Converter entidades projeta só aresta/face |
| Esboço do desenho | ❌ | |
| Fatiamento (slicing) | 🟡 | WJSlicer3D fatia para impressão; fatiar a peça em chapas para corte não existe |
| DXF/DWG | 🟡 | exporta DXF (planificado e desenho) e **importa DXF como esboço** (18/12/2026, `sketch.md`); DWG não |
| Estudo de projeto / parâmetros | 🟡 | Configurações e Equações/variáveis ✅; sem estudo que varre valores |
| Lista de materiais (BOM) | ✅ | Montagem (Avaliar, CSV) e tabela no Desenho |
| Tabela de projeto | 🟡 | Tabela de configurações (ver §2) |
| Legenda (title block) | ✅ | legenda da folha com o cartão do cofre |
| Tabela geral | ❌ | |
| Tolerância geral | ❌ | |
| Tabela de dobra | 🟡 | ver §2 |
| Nota (Note) | 🟡 | texto e propriedades ✅; seta de chamada pendente |
| Balão (Balloon) | 🟡 | automáticos ✅; manual ⏸ |
| Balões empilhados | ❌ | |
| Acabamento superficial | ❌ | `desenho.md` §3.6 (D-D) |
| Símbolo de solda | ⛔ | soldas |
| Tolerância geométrica (GD&T) | ❌ | D-D |
| Símbolo de referência (datum) | ❌ | D-D |
| Alvo de referência (datum target) | ❌ | |
| Rosca cosmética | 🟡 | Biblioteca de fixação (parafusos); sem anotação de rosca em furo do desenho |
| Hachura (Area Hatch) | 🟡 | hachura na vista de seção ✅; hachura de área ⏸ |
| Rótulo de localização | ❌ | |
| Hiperlink | ❌ | |

## 7. Chapa metálica

| Comando | WJCAD | Onde está ou o que falta |
|---|---|---|
| Flange base (Base Flange) [B] | ✅ | placa ou perfil aberto de linhas; arcos no perfil F4 |
| Converter em chapa (Convert to Sheet Metal) | ✅ | com rasgos |
| Flange de aresta (Edge Flange) [E] | ✅ | |
| Flange de meia-esquadria (Miter Flange) | ✅ | perfil só de linhas |
| Flange varrido (Swept Flange) | ❌ | `chapa.md` §8 ⏸ |
| Bainha (Hem) | ✅ | fechada, aberta, enrolada; gota F4 |
| Desvio (Jog) | ✅ | comando Junta |
| Dobra esboçada (Sketched Bend) | ✅ | |
| Quebra cruzada (Cross Break) | ❌ | `chapa.md` §7 ⏸ |
| Canto fechado (Closed Corner) | ✅ | meia-esquadria, sobreposto |
| Canto soldado (Welded Corner) | ❌ | `chapa.md` §9 ⏸ |
| Quebrar canto (Break Corner) | ✅ | chanfro ou filete no canto |
| Alívio de canto (Corner Relief) | ✅ | retangular, circular, rasgado |
| Aparar canto (Trim Corner) | 🟡 | entra no Quebrar canto; sem comando de aparar por esboço |
| Reforço (Gusset) | ❌ | |
| Desdobrar / Dobrar (Unfold / Fold) | ✅ | cortes atravessando dobras |
| Dobras em loft (Lofted Bends) | ❌ | `chapa.md` §8 ⏸ |
| Inserir dobras (Insert Bends) | ❌ | F4: sólido com casca vira chapa |
| Rasgo (Rip) | 🟡 | feito no Converter em chapa; comando separado ⏸ |
| Aba e fenda (Tab and Slot) | ❌ | `chapa.md` §10 ⏸ |
| Corte normal (Normal Cut) | ✅ | Corte na chapa, aparece no planificado |
| Tabela de dobra (Bend Table) | 🟡 | fator K fixo por tabela; tabela própria e dedução F4 |
| Ferramenta de conformação (Forming Tool) | ❌ | `chapa.md` §15 ⏸ |
| Planificar (Flatten) — extra do WJCAD | ✅ | com linhas de dobra e DXF com lista de corte |

## 8. Ferramentas — entidades de esboço

| Comando | WJCAD | Onde está ou o que falta |
|---|---|---|
| Linha [L] | ✅ | |
| Retângulo de canto [R] | ✅ | |
| Retângulo de centro | ✅ | |
| Retângulo de 3 pontos (canto e centro) | ✅ | |
| Paralelogramo | ✅ | |
| Rasgo reto e rasgo reto pelo centro | ✅ | |
| Rasgo em arco 3 pontos e pelo centro | ✅ | |
| Polígono | ✅ | painel com círculo inscrito/circunscrito |
| Círculo [C] | ✅ | |
| Círculo de perímetro | ✅ | |
| Arco pelo centro | ✅ | |
| Arco tangente | ✅ | |
| Arco 3 pontos | ✅ | |
| Elipse | ✅ | |
| Elipse parcial | ✅ | |
| Parábola | ✅ | |
| Cônica | ❌ | o solver (PlaneGCS) não tem cônica geral |
| Spline [K] | ✅ | por pontos de passagem |
| Spline de estilo (style spline) | ❌ | `sketch.md` §0 |
| Spline na superfície | ❌ | |
| Curva por equação | ❌ | |
| Ponto | ✅ | |
| Linha de centro | ✅ | |
| Linha de ponto médio | ✅ | |
| Texto | ✅ | fonte, curva guia, alinhamento |
| Plano (entidade de esboço) | ❌ | |
| Correia / corrente (belt/chain) | ❌ | |

## 9. Ferramentas — ferramentas de esboço

| Comando | WJCAD | Onde está ou o que falta |
|---|---|---|
| Filete de esboço | ✅ | vários cantos, raios iguais, canto virtual |
| Chanfro de esboço | ✅ | distância igual |
| Offset [Shift+O] | ✅ | cadeia, bidirecional, tampar extremidades |
| Offset na superfície | ❌ | |
| Converter entidades [J] | ✅ | aresta, vértice ou face inteira da peça |
| Silhueta (Silhouette Entities) | ✅ | também em corpo de malha |
| Curva de interseção | ✅ | |
| Curvas da face | 🟡 | Converter face inteira projeta o contorno; sem curvas isoparamétricas |
| Segmentar (Segment) | ❌ | `sketch.md` §3 ⏸ |
| Aparar [T] | ✅ | potente, canto, dentro, fora, mais próximo |
| Estender [X] | ✅ | |
| Dividir entidades | ✅ | linha e arco no ponto tocado |
| Linha com degrau (jog line) | ❌ | |
| Geometria de construção | ✅ | Alternar construção |
| Criar caminho (Make Path) | ❌ | |
| Espelhar | ✅ | cópia, linha de espelho no esboço, aresta, plano |
| Dissolver (dissolve mirror/pattern) | ❌ | |
| Espelhamento dinâmico | ✅ | |
| Esticar (Stretch) | ❌ | `sketch.md` §3 pendente |
| Mover | ✅ | De-Para ou ΔX/ΔY, manter relações |
| Girar | ✅ | |
| Escala (Scale Entities) | ❌ | pendente |
| Copiar | ✅ | |
| Substituir entidade | ❌ | |
| Padrão linear de esboço | ✅ | preso à semente por relações (03/12/2026) |
| Padrão circular de esboço | ✅ | idem |
| Editar padrão linear / circular | 🟡 | refazer o padrão; editar instâncias já criadas não |
| Editar polígono | 🟡 | refeito pelo painel Polígono; sem reabrir o polígono existente |
| Esboço a partir da seleção | ❌ | |
| Reparar esboço | ❌ | `sketch.md` §3 ⏸ |
| Diagnóstico de esboço (SketchXpert) | 🟡 | aviso de entidade minúscula, "Excluir relações em conflito", Exibir/Excluir relações |
| Alinhar esboço / grade | ❌ | |
| Modificar (Modify Sketch) | 🟡 | Mover e Girar do esboço; sem a janela única de modificar |
| Fechar esboço no modelo | ❌ | |
| Verificar esboço para recurso | 🟡 | o erro aparece no recurso, sem verificação antes |
| 2D para 3D | ❌ | |
| Caneta (borracha, régua, transferidor, converter traço em forma) | ❌ | caneta desenha com as ferramentas normais; seleção por traço e por laço ✅; sem converter traço em forma |
| Imagem no esboço (Sketch Picture) | ❌ | foto de referência existe só no WJGoldDiamond |
| Hachura (esboço) | ❌ | |

## 10. Ferramentas — configurações do esboço, blocos, spline, cotas, relações e encaixes

### 10.1 Configurações, blocos e spline

| Comando | WJCAD | Onde está ou o que falta |
|---|---|---|
| Relações automáticas | ✅ | ⚙ Configurações → Esboço; Ctrl suprime |
| Resolver automático | 🟡 | o solver roda ao arrastar e ao cotar; sem opção para desligar |
| Encaixe (snap) | ✅ | raio de encaixe, ponto, ponto médio, sobre curva, H/V |
| Contornos sombreados | ✅ | |
| Mover sem resolver | ❌ | |
| Soltar segmento ao arrastar | ❌ | |
| Sobrepor cotas ao arrastar | ❌ | |
| Blocos (criar, editar, inserir, explodir) | ❌ | `sketch.md` §3 ⏸ |
| Ferramentas de spline: tangência, curvatura, ponto, vértice de controle, simplificar, ajustar | ❌ | alças de tangência da spline faltam (`referencia-introducao.md`) |
| Spline: mostrar alças, polígono, inflexão, raio mínimo, curvatura | ❌ | |

### 10.2 Cotas

| Comando | WJCAD | Onde está ou o que falta |
|---|---|---|
| Cota inteligente (Smart Dimension) [D] | ✅ | também com aresta/vértice da peça, sem criar linha |
| Cota horizontal | ✅ | dois vértices, conforme onde o número fica |
| Cota vertical | ✅ | idem |
| Cota de linha de base | ❌ | `sketch.md` §4 |
| Cota em cadeia | ❌ | |
| Cota ordenada [O] (H/V) | ❌ | no Desenho "base/coordenada" ⏸ |
| Cota angular corrida | ❌ | |
| Comprimento de caminho | ❌ | |
| Alinhar ordenadas | ❌ | |
| Definir totalmente o esboço (Fully Define) | ✅ | `sketch.md` §3 (25/12/2026) |
| Adicionar relação | ✅ | caixinha no ponteiro e painel |
| Exibir / excluir relações | ✅ | |

### 10.3 Ajustes rápidos (quick snaps)

| Comando | WJCAD | Onde está ou o que falta |
|---|---|---|
| Pontos | ✅ | |
| Centros | 🟡 | `sketch.md` §1: centro pendente |
| Pontos médios | ✅ | |
| Quadrantes | ❌ | |
| Interseções | 🟡 | cria Coincidente ao soltar sobre curva; sem encaixe na interseção de duas curvas |
| Mais próximo | ✅ | sobre curva |
| Tangente | ❌ | |
| Perpendicular | 🟡 | só como relação automática ao desenhar (linha ligada) |
| Paralela | 🟡 | só como relação automática |
| Horizontal / vertical | ✅ | ±4° para posicionar, ±1° para a relação |
| H/V a pontos (inferência) | ❌ | linhas de inferência F3 |
| Comprimento | ❌ | |
| Grade | ❌ | |
| Ângulo | ❌ | |

## 11. Ferramentas — avaliar, análise, seleção e utilitários

| Comando | WJCAD | Onde está ou o que falta |
|---|---|---|
| Análise de geometria (Geometry Analysis) | 🟡 | Verificar cobre faces/arestas inválidas; arestas pequenas e faces estreitas só na especificação |
| Equações (Equations) | ✅ | variáveis globais, funções, `=expressão` em todo campo |
| Análise de espessura | ✅ | Avaliar |
| Verificar simetria | ❌ | `avaliar.md` §12 ⏸ |
| Medir (Measure) [Ctrl+D] | ✅ | também em corpo de malha |
| Propriedades de massa [Shift+M] | ✅ | |
| Propriedades de seção | ✅ | 08/11/2026 |
| Avaliação de desempenho (Performance Evaluation) | ✅ | Avaliar → Desempenho da reconstrução |
| Verificar (Check) | ✅ | |
| Detecção de interferência | 🟡 | na Montagem ✅; entre corpos da peça ⏸ |
| Diagnóstico de importação | 🟡 | ver §5 |
| Análise de desvio | ❌ | |
| Comparar corpos | ❌ | ver §3.1 |
| Selecionar | ✅ | toque, caixa (esquerda→direita só dentro; direita→esquerda também cruzando), traço |
| Lupa de seleção (Magnify) [G] | 🟡 | lupa de precisão do perfil Tablet; sem a tecla G |
| Seleção por caixa e por laço | ✅ | no esboço e nos campos Entidades de Espelhar, Offset e Padrões |
| Selecionar através da geometria (select through) | ❌ | Selecionar outro cobre o caso (lista do que está sob o cursor) |
| Inverter seleção | ❌ | |
| Seleção avançada | ❌ | filtro de seleção e Selecionar outro cobrem parte |
| Comparar documentos / recursos / geometria | ❌ | `avaliar.md` §13 ⏸ |
| Localizar / modificar recursos | ❌ | |
| Simplificar (Defeature) | 🟡 | simplificar corpo de malha para sólido; sem simplificar peça de montagem |
| Pintar recurso (feature paint) | ❌ | |
| Pincel de formato (format painter) | ❌ | |
| Opções [U] | ✅ | ⚙ Configurações: Dispositivo, Mouse e zoom, Esboço, Exibição, Cofre |
| Personalizar (Customize) | 🟡 | perfil de dispositivo e caixa flutuante; sem personalizar faixas |
| Salvar / restaurar configurações | ❌ | guardado por aparelho, sem exportar nem restaurar |

## 12. Relações do esboço (geometria)

| Relação (atalho) | WJCAD | Onde está ou o que falta |
|---|---|---|
| Horizontal [Alt+H] | ✅ | linha ou dois pontos |
| Vertical [Alt+V] | ✅ | |
| Paralela [Alt+P] | ✅ | |
| Coincidente [Ctrl+Alt+C] | ✅ | ponto-ponto e ponto-curva |
| Colinear | ✅ | duas linhas |
| Corradial | ❌ | `sketch.md` §5 (F3) |
| Perpendicular | ✅ | |
| Tangente | 🟡 | linha/arco/círculo; spline fora |
| Concêntrica | ✅ | arco/círculo |
| Ponto médio | ✅ | |
| Interseção | ❌ | F3 |
| Comprimentos iguais | ✅ | relação Igual entre linhas |
| Igual | ✅ | linhas, arcos e círculos |
| Simétrica | 🟡 | dois pontos em torno de uma linha de centro |
| Perfuração (pierce) | ❌ | ⏸, depende do esboço 3D |
| Tangente à face | ❌ | |
| Mesclar pontos | ✅ | ao encaixar ponto sobre ponto |
| Normal | ❌ | |
| Curvatura igual | ❌ | |
| Continuidade de torção | ❌ | |

## 13. Montagem

| Comando | WJCAD | Onde está ou o que falta |
|---|---|---|
| Inserir componentes (Insert Components) [I] | ✅ | do cofre; também STEP de montagem |
| Posicionamento (Mate) [M] | ✅ | padrão, avançados, mecânicos (engrenagem, cremalheira, parafuso, dobradiça, ranhura) |
| Posicionamento inteligente | ✅ | a segunda seleção já sugere e pré-visualiza o tipo mais provável |
| Substituir componentes (Replace) [Y] | ❌ | `montagem.md` §2.11 (M-D) |
| Fixar (Fix) | ✅ | Fixar / Flutuar |
| Copiar com posicionamentos | ❌ | cópias por padrão e espelhar existem; copiar um componente com suas relações não |
| Flexível / rígido | 🟡 | só Fixar/Flutuar; submontagem flexível (M-D) |
| Mostrar / ocultar componentes (TAB sob o cursor) | 🟡 | ocultar/mostrar e transparência ⏸; sem a tecla TAB |
| Mostrar com dependentes | ❌ | |
| Vista explodida | ✅ | passos manuais e automática |
| Biblioteca de fixação e engrenagens — extra do WJCAD | ✅ | parafusos, porcas, arruelas, rebites, pinos; gerador de engrenagens |

## 14. Desenho

| Comando | WJCAD | Onde está ou o que falta |
|---|---|---|
| Vista de detalhe (Detail View) | ✅ | círculo; perfil livre ⏸ |
| Vista em corte (Section View) | ✅ | horizontal/vertical com hachura; escalonada e alinhada ⏸ |
| Corte parcial (Broken-out Section) | ❌ | `desenho.md` §2.8 ⏸ |
| Marca de centro (Center Mark) [H] | ✅ | automática ao criar a vista |
| Linha de centro (Centerline) [N] | ❌ | D-D |
| Indicação de furo (Hole Callout) [Ctrl+H] | ❌ | tabela de furos ⏸ |
| Editar folha / formato da folha | 🟡 | propriedades da folha e formatos ABNT ✅; editar o formato D-D |
| Camadas (Layers) | ❌ | DXF sai com camadas por tipo de linha, sem gerenciar |
| Formato de linha (Line Format) [F4] | ❌ | |
| Vistas de modelo, três vistas, projetada, planificada — extra | ✅ | `desenho.md` §2 |
| Cota inteligente e balões automáticos — extra | ✅ | associativos ao modelo |

## 15. Janela

| Comando | WJCAD | Onde está ou o que falta |
|---|---|---|
| 1, 2 (H/V) ou 4 vistas | ❌ | uma vista 3D por janela |
| Vistas ligadas | ❌ | |
| Nova janela | ✅ | abrir outro documento vai para uma janela nova (`regras.md` §4) |
| Cascata / lado a lado | ❌ | cabe ao navegador ou ao sistema |
| Fechar tudo | ❌ | |
| Navegar entre documentos abertos | 🟡 | cada documento é uma janela do navegador; sem lista dentro do app |

## 16. Outros

| Comando | WJCAD | Onde está ou o que falta |
|---|---|---|
| Localizar / substituir [Ctrl+F] | ❌ | |
| Forçar reconstrução [Ctrl+Q] | 🟡 | Reconstruir (Ctrl+B) refaz a peça; sem separar "forçar tudo" |
| Árvore plana [Ctrl+T] | ❌ | |
| Seletor de vista [Ctrl+Espaço] | 🟡 | Orientação (Espaço) abre a lista de vistas |
| Tríade de manipulação | ❌ | só a tríade de orientação no canto |
| Instant3D (arrastar setas na face) | 🟡 | alças de arrasto na extrusão/corte durante o comando; fora do comando ⏸ |
| Pai / filho (Parent/Child) | 🟡 | lista de referências e exclusão com filhos ✅ |
| Selecionar outro | ✅ | botão direito ou toque longo |
| Barra de navegação de seleção (breadcrumbs) | ❌ | |
| Canto de confirmação | ✅ | ✓/✕ no canto da vista, Enter/Esc |
| Tamanho dos ícones | ❌ | alvos fixos por perfil de dispositivo |

## 17. Contagem por estado

A lista do Johann tem **403 comandos** no escopo da comparação (cada linha das tabelas §1 a §16, sem as
linhas marcadas "extra do WJCAD") e mais **12 grupos fora do escopo** (§0). Conferido em 03/12/2026.

| Estado | Comandos | % |
|---|---|---|
| ✅ tem | 178 | 44% |
| 🟡 parcial | 76 | 19% |
| ❌ falta | 143 | 35% |
| ⛔ fora do escopo (linhas soltas dentro das tabelas) | 6 | 2% |
| **Total** | **403** | |

Por área (✅ / 🟡 / ❌ / ⛔):

| Área | ✅ | 🟡 | ❌ | ⛔ |
|---|---|---|---|---|
| Arquivo | 7 | 9 | 1 | 0 |
| Editar | 9 | 5 | 5 | 0 |
| Exibir | 27 | 15 | 13 | 1 |
| Inserir — recursos sólidos | 19 | 4 | 11 | 3 |
| Inserir — padrões, face, curvas, referência, malha | 16 | 4 | 14 | 1 |
| Inserir — esboços, tabelas, anotações | 6 | 9 | 15 | 1 |
| Chapa metálica | 12 | 3 | 8 | 0 |
| Entidades de esboço | 21 | 0 | 6 | 0 |
| Ferramentas de esboço | 17 | 6 | 16 | 0 |
| Configurações, spline, cotas e encaixes do esboço | 12 | 5 | 19 | 0 |
| Avaliar, seleção e utilitários | 10 | 6 | 11 | 0 |
| Relações do esboço | 11 | 2 | 7 | 0 |
| Montagem | 5 | 2 | 3 | 0 |
| Desenho | 3 | 1 | 5 | 0 |
| Janela | 1 | 1 | 4 | 0 |
| Outros | 2 | 4 | 5 | 0 |

Leitura: o **núcleo de modelagem de peça** (recursos sólidos, padrões lineares/circulares, curvas, chapa
metálica de uso comum, esboço com solver, relações automáticas, avaliação) está coberto. Os ❌ se
concentram em quatro lugares: **cotas e encaixes avançados do esboço**, **anotações de desenho
normativas** (acabamento, GD&T, datum), **exibição** (linhas ocultas, tangentes, sombras) e **recursos
especiais** (forma livre, envolver, cavidade, fixação de plástico).

## 18. Lacunas que valem a pena (no máximo 20)

Ordenadas pelo valor para um engenheiro mecânico que usa CAD paramétrico no dia a dia. Esforço:
P = até 1 dia · M = alguns dias · G = uma fase inteira. Modelo: **Sonnet** = interface, **Opus** = kernel/solver.

| # | Lacuna | Esforço | Modelo | Por que vale |
|---|---|---|---|---|
| 1 | **Definir totalmente o esboço** (Fully Define): aplicar cotas e relações que faltam | M | Opus (solver) | ✅ entregue em 25/12/2026 (`sketch.md` §3) |
| 2 ✅ | **Importar DXF** como esboço (DWG depois) — entregue 18/12/2026 | M | Sonnet (interface) | o dia a dia traz perfis de clientes e de corte a laser em DXF |
| 3 | **Cotas de linha de base, em cadeia e ordenada** no esboço | M | Sonnet | cotagem por coordenada é padrão em peça usinada |
| 4 | **Editar plano do esboço** (trocar o plano/face de suporte) | M | Opus | evita refazer o esboço quando a face muda |
| 5 | **Encaixes rápidos que faltam**: centro, quadrante, interseção, tangente, perpendicular, e linhas de inferência | M | Sonnet | desenhar rápido no tablet com a caneta |
| 6 | **Furo avançado** (pilha de elementos nos dois lados) | M | Opus (kernel) | furos escalonados são comuns; o `README.md` funcional diverge do `features.md` |
| 7 | **Desenho: linha de centro, indicação de furo e formato de linha** | M | Sonnet | desenho de fabricação sai incompleto sem eles |
| 8 | **Desenho: acabamento superficial, tolerância geométrica, datum e cota ordenada/base** (D-D) | G | Sonnet | exigência normativa de desenho de usinagem |
| 9 | **Substituir componentes** e **copiar com posicionamentos** na Montagem (M-D) | M | Opus (solver) | trocar parafuso ou peça sem refazer os posicionamentos |
| 10 | **Estilos de exibição**: linhas ocultas visíveis/removidas, arestas tangentes, sombras | P | Sonnet | só 3 estilos na Peça; ajuda a ler peças complexas |
| 11 | **Esboço: esticar, escala, substituir entidade e linha com degrau** | P | Sonnet | ferramentas simples de edição que faltam |
| 12 | **Relações: corradial, interseção e tangente à face/spline** | P | Opus (solver) | completam o conjunto de relações paramétricas |
| 13 | **Padrões por tabela, por esboço, por curva e de preenchimento** | M | Opus (kernel) | furação em padrão livre e preenchimento de grelhas |
| 14 | **Chapa: inserir dobras, reforço (gusset), aba e fenda, tabela de dobra com dedução** | G | Opus (kernel) | fecha a Fase 4 da chapa metálica |
| 15 | **Copiar/colar recurso** e **Selecionar tudo** na peça | M | Opus | reaproveitar recursos entre peças |
| 16 | **Caneta: converter traço em forma, borracha** | M | Sonnet | ganho direto no tablet com a caneta |
| 17 | **Spline: alças de tangência/curvatura e spline de estilo** | M | Opus (solver) | superfícies de forma controlada no perfil |
| 18 | **Tabela de projeto por CSV** e **reconstruir todas as configurações** | P | Sonnet | liga a peça a uma planilha de variantes |
| 19 | **Zoom na seleção** e interruptores de exibição (centro de massa, caixa delimitadora, nomes de cotas, grade) | P | Sonnet | pequenos ganhos de uso diário |
| 20 | **Esboço 3D** (e relação Perfuração) | G | Opus (solver + kernel) | caminhos 3D para varredura e tubulação; deixado por último pelo Johann |

Fora desta lista de propósito: tudo que o Johann marcou ⛔, perspectiva e gestos de mouse, e o que depende só
do navegador ou do sistema (cascata, lado a lado, tela cheia).
