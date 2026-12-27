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
