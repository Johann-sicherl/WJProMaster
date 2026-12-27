# Aferição — inventário das frentes 3 (arrasto total) e 4 (voo, missão, assistente, massa e CG)

Continuação de `inventario-aeronave.md` (frentes 1 e 2), mesmas colunas, lido no `main` 3e59264. Só leitura do código:
nada foi aferido nem corrigido. **Teste:** **IND** = referência independente; **PRÓPRIA** = o teste repete a nossa fórmula
ou compara o app com ele mesmo; **MISTO**; **—** = sem teste. A busca de testes foi por grep de trechos: confirmar na ficha.

## Frente 3 — Arrasto

| # | Grandeza [unidade] | Onde aparece | Arquivo:linha · função | Fórmula / hipóteses (como no código) | Faixa declarada | Teste |
|---|---|---|---|---|---|---|
| 3.1 | CDi da malha (Trefftz) e por superfície [—] | Sustentação e arrasto; curva e polar CL × CDi | `src/aerofolios/vortices.ts:652` | plano de Trefftz sobre as superfícies de asa do documento (cauda entra se for asa); fuselagem não entra | asa fina, sem atrito (`src/ui/malhaVortices.ts:31`) | ficha na frente 2 |
| 3.2 | Arrasto induzido [N] (malha) | idem | `src/aerofolios/contaVortices.ts:187` | q·S·CDi; ρ a 20 °C fixo (`conferirVoo:150`) | idem | ver frente 2 |
| 3.3 | Oswald calculado e CL/CDi | idem | `vortices.ts:661` | CLT²·S / (π·b²·CDi) | — | ver frente 2 |
| 3.4 | CD induzido de cruzeiro [—] | Missão; Assistente | `src/aerofolios/missao.ts:169` | CL²/(π·e·A), `e` digitado; CL = 2W/(ρV²S) | faixas dos campos da missão | PRÓPRIA (`teste-missao.ts:73`) |
| 3.5 | Arrasto induzido no cruzeiro [N] | Assistente | `src/aeronave/assistente.ts:239` | W·CDi/CL | idem | — |
| 3.6 | Cd do perfil no cruzeiro [—] | cartão da Missão ("Cd") | `missao.ts:391` | polar do NeuralFoil no Re do cruzeiro (corda média geométrica), lida no α em que Cl do perfil = CL **da asa** | recusa "semPolar"/"cruzeiro"; aviso de confiança baixa | — (só o porte da polar) |
| 3.7 | CD da asa (perfil + induzido) [—] | usado na nota e no desempate | `missao.ts:394` | cd2D + CDi; sem distribuição na envergadura | — | — |
| 3.8 | Arrasto da asa [N] e eficiência CL/CD | resultado da Missão (`varreduraMissao.ts`; conferir se a tela mostra: `painelMissao.ts:248` só escreve o Cd) | `missao.ts:399` | W·CDa/CL; CL/CDa (só a asa) | — | — |
| 3.9 | Critério "arrasto" (nota e frase "X % acima do menor") | Missão | `missao.ts:300` e `:413` | cdMin/cd (**Cd de perfil**, sem o induzido) | — | conferir |
| 3.10 | Cd, Cl×Cd, Cl/Cd da polar 2D | Seletor de perfis (gráficos) | `src/aerofolios/graficosPolar.ts:32` | ficha na frente 1 | frente 1 | frente 1 |

`src/aeronave/arraste.ts` é arraste de peças com o ponteiro, **não** é arrasto aerodinâmico: fora deste inventário.

### O que falta para o arrasto total (nada disto existe no código)

1. **Perfil da asa na janela "Sustentação e arrasto"**: hoje só induzido. Falta integrar o cd da polar faixa a faixa (Cl e Re locais, corda local; há `faixas` em `contaVortices.ts:189`), com flape/aileron defletido.
2. **Perfil da cauda** (estabilizador, deriva, cauda em V): mesma integração, com η (pressão dinâmica na cauda).
3. **Fuselagem e corpos** (fuselagem, booms, corpo de revolução, carenagens): área molhada, coeficiente de atrito (laminar/turbulento, Re pelo comprimento), fator de forma, arrasto de base.
4. **Área molhada** de cada parte: não há cálculo (conferir se o kernel já a mede como propriedade do sólido).
5. **Interferência** (asa–fuselagem, junções da cauda, booms).
6. **Arrasto de compensação (trim)**: deflexão/sustentação da cauda para Cm = 0.
7. **Trem de pouso, hélice parada, antenas, frestas de comandos, rugosidade e itens avulsos** (lista de CD·S manual).
8. **Ponta/winglet**: efeito induzido já entra pela malha; o atrito da lâmina não.
9. **Aeronave completa**: soma CD0 + CDi (+ trim) referida à área da asa, curva de arrasto × velocidade, L/D, velocidades de menor arrasto e de menor potência, potência requerida.
10. **Telas**: separar as parcelas e escrever o que ficou de fora; a Missão e o Assistente usam `e` digitado e não o da malha.
11. **Referências** a fixar antes (métodos de livro-texto de arrasto parasita; ensaios de baixo Reynolds).

Total da frente 3: **9 grandezas** próprias (3.1–3.9; 3.10 já contada na frente 1); **sem teste:** 3.5, 3.6, 3.7, 3.8.

## Frente 4 — Atmosfera, velocidades, missão, assistente, massa e estabilidade

A tela do assistente está sendo fechada noutra conversa: aqui valem os cálculos do **motor** (`src/aeronave/assistente.ts`).
"Missão" = `src/aerofolios/missao.ts`; "Assist." = `assistente.ts`; T1 = `teste-missao.ts`, T2 = `teste-assistente.ts`.

| # | Grandeza [unidade] | Onde aparece | Arquivo:linha · função | Fórmula / hipóteses (como no código) | Faixa declarada | Teste |
|---|---|---|---|---|---|---|
| 4.1 | Densidade ρ [kg/m³] e pressão [Pa] | Missão, Assist., malha, WJFlow | `src/comum/ar.ts:20` `propriedadesAr` | p da atmosfera padrão pela altitude; ρ = p/(287,05·T) com T **digitada**, sem gradiente | altitude −500 a 11 000 m (`voo.ts`) | PRÓPRIA (`teste-missao.ts:63`) |
| 4.2 | Viscosidade μ, ν e velocidade do som [m/s] | idem | idem | Sutherland; a = √(1,4·287,05·T) | — | conferir |
| 4.3 | Reynolds e Mach [—] (seletor, estol, cruzeiro) | Perfis, Missão, Assist. | `src/aerofolios/voo.ts` `numerosDeVoo`; `missao.ts:151` | V·c/ν, V/a; c = corda média **geométrica** √(S/A) na Missão | idem | PRÓPRIA (`:69`) |
| 4.4 | Peso [N] e carga alar [g/dm²] | Missão, Assist. | `missao.ts:154` | W = m·9,80665 | campos | PRÓPRIA |
| 4.5 | Envergadura e corda pela área e alongamento | Missão | `missao.ts:151` | b = √(A·S), c = √(S/A) | campos | conferir |
| 4.6 | Área pelo estol e área pela envergadura [dm²] | Missão; dimensionar | `missao.ts:177` e `:181` | S = 2W/(ρV²·CL); CL padrão 1,0 (faixa 0,6–1,4); S = b²/A | 0,6–1,4 | conferir |
| 4.7 | CL de estol e de cruzeiro | Missão, Assist. | `missao.ts:151` | 2W/(ρV²S), sem carga da cauda | — | PRÓPRIA (`:70`) |
| 4.8 | Cl exigido do perfil no estol | Missão | `missao.ts:168` | CL_estol/0,9 (`FATOR_CL_ASA`) | — | conferir |
| 4.9 | CLmax da asa e velocidade de estol da planta [m/s] | Assist. | `assistente.ts:226-227` | CLmax = 0,9·Clmax; V = V_pedida·√(CL/CLmax); sem flape, afilamento, torção | aviso se > 1 % acima | conferir |
| 4.10 | Ângulo no cruzeiro e no estol, ângulo do nariz [°] | cartão da Missão | `missao.ts:215` `alfaNoCl`, `:380-405` | interpola a polar 2D no CL da asa; desconta incidência | recusa "nariz"/"cruzeiro" | conferir |
| 4.11 | Folga de estol [%] | cartão | `missao.ts:396` | 0,9·Clmax/CL_estol − 1; "≥" no limite da varredura | — | conferir |
| 4.12 | Cm, confiança e nota ponderada dos 4 critérios | Missão | `missao.ts:349` `selecionarPerfis` | notas relativas ao melhor; pesos por preset | confiança baixa avisa | PRÓPRIA (`teste-missao`, `teste-varredura-missao`) |
| 4.13 | Alongamento, área, envergadura, cordas raiz/ponta, corda média aerodinâmica, x e z dela | Assist., painel Asa | `src/aerofolios/asa.ts:499` `valoresAsa` (ficha na frente 2) | planta | — | ver frente 2 |
| 4.14 | Áreas do estabilizador e da deriva [dm²] e braços [mm] | Assist. | `modelos.ts:106`; `assistente.ts:240` | área das meias asas; braço entre os ¼ das cordas médias | cauda atrás da asa | — direto |
| 4.15 | Volumes de cauda Vh e Vv | Assist., painel da aeronave (`painel.ts:85`) | `src/aeronave/modelos.ts:109` `volumesDeCauda` | Σ área·braço/(S·c) e /(S·b); cauda em V por cos² e sen² do giro | usual 0,3–0,6 e 0,02–0,05 (`modelos.ts:58`) | PRÓPRIA (`teste-modelos-aeronave.ts:65`) |
| 4.16 | Inclinação da sustentação da asa e da cauda [1/rad] | Assist. | `assistente.ts:97` | 2πA/(2+√(A²+4)); sem enflechamento | alongamento baixo avisa | PRÓPRIA (T2 `:35`) |
| 4.17 | Deflexão do escoamento na cauda dε/dα | Assist. | `assistente.ts:100` | 2a/(πA) | cauda longe atrás | PRÓPRIA (T2 `:37`) |
| 4.18 | Ponto neutro [% c̄ e mm] | Assist. | `assistente.ts:103` e `:229` | 0,25 + η·Vh·(a_c/a_a)·(1−dε/dα); sem fuselagem | η digitado | PRÓPRIA (T2); `conferirPelaMalha:415` compara com o nosso VLM |
| 4.19 | Margem estática [% c̄], CG mais à frente/atrás e recomendado | Assist. | `assistente.ts:231-245` | (x_n − x_cg)/c̄ | 5–15 % (`:29`) | PRÓPRIA |
| 4.20 | Massa total e x do centro de massa por massas pontuais | Assist. (motor) | `assistente.ts:115` `centroDeMassa` | média ponderada, só em x | massas ≥ 0; aviso se difere > 10 % | PRÓPRIA (T2) |
| 4.21 | Massa e centro de massa de cada parte da estrutura [g, mm] | estrutura interna | `src/aeronave/estrutura/partes.ts:246` `massaDaParte` | tetraedros da malha × densidade | densidade > 0 | conferir (`teste-estrutura-asa`, sem citação achada) |
| 4.22 | Volume, massa e centro de gravidade da aeronave unida | União da aeronave | `src/kernel/uniao-aeronave.ts:262-269` | volume e centro do kernel; **uma densidade só**, sólido como modelado; sem equipamentos | — | MISTO (`teste-uniao-aeronave.ts:138,198`: simetria e soma) |
| 4.23 | Dimensionamento (planta e cauda sugeridas) | Assist. | `assistente.ts:306-400` `dimensionar(ComPolares)` | área pelo estol com 0,9·Clmax; volumes-alvo 0,5 e 0,035 | `recusaDaPlanta` | PRÓPRIA (T2, ida e volta) |

Gráficos: a frente 4 não tem gráfico próprio achado (os da polar e da malha estão nas frentes 1 e 2); conferir na
tela final do assistente. Não há no app: velocidade máxima, de menor arrasto, de subida, autonomia, decolagem e pouso,
margem dinâmica, CG em y/z no assistente nem lista de massas que alimente o CG a partir da estrutura ou da união.

## Fecho

**Totais:** frente 3 = 9 grandezas; frente 4 = 23 linhas de grandezas (várias agrupam 2–7 valores); 0 gráficos próprios.

**Sem teste (ou nenhum achado por grep — confirmar):** 3.5, 3.6, 3.7, 3.8; 3.9, 4.2, 4.5, 4.6, 4.8, 4.9, 4.10, 4.11,
4.14, 4.21. **Nenhuma** grandeza das frentes 3 e 4 tem referência independente: as demais são PRÓPRIA ou MISTO.

### Suspeitas a conferir (nada foi mexido)

1. `src/aerofolios/contaVortices.ts:154` e `:179` — a malha usa T = 20 °C; Missão/Assist. usam a T digitada
   (`missao.ts:152`): duas densidades no mesmo projeto, e `conferirPelaMalha` (`assistente.ts:415`) compara os dois mundos.
2. `src/comum/ar.ts:20-24` — pressão cai com a altitude, temperatura não; quem deixa a T padrão em altitude tem ρ, Re e Mach fora do padrão.
3. `src/aerofolios/missao.ts:413` e `:300-310` — o critério "arrasto" usa só o Cd de perfil, mas a frase diz "o menor arrasto
   no cruzeiro" / "X % acima": o percentual sobre o arrasto da asa (com induzido) seria menor.
4. `src/aerofolios/missao.ts:388-391` — o Cd 2D é lido no Cl do perfil = CL da asa, enquanto no estol se usa CL/0,9 (`:168`): tratamentos diferentes.
5. `src/aeronave/assistente.ts:239` e `missao.ts:169` — induzido com `e` digitado, não o Oswald da malha; o Assist. mostra só o induzido, apesar de ter as polares.
6. `src/aeronave/assistente.ts:103` — ponto neutro sem a fuselagem (que o leva à frente): margem pode ser otimista; conferir se o texto das hipóteses diz isso.
7. `src/kernel/uniao-aeronave.ts:269` — massa = volume × uma densidade; asa em espuma e peças diferentes dão massa e CG distantes do real.

### 5 de maior risco (ordem)

1. **Arrasto total inexistente** (frente 3): o induzido, sozinho, pode ser lido como o arrasto do avião.
2. **Ponto neutro e margem estática** (4.18–4.19): decidem se o avião voa; sem referência independente e sem fuselagem.
3. **Velocidade de estol e CLmax da asa** (4.9, 4.6): fator 0,9 fixo, sem referência nem teste direto.
4. **Densidade/temperatura** (4.1, suspeitas 1 e 2): entra em toda força, CL, Re e área.
5. **Massa e centro de massa** (4.20–4.22): três contas sem ligação entre si; o CG do assistente depende de digitação.

## Situação (27/12/2026)

Frentes 3 e 4 inventariadas; 5 e 6 seguem pendentes. Não lidos a fundo: `varreduraMissao.ts`, a tela do assistente e o
texto de `hipoteses()`.
