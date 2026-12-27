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
