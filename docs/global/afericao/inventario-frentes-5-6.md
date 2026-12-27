# Aferição — inventário das frentes 5 (geometria e massa) e 6 (WJFlow)

Levantado por leitura de trechos do código do ramo `claude/afericao-inventario-a` (commit 3cc5f32). Nada foi aferido,
executado nem corrigido. Pedido e método: `docs/global/pedidos/afericao-calculos.md`; formato: `inventario-aeronave.md`.

**Coluna "Teste":** **IND** = referência independente do nosso código; **PRÓPRIA** = repete a nossa fórmula, compara o
app com ele mesmo ou só confere sinal; **MISTO** = parte de cada; **—** = sem teste (nas buscas feitas em `scripts/`).
Nas suspeitas, **[lido]** = está no código lido; **[suposto]** = consequência não verificada, a medir.

## Frente 5 — Geometria e massa

| # | Grandeza [unidade] | Onde aparece | Arquivo:linha · função | Fórmula / hipóteses (como no código) | Faixa declarada | Teste |
|---|---|---|---|---|---|---|
| 5.1 | Volume [mm³; cm³ na barra] | Propriedades de massa; barra de status (Peça) | `src/kernel/avaliar.ts:218` `propriedadesVolume`; `src/main.ts:509` | integração do kernel; superfícies livres por grupo de faces: extrusão Gauss-Kronrod 1e−3, plano/B-spline sem peso 1e−3, resto 1e−5 | — | IND: fórmulas de extrusão, revolução, caixa com filetes (`teste-medida-volume.ts`) |
| 5.2 | Área de superfície [mm²] | Propriedades de massa | `avaliar.ts:267` `massa` (`measureArea`) | quadratura padrão do kernel (sem o tratamento de 5.1) | — | IND só em caixa (`teste-recursos.ts:257`); **nenhum caso curvo** |
| 5.3 | Massa [g] | Propriedades de massa (peça) | `src/main.ts:4741` `mostrarMassa` | V × ρ do material; sem material ρ = 1 g/cm³ (avisado) | — | — (a conta ρ·V e a tabela de densidades sem teste) |
| 5.4 | Centro de massa [mm] | idem | `avaliar.ts:267` | kernel; densidade uniforme | — | IND: centroide por fórmula em extrusões (`teste-medida-volume.ts:76`) |
| 5.5 | Momentos e produtos de inércia no CM [g·mm²] | idem (Lxx…Lyz) | idem | I(u) em eixos globais e diagonais; Lxy = −∫xy·dm | — | IND: caixa (`teste-recursos.ts:258`), Ixy de extrusão (`teste-medida-volume.ts:81`); **sem caso em revolução ou asa** |
| 5.6 | Momentos e eixos principais | idem | `avaliar.ts:374` `autovalores` | Jacobi 3×3, ordem crescente | — | IND só no menor momento da caixa; **eixos sem teste** |
| 5.7 | 5.1–5.6 de corpo de malha STL | idem | `avaliar.ts:140` `massaDaMalha` | tetraedros com a origem; recusa malha aberta | — | — (não achado teste) |
| 5.8 | 5.1–5.6 de peça com aeronave | idem | `src/kernel/regenerar.ts:3857` `massaDaPeca` | partes unidas num corpo (comum contado uma vez) | — | IND: volume da união por retas (`teste-uniao-aeronave.ts:137`); CG só a simetria em Z |
| 5.9 | Massa, volume, área, CM da montagem | Montagem → Propriedades de massa | `src/montagem/modelo.ts:415` `massaDaMontagem`; `montagem/main.ts:2797` | soma por componente; CM ponderado pela massa; sem material ρ = 1; **sem inércia** | — | MISTO (`teste-montagem.ts`, seção "massa"; não conferi a referência) |
| 5.10 | Massa por item [g] | Lista de materiais e CSV | `montagem/main.ts:~2880` `linhasLista` | V × ρ; em branco sem material | — | — |
| 5.11 | Volume de interferência [mm³] | Montagem → Interferência | `src/kernel/worker.ts:184` | volume do comum de cada par com caixas que se tocam (`measureShapeVolumeProperties`, não a medida de 5.1); corta ≤ 1e−4 mm³ | 1e−4 mm³ | — |
| 5.12 | Distância mínima e ΔX;ΔY;ΔZ [mm] | Medir (Peça e Montagem) | `avaliar.ts:81` `medir` | `BRepExtrema_DistShapeShape`; só os 2 primeiros itens | — | IND: topo–base de caixa (`teste-recursos.ts:263`) |
| 5.13 | Distância entre pontos tocados | Medir | idem | norma da diferença (sem kernel) | — | — |
| 5.14 | Centro a centro [mm] | Medir | idem + `src/kernel/topologia.ts:39` | centro da assinatura; no cilindro é `eixo.Location()` | — | — |
| 5.15 | Ângulo [°] | Medir | idem | acos(\|a·b\|): sempre 0–90°; face usa a normal, aresta usa a direção | — | — |
| 5.16 | Distância normal [mm] | Medir (duas faces paralelas) | idem | projeção da diferença dos centros na normal | ângulo < 1e−6° | — |
| 5.17 | Comprimento, diâmetro, raio, centro, área, perímetro, normal, X;Y;Z de uma entidade | Medir | `avaliar.ts:54` `descreverUm` | kernel | — | — |
| 5.18 | Área e centroide da seção [mm²; mm] | Propriedades de seção | `avaliar.ts:326` `propriedadesSecao`; `main.ts:4703` | propriedades de superfície do kernel, face plana | só face plana | IND: retângulo (`teste-recursos.ts:267`) |
| 5.19 | Iu, Iv, Iuv, J [mm⁴] | idem | idem | no centroide; J pela normal; Iuv pela diagonal | — | IND: retângulo (b·h³/12); **Iuv ≠ 0 nunca testado** |
| 5.20 | I1, I2 e ângulo [mm⁴; °] | idem | idem | círculo de Mohr | — | — |
| 5.21 | Wu, Wv [mm³] | idem | idem | I / maior \|distância\| em 17 pontos por aresta (um W só, o menor) | — | IND: retângulo |
| 5.22 | Raios de giração ku, kv [mm] | idem | idem | √(I/A) | — | IND: retângulo (só ku) |
| 5.23 | Verificar: válida, nº de faces e arestas, curtas, menor aresta e face | Avaliar → Verificar | `avaliar.ts:414` `verificar` | `BRepCheck_Analyzer`; curta < 0,01 mm | 0,01 mm | IND em caixa (6 faces, 12 arestas); medidas mínimas sem teste |
| 5.24 | Espessura mínima [mm] | Análise de espessura | `src/analises.ts:68` `coresEspessura` | raio contra a normal do vértice na malha; ~4000 vértices amostrados; alvo 2 mm | — | — |
| 5.25 | Volume por região | Dividir (lista de regiões) | `regenerar.ts:3320`; `main.ts:1306` | volume do kernel | — | não conferido |
| 5.26 | Lista de corte: caixa, espessura, raio, K, nº de dobras, corte, recortes, área, massa | Chapa → Exportar DXF | `main.ts:~5005`; `src/kernel/dxf.ts` | massa = área × t × ρ | — | IND: largura, corte, BA, área (`teste-recursos.ts:552–847`); massa sem teste (fator K é frente 8) |

### Gráficos (mapas de cor) da frente 5

| Gráfico | O que mostra | Onde | Teste |
|---|---|---|---|
| G5.1 Inclinação | verde/amarelo/vermelho pelo seno da normal com a direção (padrão +Y, 1°) | `analises.ts:18` | — |
| G5.2 Curvatura | azul→vermelho, relativo ao máximo; **sem legenda nem número** | `analises.ts:34` | — |
| G5.3 Espessura | vermelho→verde até 2 × alvo; cinza sem acerto | `analises.ts:68` | — |
| G5.4 Zebra | visual, sem valor | `analises.ts:103` | — |

**Fora deste inventário (não li):** cotas do Desenho e do esboço; volumes de cauda (`src/aeronave/modelos.ts:109`, frente 4);
valores de planta da asa (frentes 2 e 4); folgas dentro de recursos (não há comando "folga" na tela, pelas buscas).

**Suspeitas da frente 5 (nada foi mexido):**
1. 5.11 — `src/kernel/worker.ts:201`: [lido] se o booleano de um par falha, o `catch` é vazio e a janela pode dizer
   "Nenhuma interferência". [suposto] ocorre com superfícies difíceis. Sem teste.
2. 5.15 — `avaliar.ts:~108`: [lido] com uma face e uma aresta, o ângulo é entre a **normal** e a aresta: aresta paralela
   à face aparece como 90°. [lido] ângulos obtusos viram o suplementar.
3. 5.14 — `topologia.ts:39`: [lido] o ponto do cilindro é a origem do eixo da superfície, arbitrária ao longo do eixo;
   [suposto] "Centro a centro" entre dois furos paralelos pode somar um desvio axial.
4. 5.9/5.10 — `worker.ts` (`massaPecas`) e `montagem/main.ts:~2815`: [lido] componente sem sólido no kernel é pulado sem
   aviso e a contagem "Componentes" só mostra os somados. [suposto] componente só de malha STL fica fora da massa.
5. 5.2, 5.11, 5.17, 5.18 — [lido] área e volume de interferência não usam a medida fina de 5.1; o próprio código diz que a
   padrão erra até 2,7 % no volume em perfil fino. [suposto] a área de asa/fuselagem em B-spline pode ter erro parecido.
6. 5.21 — [lido] a fibra extrema é amostrada em 17 pontos por aresta; [suposto] em borda curva W pode sair até ~2 % alto.

## Frente 6 — WJFlow: **pendente** (não lida)

A conversa parou antes por falta de espaço de contexto. Ponto de partida, sem leitura do conteúdo: `src/flow/lbm.ts`
(solver e forças), `src/flow/estudo.ts`, `src/flow/campo.ts`, `src/flow/geometria.ts`, `src/flow/main.ts` (o que a tela
mostra), `docs/global/wjflow.md`, `scripts/teste-flow.ts`. Inclui conferir o ar de `src/comum/ar.ts` (item 1.11). Afere
só o que o WJFlow já faz (W1–W4 segue suspenso).
