# Avaliar — medições e análises (Fase 5)

Área de comando nova (aba **Avaliar**), definida pelo Johann em 22/10/2026.
Status: entregue antecipadamente junto com a Fase 3 (itens marcados ✅). Pendentes: Propriedades
de seção e os itens ⏸.

---

## 1. Medir (Measure) — ✅
Janela flutuante (não bloqueia o modelo), resultados atualizam a cada clique.
- **Corpos importados** ✅ (04/11/2026): STEP vira sólido (faces, arestas e vértices como sempre).
  **STL como corpo de malha** (sem faces/arestas): o toque vira um **ponto da superfície**
  (encaixa no vértice do triângulo a até ~10 px); dois pontos dão distância e ΔX/ΔY/ΔZ, um ponto
  dá X; Y; Z — direto, sem o kernel (vale também sem nenhum sólido na peça).
- **Seleções**: lista de entidades (faces, arestas, vértices, pontos de esboço, eixos, planos,
  origem); limpar seleções
- **Resultados** conforme a seleção:
  - 1 aresta: comprimento · 1 arco/círculo: raio, diâmetro, comprimento, centro
  - 1 face: área, perímetro · face cilíndrica: raio/diâmetro, eixo
  - 1 vértice/ponto: X, Y, Z
  - 2 entidades: **distância mínima**, ΔX, ΔY, ΔZ e, conforme o par (27/12/2026, convenções em `docs/global/regras/wjcad.md`):
    - **Ângulo** (0°–90°): face × face, aresta × aresta e **face × aresta, medido com a face** (paralela 0°, perpendicular 90°)
    - **Distância normal**: duas faces planas paralelas (até 0,01°, como a barra de status)
    - **Centro a centro**: dois cilindros paralelos = perpendicular entre os eixos (coaxiais = 0); bordas circulares =
      no espaço entre os centros; esfera, inteira ou em parte = centro da superfície; cilindro com ponto, borda circular, esfera ou outro
      centro = distância ao eixo; cilindro × cone = eixo com eixo
    - **Menor distância entre eixos**: dois cilindros de eixos não paralelos
  - **Barra de status** ✅ (03/12/2026): com duas faces planas paralelas selecionadas (mesmo sem abrir o Medir) a barra embaixo mostra "Distância X mm" (e "Ângulo X°", 0°–90° como o Medir, se não forem paralelas) (`src/distanciaFaces.ts`, conta pura sem o kernel).
- **Distância entre arcos/círculos**: Centro a centro · **Mínima** · **Máxima** · Personalizada
  (para cada lado)
- **Medições XYZ**: mostrar ΔX/ΔY/ΔZ como cotas no viewport
- **Projetado em**: Nenhum · Tela · Plano/face selecionado
- **Unidades/precisão**: mm/pol, casas decimais, ângulo em graus/radianos
- **Histórico** de medições · **Criar sensor** (⏸)
- Medidas desenhadas temporariamente no viewport (rótulos)

## 2. Propriedades de massa (Mass Properties) — ✅
- **Corpo de malha (STL) fechado** ✅ (04/11/2026): volume, área, centro e inércia pela soma dos
  tetraedros dos triângulos (`massaDaMalha` em `src/kernel/avaliar.ts`); malha aberta: aviso.
  Peça com sólido e STL (27/12/2026): soma os dois; o STL aberto fica fora, com aviso.
- **Itens selecionados**: corpos (padrão: peça inteira) · incluir corpos ocultos
- **Material/densidade**: do material da peça (ver features.md §17) ou densidade informada
- **Relatar coordenadas relativas a**: sistema de coordenadas (padrão: origem)
- **Substituir propriedades de massa**: massa, centro de massa, momentos de inércia
- **Criar recurso de centro de massa** (ponto na árvore)
- **Resultados**:
  - densidade · **massa** · **volume** · **área de superfície**
  - **centro de massa** (X, Y, Z)
  - eixos principais de inércia e momentos principais (Ix, Iy, Iz) no centro de massa
  - momentos de inércia no centro de massa alinhados ao sistema de saída (Lxx…Lzz)
  - momentos de inércia no sistema de saída (Ixx…Izz)
- Botões: **Recalcular** · **Copiar para a área de transferência** · Imprimir · Opções
  (unidades, precisão, origem das propriedades do material)
- Tríade de inércia exibida no viewport no centro de massa
- 🟡 Hoje: só o **volume** aparece na barra de status.

## 3. Propriedades de seção (Section Properties) — ✅ (08/11/2026)
Toque numa **face plana**: área, centroide, momentos de inércia de área **no centroide** (eixos
paralelos aos globais quando a face é paralela a um plano principal; senão eixos u/v do plano),
produto de inércia, **J polar**, **eixos principais** (I1, I2 e ângulo; com I1 = I2 o ângulo aparece como "qualquer"), **módulos de resistência**
W = I ÷ fibra mais afastada (extremo exato em reta, arco e elipse; refinado nas outras curvas) e **raios de giração** (`propriedadesSecao` em `src/kernel/avaliar.ts`).
Região de esboço e momentos na origem: ⏸.

## 4. Vista de seção (Section View) — ✅
Corte apenas visual (não altera a peça).
- **Seção 1**: plano (Frontal/Superior/Lateral/face/plano), **deslocamento**, girar X / girar Y,
  inverter lado
- **Seção 2** e **Seção 3** (combinadas)
- **Seção por zona** (escolher quais zonas mostrar) · seção somente gráfica
- **Mostrar tampa da seção** (cor da tampa, manter cor) · transparência dos corpos cortados
- Alça de arrasto no viewport para o plano · salvar vista
- Botão na barra de vistas (liga/desliga)

## 5. Verificar (Check) — geometria — ✅
- **Verificar**: geometria sólida · superfície · verificação rigorosa
- **Encontrar**: faces inválidas · arestas inválidas · arestas curtas (limite) ·
  raio mínimo de curvatura · folga máxima de aresta/vértice
- **Resultados**: lista clicável, destaque no modelo

## 6. Análise de geometria (Geometry Analysis)
Arestas pequenas (comprimento mín.) · faces descontínuas · arestas afiadas (ângulo) ·
faces estreitas (largura) → lista e destaque.

## 7. Análise de inclinação (Draft Analysis) — moldagem/fundição — ✅
- **Direção de extração** (face/plano/aresta), inverter
- **Ângulo de inclinação** desejado
- **Classificação**: por face · transição gradual
- **Cores**: inclinação positiva · negativa · requer inclinação · faces divididas (straddle);
  contagem de faces por categoria

## 8. Análise de espessura (Thickness Analysis) — ✅
- **Espessura alvo** · mostrar regiões **finas** / **grossas** · limite de espessura grossa
- Resolução (baixa/média/alta) · tratar cantos como espessura zero · escala de cores
- Uso: verificar casca, nervuras, peças injetadas

## 9. Listras zebra (Zebra Stripes) — ✅
Nº de listras · largura · precisão · horizontal/esférico · cor das listras e do fundo.
Avalia continuidade (tangência/curvatura) entre faces.

## 10. Curvatura (Curvature) — ✅
Faces coloridas pela curvatura (escala de cores, raio mínimo), pentes de curvatura em arestas.

## 11. Análise de rebaixos (Undercut) e linha de partição — ⏸
Direção de extração, linha de partição; cores para faces visíveis por cima/baixo/rebaixadas.

## 12. Verificação de simetria — ⏸
Plano de simetria → faces simétricas / não simétricas / únicas.

## 13. Comparar — ⏸
Comparar documentos / recursos / geometria entre duas versões da peça.

## 14. Detecção de interferência (multicorpo) — ⏸
Corpos selecionados, ignorar coincidências, volumes de interferência listados.

## 15. Desempenho da reconstrução (Feature statistics) — ✅
- Tempo total de reconstrução e **tempo de cada recurso** (ordenável), nº de recursos/sólidos
- 🟡 Hoje: tempo total na barra de status. Útil para manter o app leve no tablet.

## Fora do escopo
Custeio, simulação, sustentabilidade, verificação de projeto para fabricação (DFM) automática.
