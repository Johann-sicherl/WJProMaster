# Aferição — frente 7: WJCalcEng

Conferência independente: quem aferiu não escreveu o código. Inventário: `inventario-outras-faces.md`, frente 7. Teste:
`scripts/afericao-frente-7.ts`. O código do app não foi alterado.

## 1. Método (gravado no git antes da primeira medição)

Os casos, um a um, com referência e tolerância, estão no script. Números das grandezas: 1.1 a 1.14 (centro de gravidade),
2.1 a 2.26 (álgebra, matrizes, física) e 3.1 a 3.8 (cálculo), na ordem das tabelas 7.1, 7.2 e 7.3 do inventário. São **48
linhas** (o inventário escreveu 45: contou 23 em 7.2, que tem 26). T = número na tela; G = gráficos.

**Referências**, nenhuma tirada do código do app:

| Assunto | Referência |
|---|---|
| Áreas, centroides, inércias | triângulos com integração exata até o 2º grau; inércia pelo centroide deslocando a figura (sem Steiner); solução fechada para círculo e elipse girada |
| Eixos principais | giro da figura e busca do ângulo de maior ∫y² |
| Spline | área do sólido extrudado no kernel 3D a partir do mesmo esboço |
| Equações, sistemas, determinantes, matrizes | frações exatas (BigInt) do número como foi digitado; raiz quadrada com 60 algarismos |
| Inequações | pertinência ponto a ponto numa grade, contra o conjunto escrito na tela |
| Física | solução exata à mão (triângulo 3-4-5 e números redondos) |
| Derivadas | séries de Taylor truncadas (ordens 1 a 4) |
| Integrais | tanh-sinh e valores exatos conhecidos |
| Fórmulas impressas | leitor de fórmulas próprio, sobre o texto que aparece na tela |

Livros: não usei. A rede da sessão recusa os sites de livro aberto e não cito página que não abri. Tudo aqui tem solução
exata, então nenhuma grandeza depende de livro.

**Tolerâncias** (relativas):

| Nome | Valor | Motivo |
|---|---|---|
| EXATO | 1e-9 | conta fechada em precisão dupla |
| 1e-8 | 1e-8 | derivada e primitiva lidas do texto, com várias funções encadeadas |
| INTEGRAL | 1e-6 | integração numérica; a tela mostra 6 casas |
| EXTREMO | 5e-4 | caso malcondicionado: 4 algarismos da notação científica da tela |
| TELA | 5e-3 | número lido da tela tem de ter 3 algarismos significativos certos |
| LIVRE | 1e-3 | spline contra o kernel, a mesma das frentes 2 e 5 |
| PX | 0,11 px | arredondamento das coordenadas do desenho (1 casa) nos dois eixos |

**Fora da faixa:** entrada sem sentido físico ou resultado que não existe tem de gerar aviso, ou não dar número. Para atrito,
exige-se aviso com μc > μe (μe > μc na física de corpos secos), μ negativo e normal negativa.
