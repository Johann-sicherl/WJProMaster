# Aferição — Etapa 0, inventário B2: frentes 8 e 9

> Plano em `docs/global/pedidos/afericao-calculos.md`. Só leitura do código (ramo `claude/afericao-inventario-b`, 27/12/2026).
> **Nada foi aferido, medido nem corrigido.** "Suspeita a conferir" é leitura de código, sem caso rodado.

## Como ler

- **Teste / referência:** `indep.` = valor de tabela, solução exata ou conta à mão diferente do código · `própria` = o teste
  repete a fórmula do código (ou compara o motor com ele mesmo) · `—` = sem teste.
  "indep." não quer dizer aferido: nenhum teste citado traz fonte com edição e página.
- **Faixa:** só a declarada (no código ou na tela); `não declarada` quando não há.
- Linhas como `arquivo:linha`, caminhos a partir de `src/`.

## Frente 8 — Engrenagens, chapa e fixação

### 8.1 Engrenagens (`biblioteca/engrenagens.ts`, `kernel/engrenagem.ts`)

Telas: painel "Engrenagens" da Biblioteca (`painelEngrenagens.ts:134`, valores e avisos), cotas de Ø sobre o modelo e no
Desenho (`cotasEngrenagem.ts`, `desenhoCotasEngrenagem.ts`), painel do par na Montagem (`montagem/main.ts:1633-1640`).
Testes: `scripts/teste-engrenagens.ts` e `teste-cotas-engrenagem.ts`. Entradas validadas em `geometria` (:84).

| Grandeza (unidade) | Onde | Arquivo:linha · função | Fórmula e hipóteses | Faixa | Teste / ref. | Gráfico |
|---|---|---|---|---|---|---|
| inv α e inversa (rad) | interno | engrenagens.ts:29, :31 `invInversa` | tan α − α; Newton a partir de ∛(3v) | v ≥ 0 (comentário, sem trava) | inv 20° de tabela: indep.; ida e volta: própria | — |
| Cilíndrica: d, da, df, db (mm) | painel, cotas | :84 `geometria` | d = z·mt; da = d + 2mn(1+x); df = d − 2mn(1,25−x); db = d·cos αt | z 4–400; \|x\| ≤ 1,5; 0 < α < 45° | m2 z20 e x = 0,3: indep. | cotas de Ø |
| mt, αt, β, passo pt (mm, °) | painel | :84 | mt = mn/cos β; αt = atan(tan αn/cos β); pt = π·mt | β 0–45° | mt, d, da, αt: própria (mesma fórmula); passo 2π: indep. | — |
| Espessura do dente st e no raio ρ (mm) | painel, perfil | :84, :159 `meioAngulo`, :165 | st = mt(π/2 + 2x·tan αn); ψ(ρ) = st/2r + inv αt − inv αρ | ρ ≥ rb | no primitivo (fórmula e medida no sólido): própria; fora do primitivo: — | — |
| Interna: da, df, aro (mm) | painel, cotas | :84 | da = d − 2mn(1+x); df = d + 2mn(1,25−x); aro = df + 6mn ou digitado | z ≥ 12; aro > df + mn | m2 z60: indep. | cotas |
| Perfil evolvente (pontos) | sólido | :182 `pontosEvolvente`, :199 `contornoDentado`, :284 | evolvente exata amostrada em t uniforme (n = 24); sem trocoide nem rebaixo na raiz | — | espessura medida no sólido e volume = área × b: própria; forma do flanco contra pontos de referência: — | — |
| Sem-fim: d1, da1, df1, γ, pz, avanço (mm, °) | painel, cotas | :84, :50 `anguloAvanco`, :224 `contornoSemFim` | d1 = q·m; ra = r+m; rf = r−1,2m; γ = atan(z1/q); avanço = z1·π·m; flanco reto na seção axial | z1 1–8; q 4–30 | m2 q10: indep.; perfil: — | — |
| Coroa: d2, da, df, αn, x (mm) | painel | :84 | helicoidal com β = γ; d2 = z2·m; sem garganta (sem côncavo) | q 4–30 | d2, β: indep./própria; da e df: — | — |
| Cônica: δ, Re (mm, °) | painel | :84 | δ = atan(sin Σ/(z2/z + cos Σ)); Re = r/sin δ | Σ 10–170°; b ≤ Re/2; z2 ≥ 4 | 20/40 a 90°: indep.; Σ ≠ 90°: — | — |
| Cônica: perfil (Tredgold), Ø externo teórico e na face plana, zv | painel, cotas | :254 `raioNaFaceConica`, :259 `contornoConica`, :415-417 | engrenagem virtual rv = r/cos δ; projeção pelo vértice no plano da face maior | método aproximado (declarado no comentário) | espessura no primitivo: própria; Ø da face plana: conferir em teste-cotas (própria) | cotas |
| Cremalheira: perfil, altura do dente, nº de dentes (mm) | painel | :324 `perfilCremalheira`, :370 | ha = mn, hf = 1,25mn, flancos a αt; nº = ⌊L/pt⌋ | L ≥ 2π·mt; H > 2,25mn | volume = perfil × b: própria; perfil: — | — |
| Ponta fina (aviso) e dente pontudo (erro) | painel | :150 `conferirDente`, :420 | sa = 2ρψ(ra); aviso se < 0,25·m | — | — (conferir) | — |
| Deslocamento mínimo x_min (aviso de rebaixo) | painel | :168 `deslocamentoMinimo`, :423 | 1 − z_eq·sin²αt/(2 cos β); supõe ferramenta com ha = 1·m | não vale para coroa e interna | — (conferir) | — |
| Chaveta DIN 6885 b × h, t2 (mm) | painel, sólido | :347 tabela, :355 | tabela digitada no código | furo 6–150 (rever limite real da tabela) | volume com 6×6: indep. para Ø20; demais linhas: — | — |
| Parede entre furo e raiz (aviso) | painel | :430 | r_furo + t2 > raiz − 1·mn | — | — | — |
| Sólido: furo, cubo, rasgo | modelo | kernel/engrenagem.ts:116 | corte/união de cilindro e caixa; rasgo medido do raio do furo + t2 | recusa furo ≥ raiz | volume: indep. | — |
| Sólido helicoidal/sem-fim (torção) | modelo | kernel/engrenagem.ts:59-82 | extrusão torcida de φ = b·tan β/r | — | cremalheira helicoidal: própria; ângulo de hélice medido no sólido: conferir | — |
| Par externo: a, αw, i, εα (mm, °) | Montagem | engrenagens.ts:453, :473-475 | inv αw = inv αt + 2tan αn(x1+x2)/(z1+z2); a = (z1+z2)mt cos αt/(2cos αw); εα transversal | aviso εα < 1,1 | a = 60 e razão: indep.; αw: própria; εα: — | — |
| Par interno: a, αw, i | Montagem | :485 | mesma com z2−z1 e x1+x2 | — | x = 0: indep.; com x: — | — |
| Cremalheira + pinhão: distância, avanço/volta (mm) | Montagem | :453-512 | r + x·m; 2πr | — | x = 0: indep. | — |
| Cônicas, sem-fim + coroa: a, i | Montagem | :453-512 | a = r1 + r2 + x·m; i = z2/z1 | dentesPar e q conferidos | a = 50, i = 20: indep. | — |
| Pose do par (posição e fase dos dentes) | Montagem | :548 `poseDoPar` | posição pela distância; fase de meio passo | — | conferir interferência: ver teste-engrenagens (própria) | 3D |
| Cotas de Ø (externo, primitivo, interno) e texto | modelo, Desenho | cotasEngrenagem.ts:49, :54, :76 | 2·ra, 2·r (interna: aro, d, da; cônica: face plana) | — | teste-cotas-engrenagem: própria | linhas de cota |
| Larguras sugeridas (mm) | ao trocar o tipo | painelEngrenagens.ts:67, :72, :75 | sem-fim: m(11+0,06·40) + πm; coroa: 2m√(q+1); cônica: 5m | z2 = 40 fixo | — | — |

**Suspeitas a conferir (engrenagens)**

- `biblioteca/engrenagens.ts:473` e `:485` + `:31`: com x1+x2 (ou o termo interno) muito negativo, v < 0 entra em `invInversa`,
  que só promete v ≥ 0; αw sai negativo e o cosseno esconde o erro (deveria ser recusado).
- `biblioteca/engrenagens.ts:475`: εα só transversal; helicoidal não soma εβ = b·sin β/(π·mn) e pode avisar "recobrimento baixo"
  sem motivo; par interno, cônico e sem-fim não têm recobrimento.
- `biblioteca/engrenagens.ts:453-500`: não se vê conferência de interferência de ponta (interna com z2−z1 pequeno) nem do
  círculo de início da evolvente.
- `biblioteca/painelEngrenagens.ts:67`: comprimento do sem-fim sugerido usa z2 = 40 fixo, qualquer que seja a coroa.
- `biblioteca/engrenagens.ts:84` (coroa): roda sem garganta; o "Ø externo" não é o de uma coroa de catálogo (limite a escrever na tela).

### 8.2 Chapa metálica (`kernel/chapa.ts`, `kernel/regenerar.ts`, `kernel/dxf.ts`)

Telas: painéis dos recursos (`ui/esquemas.ts:380-500`), "Tabela de dobra" (`main.ts:5035`), "Lista de corte (planificado)"
(`main.ts:5008-5022`), vista planificada da Peça e do Desenho, DXF. Testes: `scripts/teste-recursos.ts:550-846`.
Validação (`regenerar.ts:1079-1081`): t > 0, r ≥ 0, 0 ≤ K ≤ 1.

| Grandeza (unidade) | Onde | Arquivo:linha · função | Fórmula e hipóteses | Faixa | Teste / ref. | Gráfico |
|---|---|---|---|---|---|---|
| Margem de dobra BA (mm) | planificado, DXF | chapa.ts:247, :273; regenerar.ts:1691 | θ·(r + K·t) | K 0–1 | BA 90° (:562): própria; θ ≠ 90°: conferir | — |
| Tabela t, r, K por material | painel, "Tabela de dobra" | model.ts:1077 `TABELA_CHAPA` | valores fixos: aço r = t, K 0,44; inox r = 1,5t, K 0,45; Al r = t, K 0,43; não depende de ferramenta/V | t 0,5–6,3 | — (sem fonte citada no código) | tabela |
| Recuo da mãe (mm) | flange, dobra esboçada | chapa.ts:807 `recuo`; regenerar.ts:1675 | (r+t)·tg(θ/2) ou r·tg(θ/2); θ > 90°: tg = 1; centro: −BA/2 | — | indireto pelas larguras: própria; θ > 90°: — | — |
| Comprimento reto da flange (mm) | flange | chapa.ts:815 `comprimentoReto` | L − (r+t)·tg(θ/2) (externo virtual) ou L − r·tg(θ/2); mínimo 0 | θ > 90°: tg = 1 | 46 + BA + 16: indep. (conta à mão) a 90°; outros ângulos: — | — |
| Flange de meia-esquadria: trechos (mm) | recurso | regenerar.ts:1338-1346 | desconta (r+t)·tg em cada canto do perfil | recusa trecho ≤ 0 | conferir | — |
| Junta/degrau: trecho inclinado L (mm) | recurso | regenerar.ts:1715-1735 `junta` | L = (Z − (2r+t)(1−cos θ))/sin θ | 0 < θ < 180; Z mínimo | conferir | — |
| Comprimento de corte (mm) | Lista de corte | dxf.ts:95, :130 | soma de linhas e arcos de todos os laços | — | 300 e 300 + 10π (:553, :799): indep. | — |
| Área da chapa (mm²) | Lista de corte | dxf.ts:151-153 | polígono do maior laço − demais laços | supõe um só contorno externo | chanfro 5000 − 12,5 (:717): indep.; canto automático: conferir | — |
| Caixa L × A (mm), nº de dobras, recortes | Lista de corte | dxf.ts:155-158 | caixa envolvente; laços − 1 | — | largura/altura: indep. (100) e própria (com BA) | — |
| Massa do planificado (g) | Lista de corte | main.ts:5013 | área·t·densidade/1000 | sem material: não mostra | — | — |
| Planificado 3D (volume) | vista | chapa.ts:561 | paredes postas no plano a BA | — | volume = área × t (:567): própria | 3D |
| DXF: coordenadas, camadas, texto da dobra (° e R) | arquivo | dxf.ts:104 `dxfDoPlanificado` | entidades exatas; 6 casas; "CIMA/BAIXO ângulo R" | — | contagens/resumo; leitura do DXF por outro programa: — | DXF/Desenho |
| Quebrar canto: recuo do filete (mm) | recurso | regenerar.ts:1607 | d/tg(α/2) | — | chanfro: indep.; filete: conferir | — |

**Suspeitas a conferir (chapa)**

- `kernel/dxf.ts:151-153`: área = maior laço − **todos** os outros; com mais de um contorno externo (peças soltas) a área
  e a massa saem menores que o real; laço dentro de furo (ilha) também é subtraído.
- `kernel/chapa.ts:808`, `:817` e `kernel/regenerar.ts:1338`: para θ > 90° troca tg(θ/2) por 1; conferir contra a
  convenção do CAD de referência (canto vivo virtual / tangente) com bainha e flange de 135°.
- `kernel/regenerar.ts:1339-1344`: meia-esquadria desconta sempre (r+t), mesmo em perfil em Z, onde o canto vivo de um
  dos lados é interno.
- `model.ts:1077-1081`: tabela de dobra sem fonte nem ferramenta (V, punção); é sugestão, a tela não diz isso (conferir).
- `kernel/regenerar.ts:1081`: K = 0 e K = 1 aceitos (fora de qualquer chapa real; sem aviso).

### 8.3 Fixação (`biblioteca/dados.ts`, `gerar.ts`, `encaixe.ts`)

Telas: Biblioteca (cotas, designação, peça 3D) e inserção na Montagem (`montagem/main.ts:1841-1860`, comprimento sugerido e
tipo de furo). Testes: `scripts/teste-biblioteca.ts`.

| Grandeza (unidade) | Onde | Arquivo:linha · função | Fórmula e hipóteses | Faixa | Teste / ref. | Gráfico |
|---|---|---|---|---|---|---|
| Cotas por norma (s, k, dk, t, m, d1, d2, h…) (mm) | Biblioteca, sólido | dados.ts:92-187 (tabelas `SEXT`…`CILINDRICO`) | digitadas: ISO 4017/4762/10642/7380-1/4026/4032/7040/7089/8752/2338/15977/1051, DIN 938/935/315/127 B/6798 A | tamanhos de cada tabela | poucos pontos (M8 sextavado, M8 escareado…): indep.; restante: — | — |
| Faixas de comprimento lmin–lmax (mm) | lista de comprimentos | dados.ts:73-91; gerar.ts:59 `comprimentosDoPadrao` | filtro da lista `LISTA_COMPRIMENTOS` (:43) | por tamanho | conferir | — |
| Passo grosso e finos (mm) | designação, furo | dados.ts:46, :50 | tabela ISO 261 digitada | M2–M30 | conferir (usado nos testes, não conferido linha a linha) | — |
| Diâmetro do furo de rosca da porca (mm) | sólido | gerar.ts:273 `furoDaPorca` | d − 1,0825·P (diâmetro menor D1) | — | volume ISO 4032 M8: própria | — |
| Geometria das peças (volume, mm³) | sólido | gerar.ts:164 `construir` | sem rosca modelada (haste cilíndrica); formas simplificadas | — | 7 famílias contra solução exata da própria forma: indep. para o sólido, não para a norma | 3D |
| Massa do fixador (g) | Biblioteca | gerar.ts:345 `massaEmGramas` | volume·ρ/1000 | — | M8x30, M6x20, M8 arruela contra "tabela comercial" (sem fonte): indep., tolerância 3–5 % | — |
| Altura de apoio / pilha (mm) | Montagem | gerar.ts:282; encaixe.ts:159 | cabeça k, porca m, arruela h, pressão 2·s | — | 1,6 e 0 (:284-286): indep. | — |
| Comprimento mínimo sugerido (mm) | Montagem | encaixe.ts:198; main.ts:1841 | espessura + pilha + (porca + 2P) ou 1,5·d em furo roscado, qualquer material | — | 17,2 e outro (:302, :305): própria/à mão | — |
| Compatibilidade do furo (folga/roscado/…) | Montagem (aviso) | encaixe.ts:207 | broca = d − 1,0825P; folga até 1,15d + 1,2; roscado broca −0,25/+0,45 | — | conferir | — |

**Suspeitas a conferir (fixação)**

- `biblioteca/encaixe.ts:200`: rosca no material = 1,5·d sempre (aço costuma 1·d, alumínio 2·d); a tela não diz a hipótese.
- `biblioteca/gerar.ts:288`: arruela de pressão com altura 2·s (altura livre); apertada fica ≈ s — comprimento sugerido maior.
- `biblioteca/dados.ts:92-187`: tabelas sem edição de norma citada; DIN 127 e DIN 6798 são normas retiradas (conferir valores).
- `biblioteca/encaixe.ts:211`: folga de rosca aceita é janela fixa em mm, larga para M2 e apertada para M30.

## Frente 9 — WJSlicer3D (tempo, material, purga, custo)

Telas: painel de resultado (`slicer/main.ts:875-881`, `:1098-1110`), tempo calibrado (`:1261-1265`, `:1439-1442`), janela
de orçamento (`orcamentoUi.ts`), proposta (`proposta.ts`). Testes: `teste-slicer.ts`, `teste-orcamento.ts`,
`teste-multimaterial.ts`, `teste-matriz-purga.ts`, `teste-abas.ts`. **Os testes NÃO foram abertos nesta passada** (teto de
contexto): a coluna "Teste / ref." traz o arquivo provável, a classificar `indep.`/`própria`.

| Grandeza (unidade) | Onde | Arquivo:linha · função | Fórmula e hipóteses | Faixa | Teste / ref. | Gráfico |
|---|---|---|---|---|---|---|
| Tempo de movimento (s) | resultado | planejador.ts:24 `tempoTrapezio` | trapézio/triângulo com aceleração; junção por jerk; `a2d` para Klipper | — | teste-slicer (classificar); sem comparação com impressão real citada | — |
| Tempo mínimo de camada e tempo total (s) | resultado | planejador.ts:1-21; fatiar.ts:684-685 | desacelera a extrusão para resfriar; preparo da máquina à parte (`preparoMin`) | por material/máquina | classificar | — |
| Tempo calibrado (s) | resultado, orçamento | main.ts:875, :1261, :1442 | tempo × fator = real/estimado informado, um fator por máquina | — | classificar | — |
| Volume extrudado (mm³) | resultado | fatiar.ts:293, :427 | L · espaçamento(w,h) · h · fluxo do recurso · fluxo do material | — | classificar | vista 3D/camadas |
| Comprimento de filamento (m) | resultado | fatiar.ts:667-670 | V/(π·0,875²)/1000; Ø1,75 fixo | — | classificar | — |
| Massa por cor e total (g) | resultado | fatiar.ts:669 | V/1000·ρ do material | — | classificar | — |
| Custo do filamento (R$) | resultado | fatiar.ts:670; main.ts:881 | massa/1000·R$/kg | preço ≥ 0 | classificar | — |
| Trocas, purga e aproveitada (nº, mm³) | tabela por par | fatiar.ts:504-512, :674-678 | matriz de purga × multiplicador − aproveitada (preenchimento/objetos/suporte) | até 4 cores | teste-matriz-purga (classificar) | tabela |
| Tempo de troca (s) | idem | fatiar.ts:515 | tempo fixo da troca + purga/vazão de purga | vazão ≥ 0,1 | classificar | — |
| Torre de purga (mm³, lado mm) | resultado, mesa | fatiar.ts:576-640 | anel + borda + linhas (volume por troca); cresce se não couber | — | teste-multimaterial (classificar) | vista |
| Linha do orçamento: custo, preço, lucro (R$) | janela de custos | orcamento.ts:366 `contaDaLinha` | q·custo; preço = custo·(1 + lucro%) (marcação, não margem) | — | teste-orcamento (classificar) | tabela |
| Preço unitário, final, lucro bruto/líquido (R$) | orçamento, proposta | orcamento.ts:380-397 `calcular`/`fechar` | unitário arredondado para cima; líquido = bruto·(1 − oferta%) | qtd ≥ 1 | conta da MATRIZ_V01 (regra de 16/11); classificar se os valores vêm da planilha | — |
| Faixas de preço, % matriz, valor/hora | orçamento | orcamento.ts:433-448 `tabelaFaixas` | custo × fator da faixa | — | classificar | tabela |
| Horas da mesa/pedido, rateio em centavos | orçamento | orcamento.ts:374, :452-459 | dias·24 + h; rateio proporcional | — | classificar | — |

**Suspeitas a conferir (WJSlicer3D)**

- `slicer/fatiar.ts:157`, `:667`: Ø1,75 fixo no comprimento (inclui a Kobra/P1S; sem opção 2,85).
- `slicer/orcamento.ts:390-397`: preço final = unitário arredondado × quantidade, mas o lucro sai de `precoLinhas − custo`
  (sem o arredondamento): lucro mostrado pode não fechar com preço − custo.
- `slicer/orcamento.ts:439-442`: nas faixas o líquido não é arredondado como o bruto/valor do pedido.
- `slicer/main.ts:1442`: calibração por uma única impressão substitui o fator; um tempo digitado errado afeta todos os
  resultados da máquina (conferir se há limite).

## Totais

| Parte | Grandezas (linhas de tabela) | Sem teste (`—`) | A conferir/classificar |
|---|---|---|---|
| 8.1 engrenagens | 24 | 4 | várias |
| 8.2 chapa | 13 | 2 | 4 |
| 8.3 fixação | 9 | 0 | 4 |
| 9 WJSlicer3D | 14 | 0 medido | 14 |
| **Total** | **60** | **6** (mais partes de outras linhas) | — |

Contagem por linha (uma linha pode juntar várias grandezas). Gráficos de curva: nenhum nestas frentes (só cotas, tabelas e
vistas 3D/camadas).

**Sem teste:** ponta fina/dente pontudo, x_min, parede furo–raiz, larguras sugeridas (engrenagens); tabela de dobra, massa
do planificado (chapa); partes marcadas "—" dentro de linhas com teste (coroa da/df, εα, flanco evolvente, leitura do DXF
por outro programa).

## Cinco de maior risco

1. Tempo de impressão (`slicer/planejador.ts:24`, `fatiar.ts:684`): vira preço; sem referência real citada.
2. Área e massa do planificado (`kernel/dxf.ts:151-153`): errada com mais de um contorno.
3. BA/recuo/comprimento de flange (`kernel/chapa.ts:807-821`): peça cortada errada; só 90° testado, contra a própria fórmula.
4. Preço e lucro do orçamento (`slicer/orcamento.ts:366-448`): vai ao cliente; arredondamentos a fechar.
5. Par de engrenagens com deslocamento (`biblioteca/engrenagens.ts:473-485`): αw e distância aceitam argumento inválido.

## Passagem (27/12/2026)

Frentes 8 e 9 inventariadas por amostras (grep e trechos). **Falta:** abrir os testes do WJSlicer3D e classificar
`indep.`/`própria`; conferir as células "conferir"; `slicer/cores.ts`, `perfis.ts` (valores dos materiais e máquinas) e
`docs/global/regras/wjslicer3d.md`/`wjcad.md` não foram lidos nesta passada. Frentes 10 e 11 seguem sem inventário.
