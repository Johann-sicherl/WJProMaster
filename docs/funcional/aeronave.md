# Aeronave no WJCAD (função-mãe do Toolbox)

> Em elaboração (A0, 26/12/2026). Medições 1 e 2 prontas; 3 a 5, modelo de dados e fatias a seguir.

## 3. Medições

### 3.1 Junção asa/fuselagem: filete × carenagem por loft

Fuselagem de 900 mm por 7 seções (100 × 120 no maior), asa 2412, cordas 200 → 120, meia envergadura 600, fuga 0,8 mm. Altura = asa acima (+) ou abaixo (−) do centro.

- **Filete do kernel:** asa no centro passa de R0,3 a R10 (0,2–1,2 s, inclusive com fuga 0; 0,8 e 2 mm) e falha em R15 e R20. Asa 15 ou 30 mm fora do centro: falha em R5 e R10; só R1 (−30), R2 (+30) e R5 sem as arestas da fuga (−30) passaram.
- **Carenagem por loft:** 12 de 13 combinações válidas (raio 2 a 30, altura −45 a +45). Recusada a +55, onde o perfil sai da altura da fuselagem. Loft das duas: 90–180 ms. União de tudo de uma vez: 4,3–6,0 s; uma a uma: 7–13 s.

### 3.2 Winglet

- **Asa de hoje:** aceita até 85°, mas afina o winglet: 10,8 mm nominais viram 5,3 mm (60°), 1,8 mm (80°) e 0,9 mm (85°). Recusa 86° e 90°.
- **Seções perpendiculares ao caminho:** de −90° a 120°, sólido válido, volume a ≤ 0,06 % do teórico, 60–250 ms.
