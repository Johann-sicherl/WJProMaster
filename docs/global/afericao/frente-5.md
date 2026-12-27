# Aferição — frente 5: geometria e massa do WJCAD

Conferência independente: quem aferiu não escreveu o código. Inventário e suspeitas: `inventario-frentes-5-6.md`. Teste:
`scripts/afericao-frente-5.ts` (roda o **worker real** do kernel no Node, `src/kernel/worker.ts`, e as contas de
`src/kernel/avaliar.ts` e `src/montagem/modelo.ts`). O código do app não foi alterado.

## 1. Método (escrito e gravado no git antes da primeira comparação)

**Referências**, nenhuma vinda do código do app:
- sólidos simples: fórmulas fechadas (cone, tronco, esfera, meia esfera, toro, tubo, cilindro inclinado com
  J = Ix(1 − nnᵀ) + Ia·nnᵀ, bloco furado por Steiner; lente de duas esferas; cilindros em cruz = 16r³/3);
- perfil NACA: fórmula de 4 dígitos escrita no próprio teste (20 000 trechos por lado), com área, momentos e perímetro por
  polígono; loft = tronco de cone generalizado; revolução = soma de troncos de cone;
- medidas: a posição com que o próprio caso foi construído;
- 4.9 (aeronave) é **comparação interna**: Montagem × Peça. A da Peça tem referência própria em `teste-uniao-aeronave.ts`.

**Tolerâncias:**

| Nome | Valor | Motivo |
|---|---|---|
| fechado | 0,001 % | plano, cilindro, cone, esfera e toro: o próprio código diz que a conta do kernel é exata neles; 0,001 % é 100 × menor que o efeito de qualquer tolerância de fabricação |
| livre | 0,1 % | superfície livre: a mesma que o app já promete para o volume (`teste-medida-volume.ts`); cobre a curva que passa pelos pontos do perfil |
| módulo W | 0,5 % | entra direto na tensão; fator de segurança se lê com 2 algarismos |
| comprimento | 0,0006 mm | a tela mostra 3 casas: meio dígito, mais folga de arredondamento |
| ângulo | 0,006° | a tela mostra 2 casas: idem |
| exato | — | contagem, ou "avisa / não avisa" |

**Convenção do ângulo:** `docs/global/regras/wjcad.md` (03/12/2026) fixa 0°–90° entre **planos**, "o mesmo critério do
Medir". Para **face × aresta não há convenção escrita** (`docs/funcional/avaliar.md` §1 só diz "ângulo entre
faces/arestas/planos"). Usei a definição da geometria: ângulo entre reta e plano, 0° quando a reta é paralela ao plano.

**Centro a centro:** a documentação não define o termo para faces cilíndricas no Medir. Na Montagem, `montagem.md` usa
"centro a centro" para a distância entre os **eixos**. Usei a mesma: entre eixos paralelos, a distância perpendicular. Entre
bordas circulares, a distância no espaço entre os centros.

**Falha do booleano (1.16):** provocada, trocando no kernel o construtor do comum por um que lança. Mostra o que o app faz
**se** falhar. Os casos 1.1 a 1.14 procuram falhas naturais nas situações difíceis para booleano: faces coincidentes, corpos
repetidos, tangência, quase coincidência.

**Grupos de casos:** 1 interferência · 2 ângulos · 3 centro a centro · 4 massa da montagem e corpos STL · 5 superfície livre
(área, interferência, seção) · 6 seções planas · 7 sólidos de solução fechada · 8 distâncias.
