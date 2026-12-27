# Aferição — frente 2: asa pela malha de vórtices e valores da planta

Conferente independente (não escreveu o código aferido). Inventário: `inventario-aeronave.md`, "Frente 2".
Teste: `scripts/afericao-frente-2.ts`. **A seção 1 foi gravada (commit próprio) antes de rodar qualquer comparação; as
tolerâncias não mudam depois.** Ressalva: para montar os casos foram lidos o motor e o começo do `teste-vortices.ts`,
cujas tolerâncias já dão ideia de parte dos resultados (elíptica, asa retangular, asa esbelta).

## 1. Casos, referências e tolerâncias (fixados antes da comparação)

"Malha normal" é a que o usuário recebe por padrão (6 na corda × 20 na meia envergadura). Salvo aviso, a conta passa por
ela, porque é o número da tela que interessa.

**Referências, todas escritas no teste, sem importar nada do motor:**
- **[P]** linha sustentadora de Prandtl em série de Fourier, corda e torção quaisquer: Σ Aₙ sen nθ (μn + sen θ) = μ(α − α₀) sen θ.
- **[F]** fórmulas fechadas: elíptica CDi = CL²/(π·A); Helmbold; asa esbelta CLα = πA/2; placa 2D CLα = 2π (÷β com Mach);
  integrais de perfil fino na linha média NACA; descida do ar muito atrás de carga elíptica,
  ε(h) = (2CL/πA)·(1 − h/√(h² + (b/2)²)); efeito de diedro cos²Γ.
- **[M]** malha própria do conferente: ferraduras planas, linearizada, faixas uniformes com recuo de 1/4 de faixa na ponta
  (o app usa anéis e cosseno), levada a malha infinita por extrapolação. É outro programa, mas da mesma teoria: prova a
  implementação e a malha, não a física. Ela própria é conferida antes contra [F] e [P] (casos R).
- **[G]** geometria à mão. **[I]** atmosfera padrão pela hidrostática (288,15 K, 101 325 Pa, −6,5 K/km).

| Caso | O que compara | Referência | Tolerância | Motivo da tolerância |
|---|---|---|---|---|
| R1–R3 | [M]: elíptica (CDi), esbelta A = 0,1 (CLα), retangular A = 20 (CLα) | [F], [P] | 1 % · 2 % · 2 % | referência precisa ser melhor que o que vai julgar; em A = 20 a corda ainda conta ~1 % |
| A1 | Retangular 1000 × 200: área, alongamento, c̄, x do ¼ | [G] 20 dm² · 5 · 200 · 50 mm | 0,01 % | conta exata |
| A2 | Trapézio 200 → 120, b = 1000, recuo 20: os mesmos e enflechamento | [G] 16 dm² · 6,25 · 163,333 · 50,000 mm · 0° | 0,01 % (0,001°) | conta exata |
| A3 | Dois trechos (250 até 400; 150 em 800, recuo 60, 5° no trecho de fora) | [G] 36 dm² · 7,1111 · 229,630 · 69,630 mm · 2,5045° · y do ¼ 7,129 mm | 0,01 % | conta exata |
| A4 | Elíptica em 40 estações: área e c̄ | [F] πc₀b/4 e 8c₀/3π | 0,5 % | a tabela é um polígono inscrito |
| A5 | Referência da malha no A3 (área, c̄, envergadura, ponto do momento) | [G] | 0,01 % | tem de ser a mesma asa |
| B1 | Placa quase 2D (A = 5000): CLα; ponto neutro | [F] 2π; 25 % | 0,5 %; 0,5 % c | limite exato |
| B2 | NACA 2412 e 4412, quase 2D: α de CL 0 e Cm no ¼ | [F] | 0,1°; 0,003 | abaixo do que se ajusta em incidência de aeromodelo (~0,25°) |
| B3 | B1 a Mach 0,5: CLα | [F] 2π/β | 0,5 % | limite exato |
| C1 | Elíptica A = 8, 4°: CDi | [F] | 1 % | solução exata da teoria |
| C2 | Elíptica A = 8: CLα | [F] Helmbold | 3 % | Helmbold é ajuste aproximado |
| C3 | C1: carga na envergadura até 95 % da ponta | [F] elipse | 2 % da carga na raiz | leitura do gráfico |
| C4 | Asa esbelta A = 0,1: CLα e CDi | [F] πA/2 e CL²/(πA) | 2 % | erro da própria teoria é O(A) pequeno |
| D1–D3 | A = 20: retangular; trapézio λ = 0,4; o mesmo com −3° de torção na ponta. CLα; CDi em CL 0,5; carga até 95 % | [P] | 2 % · 5 % · 3 % da máxima | a linha sustentadora ignora a corda: ~1 % no CLα; na ponta a diferença é maior e entra no CDi |
| D3 | α de CL 0 da asa torcida | [P] | 0,05° | só depende da carga básica |
| E1–E3 | Retangular A = 6; trapézio do A2; enflechada 30°, λ = 0,5, A = 6. CLα; CDi/CL²; ponto neutro | [M] | 1 % · 2 % · 1 % c̄ | erro de malha aceitável para projeto; 1 % c̄ é ~1/5 de uma margem estática pequena (5 %) |
| E4 | Asa do A2 + estabilizador (400 × 100, 500 mm atrás, 60 mm acima): CLα total, CLα do estabilizador, ponto neutro | [M] | 1 % · 3 % · 1 % c̄ | a parcela da cauda é pequena; o que vale é o ponto neutro |
| F1 | Asa do A2 a 4°: malha normal × fina × 18 × 60 | convergência | CL 1 % · CDi 2 % · PN 0,5 % c̄ | erro de malha abaixo do erro do método |
| G1–G2 | Estabilizador 20 % de b, 10·b atrás de asa elíptica A = 8, na altura da esteira e 0,1·b acima: CLα com asa ÷ sem asa | [F] 1 − dε/dα | 5 % | ε entra no ponto neutro e na decalagem |
| H1 | Diedro de 10°, A = 10: CLα ÷ plana (área em planta) | [F] cos Γ | 2 % | interação entre os lados fica fora da fórmula |
| H2 | Cauda em V a 35°, A = 10: CLα ÷ plana (área da superfície) | [F] cos²Γ | 4 % | idem, com ângulo grande |
| I1 | CL pedido (0,5) atingido | — | 0,0001 | é o que o usuário digitou |
| I2 | Sustentação, arrasto (N) e momento (N·m) a 20 °C, nível do mar, 15 m/s | ½ρV²S·C à mão, ρ = p/(R·T) | 0,1 % | conversão de unidades |
| J1 | Pressão do app em 0, 500, 1000, 2000, 3000 m | [I] | 0,1 % | mesma atmosfera |
| J2 | Densidade usada na tela da malha nas mesmas altitudes | [I] | 1 % | a força em N é proporcional a ρ; 1 % é o erro de pesar o avião |
| J3 | Densidade no dia real (0 °C, 35 °C ao nível do mar; 30 °C a 1000 m) | p/(R·T) | 1 % | idem |

J2 e J3 são a suspeita 1 do inventário; o tamanho do erro (razão de temperaturas) já é previsível à mão, e a tolerância
vem do uso, não dele. **Fora da aferição:** estol, viscosidade, espessura, fuselagem (o método declara que não vê),
asa por curvas (2.28), desenho dos gráficos e comparação com ensaio publicado (nenhuma fonte foi lida nesta sessão).

## 2. Resultado

**74 de 87 comparações passaram; 13 reprovaram** (2 pela malha do app, 8 pela densidade do ar, 3 pela própria referência).
Rodar: `npx tsx scripts/afericao-frente-2.ts` (~7 s; com `--tabela`, as linhas abaixo).

Mudanças depois do commit das tolerâncias, nenhuma em tolerância: (a) o ângulo de referência do A3 tinha erro de conta à
mão (2,5045°; o certo é atan(35/800) = 2,5051°), corrigido no teste, e o caso passava com os dois; (b) as asas do teste usam
bordo de fuga mínimo 0, porque o app recusa 0,8 mm na ponta de 1 mm da elíptica; (c) no D3, a torção de referência
é a da superfície regrada (bordos retos da raiz à ponta), que é a peça real. As elípticas de C e G têm 16 estações.

| Caso | Comparação | App | Referência | Diferença | Tolerância | Resultado |
|---|---|---|---|---|---|---|
| R1 | [M] elíptica A = 8: CDi/CL² | 0,03982 | 0,039789 | +0,0773 % | 1 % | passou |
| R2 | [M] esbelta A = 0,1: CLα | 0,15703 | 0,15708 | −0,034 % | 2 % | passou |
| R3 | [M] retangular A = 20: CLα | 5,4336 | 5,5443 | −2 % | 2 % | passou |
| A1 | área (dm²) | 20 | 20 | 0 % | 0,01 % | passou |
| A1 | alongamento | 5 | 5 | 0 % | 0,01 % | passou |
| A1 | corda média (mm) | 200 | 200 | 0 % | 0,01 % | passou |
| A1 | x do ¼ (mm) | 50 | 50 | 0 % | 0,01 % | passou |
| A2 | área (dm²) | 16 | 16 | 0 % | 0,01 % | passou |
| A2 | alongamento | 6,25 | 6,25 | 0 % | 0,01 % | passou |
| A2 | corda média (mm) | 163,33 | 163,33 | +0,0000204 % | 0,01 % | passou |
| A2 | x do ¼ (mm) | 50 | 50 | 0 % | 0,01 % | passou |
| A2 | afilamento | 0,6 | 0,6 | 0 % | 0,01 % | passou |
| A2 | enflechamento | 0 | 0 | 0 ° | 0,001 ° | passou |
| A3 | área (dm²) | 36 | 36 | 0 % | 0,01 % | passou |
| A3 | envergadura (mm) | 1600 | 1600 | 0 % | 0,01 % | passou |
| A3 | alongamento | 7,1111 | 7,1111 | +0,0000156 % | 0,01 % | passou |
| A3 | corda média (mm) | 229,63 | 229,63 | +0,0000129 % | 0,01 % | passou |
| A3 | x do ¼ (mm) | 69,63 | 69,63 | +0,0000426 % | 0,01 % | passou |
| A3 | y do ¼ (mm) | 7,1287 | 7,1287 | −0,0000573 % | 0,01 % | passou |
| A3 | enflechamento | 2,5051 | 2,5051 | 0 ° | 0,001 ° | passou |
| A4 | elíptica: área (dm²) | 19,734 | 19,739 | −0,0255 % | 0,5 % | passou |
| A4 | elíptica: corda média (mm) | 169,74 | 169,77 | −0,0131 % | 0,5 % | passou |
| A5 | malha, área (dm²) | 36 | 36 | 0 % | 0,01 % | passou |
| A5 | malha, corda média (mm) | 229,63 | 229,63 | +0,0000129 % | 0,01 % | passou |
| A5 | malha, envergadura (mm) | 1600 | 1600 | 0 % | 0,01 % | passou |
| A5 | malha, x do momento (mm) | 69,63 | 69,63 | +0,0000426 % | 0,01 % | passou |
| B1 | A = 5000: CLα (1/rad) | 6,2766 | 6,2832 | −0,105 % | 0,5 % | passou |
| B1 | A = 5000: ponto neutro (% c) | 24,999 | 25 | −0,000559 % c | 0,5 % c | passou |
| B2 | NACA 2412: α de CL 0 | −2,1127 | −2,0772 | −0,0355 ° | 0,1 ° | passou |
| B2 | NACA 2412: Cm no ¼ | −0,05116 | −0,05312 | +0,00196 - | 0,003 - | passou |
| B2 | NACA 4412: α de CL 0 | −4,2194 | −4,1545 | −0,0649 ° | 0,1 ° | passou |
| B2 | NACA 4412: Cm no ¼ | −0,10192 | −0,10624 | +0,00432 - | 0,003 - | **reprovou** |
| B3 | Mach 0,5: CLα (1/rad) | 7,2464 | 7,2552 | −0,121 % | 0,5 % | passou |
| C1 | elíptica A = 8, 4°: CDi | 0,0044605 | 0,0044111 | +1,12 % | 1 % | **reprovou** |
| C2 | elíptica A = 8: CLα (1/rad) | 4,7743 | 4,9077 | −2,72 % | 3 % | passou |
| C3 | elíptica: maior diferença da carga | −2,2934 | 0 | −2,29 % da máxima | 2 % da máxima | **reprovou** |
| C4 | esbelta A = 0,1: CLα (1/rad) | 0,15701 | 0,15708 | −0,0457 % | 2 % | passou |
| C4 | esbelta A = 0,1: CDi | 0,000023904 | 0,000023898 | +0,024 % | 2 % | passou |
| D1 | retangular: CLα (1/rad) | 5,4329 | 5,5443 | −2,01 % | 2 % | **reprovou** |
| D1 | retangular: CDi em CL 0,5 | 0,0044008 | 0,0046224 | −4,79 % | 5 % | passou |
| D1 | retangular: maior diferença da carga | −6,3523 | 0 | −6,35 % da máxima | 3 % da máxima | **reprovou** |
| D2 | trapézio 0,4: CLα (1/rad) | 5,5859 | 5,6676 | −1,44 % | 2 % | passou |
| D2 | trapézio 0,4: CDi em CL 0,5 | 0,00406 | 0,0041236 | −1,54 % | 5 % | passou |
| D2 | trapézio 0,4: maior diferença da carga | −2,1086 | 0 | −2,11 % da máxima | 3 % da máxima | passou |
| D3 | trapézio 0,4 torcido −3°: CLα (1/rad) | 5,5835 | 5,6676 | −1,48 % | 2 % | passou |
| D3 | trapézio 0,4 torcido −3°: CDi em CL 0,5 | 0,0041827 | 0,0042079 | −0,6 % | 5 % | passou |
| D3 | trapézio 0,4 torcido −3°: maior diferença da carga | −0,88405 | 0 | −0,884 % da máxima | 3 % da máxima | passou |
| D3 | trapézio 0,4 torcido −3°: α de CL 0 | 0,83553 | 0,83914 | −0,00361 ° | 0,05 ° | passou |
| E1 | retangular A = 6: CLα (1/rad) | 4,2135 | 4,2146 | −0,0274 % | 1 % | passou |
| E1 | retangular A = 6: CDi/CL² | 0,05393 | 0,053921 | +0,016 % | 2 % | passou |
| E1 | retangular A = 6: ponto neutro (% c̄, da raiz) | 23,917 | 23,881 | +0,0363 % c̄ | 1 % c̄ | passou |
| E2 | trapézio do A2: CLα (1/rad) | 4,378 | 4,3799 | −0,0431 % | 1 % | passou |
| E2 | trapézio do A2: CDi/CL² | 0,051122 | 0,051113 | +0,0166 % | 2 % | passou |
| E2 | trapézio do A2: ponto neutro (% c̄, da raiz) | 29,701 | 29,676 | +0,0256 % c̄ | 1 % c̄ | passou |
| E3 | 30°, λ = 0,5, A = 6: CLα (1/rad) | 4,041 | 4,0354 | +0,139 % | 1 % | passou |
| E3 | 30°, λ = 0,5, A = 6: CDi/CL² | 0,054026 | 0,054099 | −0,135 % | 2 % | passou |
| E3 | 30°, λ = 0,5, A = 6: ponto neutro (% c̄, da raiz) | 106,39 | 106,63 | −0,233 % c̄ | 1 % c̄ | passou |
| E4 | asa + estabilizador: CLα (1/rad) | 4,932 | 4,9331 | −0,0238 % | 1 % | passou |
| E4 | CLα do estabilizador (1/rad, área da asa) | 0,51668 | 0,51594 | +0,143 % | 3 % | passou |
| E4 | ponto neutro (% c̄, da raiz da asa) | 60,207 | 60,131 | +0,0762 % c̄ | 1 % c̄ | passou |
| F1 | malha normal × 18 × 60: CL | 0,30545 | 0,30555 | −0,0333 % | 1 % | passou |
| F1 | malha normal × 18 × 60: CDi | 0,004772 | 0,0047752 | −0,0662 % | 2 % | passou |
| F1 | malha normal × 18 × 60: ponto neutro | 0,02203 | 0 | +0,022 % c̄ | 0,5 % c̄ | passou |
| F1 | malha fina × 18 × 60: CL | 0,30553 | 0,30555 | −0,00634 % | 1 % | passou |
| F1 | malha fina × 18 × 60: CDi | 0,0047746 | 0,0047752 | −0,0126 % | 2 % | passou |
| F1 | malha fina × 18 × 60: ponto neutro | 0,003173 | 0 | +0,00317 % c̄ | 0,5 % c̄ | passou |
| G1 | 1 − dε/dα, altura 0·b | 0,61097 | 0,62066 | −1,56 % | 5 % | passou |
| G2 | 1 − dε/dα, altura 0,1·b | 0,68848 | 0,69506 | −0,946 % | 5 % | passou |
| H1 | diedro de 10°: CLα ÷ plana | 0,99021 | 0,98481 | +0,548 % | 2 % | passou |
| H2 | cauda em V a 35°: CLα ÷ plana | 0,69172 | 0,67101 | +3,09 % | 4 % | passou |
| I1 | CL pedido 0,5 | 0,5 | 0,5 | −1,87e-8 - | 0,0001 - | passou |
| I2 | sustentação em CL 0,5 (N) | 10,837 | 10,837 | +0,000996 % | 0,1 % | passou |
| I2 | arrasto a 4° (N) | 0,10356 | 0,10356 | +0,001 % | 0,1 % | passou |
| I2 | momento a 4° (N·m) | 0,0096867 | 0,0096866 | +0,00102 % | 0,1 % | passou |
| J1 | pressão a 0 m (Pa) | 101330 | 101330 | 0 % | 0,1 % | passou |
| J2 | ρ a 0 m, dia padrão | 1,2041 | 1,225 | −1,7 % | 1 % | **reprovou** |
| J1 | pressão a 500 m (Pa) | 95461 | 95461 | −0,00000137 % | 0,1 % | passou |
| J2 | ρ a 500 m, dia padrão | 1,1344 | 1,1673 | −2,81 % | 1 % | **reprovou** |
| J1 | pressão a 1000 m (Pa) | 89875 | 89875 | −0,00000277 % | 0,1 % | passou |
| J2 | ρ a 1000 m, dia padrão | 1,068 | 1,1116 | −3,92 % | 1 % | **reprovou** |
| J1 | pressão a 2000 m (Pa) | 79495 | 79495 | −0,00000566 % | 0,1 % | passou |
| J2 | ρ a 2000 m, dia padrão | 0,9447 | 1,0065 | −6,14 % | 1 % | **reprovou** |
| J1 | pressão a 3000 m (Pa) | 70109 | 70109 | −0,00000868 % | 0,1 % | passou |
| J2 | ρ a 3000 m, dia padrão | 0,83315 | 0,90912 | −8,36 % | 1 % | **reprovou** |
| J3 | ρ a 0 m com 0 °C | 1,2041 | 1,2923 | −6,82 % | 1 % | **reprovou** |
| J3 | ρ a 0 m com 35 °C | 1,2041 | 1,1455 | +5,12 % | 1 % | **reprovou** |
| J3 | ρ a 1000 m com 30 °C | 1,068 | 1,0328 | +3,41 % | 1 % | **reprovou** |

## 3. Reprovações: causa e correção proposta (nada foi corrigido no app)

1. **J2 e J3 — ar fixo a 20 °C na malha de vórtices. Erro do app, confirmado.** `contaVortices.ts:150` `conferirVoo` acerta a
   pressão (J1 exato) e erra a densidade pela razão das temperaturas. Atinge só N, kgf e N·m; coeficientes não mudam.

   | Situação | Força mostrada | Velocidade tirada dela |
   |---|---|---|
   | dia padrão, nível do mar (15 °C) | −1,7 % | +0,9 % |
   | dia padrão, 1000 m (8,5 °C) | −3,9 % | +2,0 % |
   | dia padrão, 2000 m · 3000 m | −6,1 % · −8,4 % | +3,2 % · +4,5 % |
   | dia quente, 35 °C ao nível do mar | **+5,1 %** | −2,5 % |
   | dia quente, 30 °C a 1000 m | **+3,4 %** | −1,7 % |

   No calor o erro é contra a segurança: a tela promete mais sustentação do que há. Exemplo: asa do A2 (16 dm²), 15 m/s,
   CL 0,5, 1000 m: a tela dá 9,61 N; em dia padrão seriam 10,00 N e a 30 °C, 9,29 N.
   **Proposta:** campo "Temperatura" na janela, ao lado da altitude, com 20 °C de início, como já há na condição dos
   perfis (`voo.ts`) e na missão (`missao.ts:152`). Trocar 20 °C pela atmosfera padrão não basta: piora o dia quente.
   **`ar.ts:20` não é erro de fórmula:** a temperatura é dado de entrada, e com a temperatura certa ρ sai certo. O risco é
   mudar a altitude e deixar 20 °C: o Reynolds sai 3,0 % menor ao nível do mar em dia padrão, 6,9 % a 1000 m, 10,7 % a 2000 m, e 9,2 %
   maior com 35 °C ao nível do mar. Proposta: a tela sugerir a temperatura padrão da altitude, sem impor.
2. **B2 — Cm do NACA 4412 (−0,1019 × −0,1062).** São poucos painéis na corda: com 6, 12, 24 e 48 dá −0,1019, −0,1040, −0,1047 e
   −0,1048. A malha fina (12) já fica dentro de 0,003; o resto (~1,3 %) não some com a malha e a causa não foi isolada
   (provável: a linha média do app sai da média dos dois lados do perfil, não da fórmula). Na prática, ~0,16° na incidência do
   estabilizador do E4. **Proposta:** 10 a 12 painéis na corda na malha normal quando a curvatura passar de ~3 %, ou cosseno na corda.
3. **C1 — CDi da elíptica +1,12 % (tolerância 1 %).** Com 16 estações e 20 faixas, só 4 trechos ganham uma segunda faixa e as
   larguras ficam desiguais. Com 40 estações, ou 80 faixas, o erro cai a 0,15–0,17 %. Só aparece em asa com muitas estações.
   **Proposta:** em `vortices.ts` (`dividirEnvergadura`), com muitas estações, usar pelo menos 2 faixas por trecho. Prioridade baixa.
4. **C3, D1 (CLα) e D1 (carga) — reprovados, mas quem falha é a referência.** A elipse e a linha sustentadora desprezam a corda
   perto da ponta (−2,3 % e −6,4 % da carga máxima, a 94–95 % da envergadura), e refinar a malha do app não muda isso. Contra a malha
   própria [M], nos mesmos pontos, a carga do app difere **0,10 % e 0,13 %** (diagnóstico feito depois, fora da tabela). No CLα
   (−2,01 % com limite de 2 %), [M] dá 5,4336 e o app 5,4329; o R3, contra a mesma referência, passou raspando (−2,00 %).
   Sem correção a fazer no app; a tolerância que eu fixei foi apertada demais para essa teoria.

## 4. O que se pode afirmar

- **Certos em aeromodelo comum, dentro da teoria:** CL, CDi, fator de Oswald, ponto neutro, CL por grau, carga na
  envergadura e estabilizador atrás da asa: até 0,15 % (CL, CDi) e 0,25 % de c̄ (ponto neutro) contra [M]. A malha normal
  basta: refinar muda menos de 0,1 %.
- **Valores da planta:** exatos (área, c̄, ¼ da corda, alongamento, afilamento, enflechamento raiz → ponta), e os mesmos na malha.
- **Descida do ar no estabilizador:** −1,6 % na altura da esteira e −0,9 % a 0,1·b, contra a fórmula fechada.
- **Cauda em V a 35°:** 3,1 % acima de cos²Γ, dentro da tolerância; a parte que é do app e a que é da fórmula não foram separadas.

**Não verificado:** comparação com ensaio ou número publicado (nenhuma fonte lida); [M] e o app são da mesma teoria, logo a
concordância não prova a física (estol, viscosidade, fuselagem); canard, mais de duas superfícies, deriva dupla, asa
enflechada com torção, enflechamento negativo; Reynolds do painel da Asa contra referência à parte (2.27); asa por curvas
(2.28); a escrita dos números na tela e o desenho dos gráficos (2.6, 2.12 e G2.x só pela leitura do código).

## 5. Correções no app (27/12/2026, ramo `claude/correcao-aerodinamica`)

Nenhuma tolerância nem referência mudou; os textos acima descrevem o app de antes.

**83 de 87 dentro da tolerância (eram 74); 4 fora:** C1, C3 e D1 (dois), pelos motivos da §3. J2 e J3 passam com a temperatura do caso
digitada (campo novo, 20 °C de início); B2 passa com 12 painéis na corda em perfil com 3 % ou mais de arqueamento.
